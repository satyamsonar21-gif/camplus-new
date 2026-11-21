import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Campus Plus — Environment Foundation",
  description: "Campus Complaint and Grievance Resolution System (Phase 1 Baseline)",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
