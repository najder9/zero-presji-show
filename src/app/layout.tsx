import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Zero Presji Show",
  description: "Domówkowe show. Ty grasz, Pan Presja pilnuje presji."
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pl">
      <body>{children}</body>
    </html>
  );
}
