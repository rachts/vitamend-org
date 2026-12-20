import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Partner Dispensaries & NGOs",
  description: "Verified charitable dispensaries and NGO partners receiving pharmacist-reviewed surplus medicines for patients who cannot afford retail prices.",
};

export default function ClinicsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
