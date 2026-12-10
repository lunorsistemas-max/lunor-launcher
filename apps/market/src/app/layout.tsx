import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { lerPrefs, PREFS_COOKIE } from "@/lib/preferencias";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const instrument = Instrument_Serif({ variable: "--font-instrument-serif", subsets: ["latin"], weight: "400", style: "italic" });

export const metadata: Metadata = {
  title: { default: "Lunor Market", template: "%s · Lunor Market" },
  description: "Gestão para mercados: estoque com validade, compras, precificação e operação de loja.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const prefs = lerPrefs((await cookies()).get(PREFS_COOKIE)?.value);
  return (
    <html
      lang="pt-BR"
      data-theme={prefs.tema}
      data-density={prefs.densidade}
      className={`${geistSans.variable} ${geistMono.variable} ${instrument.variable} h-full antialiased`}
    >
      <body className="min-h-full">{children}</body>
    </html>
  );
}
