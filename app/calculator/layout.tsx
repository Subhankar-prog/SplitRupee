import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Free Bill, GST & Tip Split Calculator",
  description:
    "Instantly split restaurant bills, GST, service charges, and tips equally or item-by-item with zero signup.",
  alternates: {
    canonical: "/calculator",
  },
};

export default function CalculatorLayout({ children }: { children: React.ReactNode }) {
  return children;
}
