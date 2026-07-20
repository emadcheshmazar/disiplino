import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "دیسیپلینو",
  description: "روزت را ببین، انجامش بده و ردّ ساده‌ای از آن نگه‌دار.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
