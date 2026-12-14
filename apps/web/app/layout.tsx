import type { Metadata } from "next";
import "./globals.css";
import { SessionProvider } from "../lib/session";

export const metadata: Metadata = {
  title: "FACILITY360 — Property & Integrated Facility Management",
  description: "One Platform. Every Property. Complete Facility Management.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
