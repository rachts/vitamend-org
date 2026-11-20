import { connectMongoose } from '@/lib/db';
import { Medicine, type IMedicine } from '@/models/Medicine';
import { runVerificationPipeline } from '@/lib/ai-verification-engine';
import { parseDonationExpiry } from '@/lib/donation-contract';
import crypto from 'crypto';
import { rateLimit } from '@/lib/rate-limit';

function escapeXml(value: string): string {
  return value.replace(/[<>&'\"]/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[char] || char));
}

export function getPublicUrl(req: Request): string {
  const forwardedProto = req.headers.get('x-forwarded-proto') || 'https';
  const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (forwardedHost) {
    const parsed = new URL(req.url);
    return `${forwardedProto}://${forwardedHost}${parsed.pathname}${parsed.search}`;
  }
  return req.url;
}

export function validTwilioSignature(req: Request, fields: Record<string, string>): boolean {
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const signature = req.headers.get('x-twilio-signature');
  if (!authToken || !signature) return process.env.NODE_ENV !== 'production';
  const publicUrl = getPublicUrl(req);
  const data = Object.keys(fields).sort().reduce((result, key) => result + key + fields[key], publicUrl);
  const expected = crypto.createHmac('sha1', authToken).update(data).digest('base64');
  const actual = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  return actual.length === expectedBuffer.length && crypto.timingSafeEqual(actual, expectedBuffer);
}

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const fields = Object.fromEntries(Array.from(formData.entries()).filter(([, value]) => typeof value === 'string').map(([key, value]) => [key, String(value)]));
    if (!validTwilioSignature(req, fields)) return new Response('Forbidden', { status: 403 });
    const limit = await rateLimit(req, 20, 2);
    if (!limit.allowed) return new Response('Too Many Requests', { status: 429 });
    const numMedia = Math.min(4, Math.max(0, parseInt(formData.get("NumMedia")?.toString() || "0", 10) || 0));
    
    if (numMedia === 0) {
      const twiml = `
        <Response>
          <Message>Welcome to VitaMend! Please reply with a photo of the medicine you'd like to donate.</Message>
        </Response>
      `;
      return new Response(twiml, { headers: { 'Content-Type': 'text/xml' } });
    }

    // Get the first image
    const mediaUrl = formData.get("MediaUrl0")?.toString();
    const mediaContentType = formData.get("MediaContentType0")?.toString();

    let parsedMediaUrl: URL;
    try { parsedMediaUrl = new URL(mediaUrl || ''); } catch { parsedMediaUrl = new URL('https://invalid.local'); }
    const allowedMediaHost = parsedMediaUrl.protocol === 'https:' && (parsedMediaUrl.hostname === 'api.twilio.com' || parsedMediaUrl.hostname.endsWith('.twiliocdn.com'));
    if (!mediaUrl || !allowedMediaHost || !mediaContentType?.startsWith('image/')) {
      const twiml = `
        <Response>
          <Message>Sorry, I can only process images. Please send a clear photo of the medicine.</Message>
        </Response>
      `;
      return new Response(twiml, { headers: { 'Content-Type': 'text/xml' } });
    }

    // Download the image
    const imageRes = await fetch(parsedMediaUrl, { signal: AbortSignal.timeout(15000) });
    if (!imageRes.ok) throw new Error('Twilio media download failed');
    const contentLength = Number(imageRes.headers.get('content-length') || 0);
    if (contentLength > 10 * 1024 * 1024) throw new Error('Twilio media is too large');
    const arrayBuffer = await imageRes.arrayBuffer();
    if (arrayBuffer.byteLength > 10 * 1024 * 1024) throw new Error('Twilio media is too large');
    const base64 = Buffer.from(arrayBuffer).toString('base64');

    await connectMongoose();

    // Default safe future expiry (180 days), never new Date() (which immediately expires the medicine)
    const futureExpiry = new Date(Date.now() + 180 * 86_400_000);

    // Create a temporary intake record with clearly-flagged system donor identifier
    const med = await Medicine.create({
      donorId: "whatsapp_donor",
      name: "WhatsApp Intake (Pending)",
      status: "pending",
      quantity: 1,
      expiryDate: futureExpiry,
      category: "General",
      packagingEvidence: [{ data: base64, mimeType: mediaContentType }],
      evidenceExpiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    });

    let pipelineSuccess = false;
    let updatedMed: IMedicine | null = null;

    try {
      // Run verification pipeline (runs OCR and checks)
      const result = await runVerificationPipeline(med._id.toString(), [{
        data: base64,
        mimeType: mediaContentType
      }]);

      if (!result.success) {
        // Pipeline failed: delete orphan record to prevent polluting counts and duplicate checks
        await Medicine.findByIdAndDelete(med._id);
      } else {
        pipelineSuccess = true;
        updatedMed = await Medicine.findById(med._id);
        const extracted = updatedMed?.verificationResult?.extractedData as { name?: string; expiryDate?: string } | undefined;
        if (extracted?.name || extracted?.expiryDate) {
          const parsedExpiry = extracted.expiryDate ? parseDonationExpiry(extracted.expiryDate) : null;
          await Medicine.updateOne(
            { _id: med._id },
            {
              $set: {
                ...(extracted.name ? { name: extracted.name } : {}),
                ...(parsedExpiry ? { expiryDate: parsedExpiry } : {}),
              },
            }
          );
          updatedMed = await Medicine.findById(med._id);
        }
      }
    } catch (pipelineErr) {
      console.error("Verification pipeline failed during Twilio processing:", pipelineErr);
      await Medicine.findByIdAndDelete(med._id);
    }

    let replyText = "";

    if (pipelineSuccess) {
      replyText = `Medicine Under Review
Medicine: ${updatedMed?.name || 'Unknown'}
Automated assessment requires human review; it is not approval.
Please open ${process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin}/donate to complete donation intake. No pickup has been scheduled. No notification or review time is guaranteed.`;
    } else {
      replyText = `❌ We encountered an error processing your image. Please try sending a clearer photo.`;
    }

    const twiml = `
      <Response>
        <Message>${escapeXml(replyText)}</Message>
      </Response>
    `;

    return new Response(twiml, { headers: { 'Content-Type': 'text/xml' } });
  } catch (error) {
    console.error("Twilio webhook error:", error);
    const twiml = `
      <Response>
        <Message>Sorry, our AI system is currently down. Please try again later.</Message>
      </Response>
    `;
    return new Response(twiml, { headers: { 'Content-Type': 'text/xml' } });
  }
}
