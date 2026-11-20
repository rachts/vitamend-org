import { beforeEach, describe, expect, it, vi } from "vitest";

const { sendMock, notifCreate, connect } = vi.hoisted(() => ({
  sendMock: vi.fn(),
  notifCreate: vi.fn(),
  connect: vi.fn(),
}));

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: sendMock };
  },
}));

vi.mock("@/lib/db", () => ({ default: connect }));
vi.mock("@/models/Notification", () => ({
  Notification: { create: notifCreate },
  NotificationType: ["donation_submitted", "donation_approved", "donation_rejected", "volunteer_assigned", "delivery_scheduled", "system_alert"],
}));

describe("notification HTML escaping (M-04)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("RESEND_API_KEY", "test-key");
    notifCreate.mockResolvedValue({ _id: "notif-1" });
    sendMock.mockResolvedValue({ data: { id: "email-1" } });
  });

  it("escapes user-supplied HTML entities in notification email templates", async () => {
    const { sendNotification, escapeHtml } = await import("@/lib/notifications");

    expect(escapeHtml("<script>alert('xss') & \"quote\"</script>"))
      .toBe("&lt;script&gt;alert(&#39;xss&#39;) &amp; &quot;quote&quot;&lt;/script&gt;");

    await sendNotification({
      userId: "user-1",
      type: "system",
      title: "<b>Dangerous Title</b>",
      message: "Click <a href='evil.com'>here</a> & win \"prizes\"",
      email: "user@example.com",
    });

    expect(sendMock).toHaveBeenCalledTimes(1);
    const sentEmail = sendMock.mock.calls[0][0];
    expect(sentEmail.html).toContain("&lt;b&gt;Dangerous Title&lt;/b&gt;");
    expect(sentEmail.html).not.toContain("<b>Dangerous Title</b>");
    expect(sentEmail.html).toContain("&lt;a href=&#39;evil.com&#39;&gt;here&lt;/a&gt; &amp; win &quot;prizes&quot;");
    expect(sentEmail.html).not.toContain("<a href='evil.com'>");
  });
});
