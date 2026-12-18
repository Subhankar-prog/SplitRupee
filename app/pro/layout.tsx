import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "SplitRupee Pro — AI Receipt OCR, Voice Entry & Recurring Bills",
  description:
    "Automate flatmate and trip expenses with Gemini Receipt OCR, AI Voice-to-Expense entry, and weekly or monthly recurring bills.",
  alternates: {
    canonical: "/pro",
  },
};

export default function ProLayout({ children }: { children: React.ReactNode }) {
  return children;
}
