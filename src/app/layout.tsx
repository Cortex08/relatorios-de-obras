import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Relatórios de Obras",
  description: "Relatórios fotográficos de obras e saneamento",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground">{children}</body>
    </html>
  );
}
