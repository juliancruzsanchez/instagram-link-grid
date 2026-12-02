import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Links",
  description: "Every post, one destination.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}