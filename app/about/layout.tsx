import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About SplitRupee",
  description:
    "Learn how SplitRupee helps Indian trips, flatmates, couples, and friend groups split bills and settle via UPI cleanly.",
  alternates: {
    canonical: "/about",
  },
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
