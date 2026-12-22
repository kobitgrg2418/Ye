import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "./globals.css";
import { LogoMark } from "@/components/layout/logo";
import { Providers } from "@/components/layout/providers";

export const metadata: Metadata = {
  title: "ye",
  description: "A calm daily planner for university coursework and your internship.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eeefec" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0c0a" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <div className="splash" aria-hidden>
          <LogoMark className="w-40" />
        </div>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
