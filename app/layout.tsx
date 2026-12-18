import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { UserProvider } from "@/lib/userContext";
import { ThemeProvider } from "@/lib/themeContext";
import AppShell from "@/components/AppShell";
import PwaRegister from "@/components/PwaRegister";
import Script from "next/script";

const inter = localFont({
  src: "./fonts/inter-latin.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-inter",
  display: "swap",
});

const manrope = localFont({
  src: "./fonts/manrope-latin.woff2",
  weight: "200 800",
  style: "normal",
  variable: "--font-manrope",
  display: "swap",
});

const BASE_URL = "https://splitrupee.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: "SplitRupee — Group Expense Tracker & 1-Tap UPI Split App",
    template: "%s | SplitRupee",
  },
  description:
    "Split trip, flatmate, and dinner expenses cleanly with SplitRupee. Simplify group debts, scan bills with AI, and settle up in 1 tap via Google Pay, PhonePe, or Paytm.",
  applicationName: "SplitRupee",
  keywords: [
    "SplitRupee",
    "Split Rupee",
    "group expense tracker",
    "UPI bill split app",
    "split expenses India",
    "trip expense manager",
    "flatmate expense tracker",
    "Splitwise alternative India",
  ],
  authors: [{ name: "SplitRupee" }],
  creator: "SplitRupee",
  publisher: "SplitRupee",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: BASE_URL,
    siteName: "SplitRupee",
    title: "SplitRupee — Group Expense Tracker & 1-Tap UPI Split App",
    description:
      "Split trip, flatmate, and dinner expenses cleanly. Simplify group debts and settle up in 1 tap via UPI.",
    images: [
      {
        url: "/images/showcase/group-passbook-light.png",
        width: 1200,
        height: 630,
        alt: "SplitRupee Group Expense Ledger & UPI Settlements",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SplitRupee — Group Expense Tracker & 1-Tap UPI Split App",
    description:
      "Split trip, flatmate, and dinner expenses cleanly. Simplify group debts and settle up in 1 tap via UPI.",
    images: ["/images/showcase/group-passbook-light.png"],
  },
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SplitRupee",
  },
};

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      "@id": `${BASE_URL}/#website`,
      url: BASE_URL,
      name: "SplitRupee",
      alternateName: "Split Rupee",
      description:
        "Indian group expense-sharing and 1-tap UPI settlement platform for trips, flatmates, and friends.",
      inLanguage: "en-IN",
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${BASE_URL}/#app`,
      name: "SplitRupee",
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web, Android, iOS",
      url: BASE_URL,
      description:
        "Split expenses, simplify group debts, track trip budgets, and settle up via UPI links and QR codes.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "INR",
      },
    },
  ],
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6EFE3" },
    { media: "(prefers-color-scheme: dark)", color: "#171613" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`light ${inter.variable} ${manrope.variable}`}
      data-theme="light"
      suppressHydrationWarning
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(STRUCTURED_DATA),
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var saved = localStorage.getItem('splitrupee_theme');
                var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
                var resolved = (saved === 'light' || saved === 'dark') ? saved : (prefersDark ? 'dark' : 'light');
                if (resolved === 'dark') {
                  document.documentElement.classList.add('dark');
                  document.documentElement.classList.remove('light');
                  document.documentElement.setAttribute('data-theme', 'dark');
                } else {
                  document.documentElement.classList.add('light');
                  document.documentElement.classList.remove('dark');
                  document.documentElement.setAttribute('data-theme', 'light');
                }
              } catch(e) {}
            `,
          }}
        />
      </head>
      <body className="font-sans">
        <ThemeProvider>
          <UserProvider>
            <AppShell>{children}</AppShell>
          </UserProvider>
        </ThemeProvider>
        <PwaRegister />
        <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" />
      </body>
    </html>
  );
}
