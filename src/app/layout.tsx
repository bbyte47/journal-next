import type { Metadata } from "next";
import "./globals.css";
import { ensureAdminUser } from "../lib/auth";

export const metadata: Metadata = {
  title: "Journal",
  description: "Journal Next application shell"
};

export default async function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  await ensureAdminUser();

  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
