import type { Metadata } from "next";
import "./globals.css";
import { SessionProvider } from "../lib/session";
import { ToastProvider } from "../components/Toast";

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
        <SessionProvider>
          <ToastProvider>{children}</ToastProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
