import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SHARP COMRADE | Student Wealth",
  description:
    "A student-first Kenyan allowance, savings and campus chama treasury demo.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
