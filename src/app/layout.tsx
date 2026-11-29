import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Campus Plus — Campus Complaint & Grievance Resolution System",
  description:
    "Role-scoped institutional complaint management, SLA tracking, and governance portal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <a href="#main-content" className="skip-to-content">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
