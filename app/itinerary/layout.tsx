import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "AI Group Trip Planner & Budget Studio",
  description:
    "Plan day-by-day group trips with train, cab, and hostel budget estimates, then import expenses straight into your SplitRupee group.",
  alternates: {
    canonical: "/itinerary",
  },
};

export default function ItineraryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
