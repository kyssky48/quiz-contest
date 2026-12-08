import type { Metadata } from "next";
import Link from "next/link";
import Footer from "../components/Footer.tsx";
import "./globals.css";

export const metadata: Metadata = {
  title: "퀴즈 대회",
  description: "공정한 온라인 퀴즈 대회",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>
        <header className="site-header">
          <Link href="/">첫 화면으로</Link>
        </header>
        <main className="site-main">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
