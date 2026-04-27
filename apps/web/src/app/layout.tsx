import type { Metadata } from "next";
import "../styles/globals.css";

export const metadata: Metadata = {
  title: "Crash Provider MVP",
  description: "Firebase-based B2B crash game provider MVP.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

