import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AutoGestão",
  description: "Gestão de autoescolas — protótipo com dados fictícios",
};

export const viewport: Viewport = { themeColor: "#f5f6f8" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full font-sans text-slate-900">{children}</body>
    </html>
  );
}
