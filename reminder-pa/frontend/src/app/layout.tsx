// src/app/layout.tsx
import type { Metadata } from "next";
import { Syne, DM_Sans } from "next/font/google";
import { Providers } from "../components/providers";
import "./globals.css";

const syne = Syne({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-syne",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  variable: "--font-dm-sans",
});

export const metadata: Metadata = {
  title: "Reminder.PA — Assistant Personnel Intelligent",
  description:
    "Planifiez, automatisez et exécutez des rappels intelligents. SMS, Email, Appels vocaux, IA générative.",
  keywords: ["rappel", "assistant", "IA", "notification", "automatisation"],
  openGraph: {
    title: "Reminder.PA",
    description: "Votre assistant personnel intelligent",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <body className={`${syne.variable} ${dmSans.variable} font-body antialiased`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
