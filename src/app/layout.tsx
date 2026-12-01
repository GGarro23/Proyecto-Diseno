import type { Metadata } from "next";
import { Suspense } from "react";
import { Cormorant_Garamond, Inter } from "next/font/google";
import { Encabezado } from "@/components/layout/encabezado";
import "./globals.css";
import { ProveedorCarrito } from "@/components/carrito/proveedor-carrito";
import { ProveedorSesion } from "@/components/sesion/proveedor-sesion";
import { PiePagina } from "@/components/layout/footer";
import { BotonWhatsapp } from "@/components/layout/boton-whatsapp";
import { AvisoCookies } from "@/components/ayuda/aviso-cookies";
import { AsistenteChat } from "@/components/asistente/asistente-chat";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  style: ["normal", "italic"],
});

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Intervallum",
  description: "Tienda y academia musical",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${cormorant.variable} ${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        
<a href="#contenido" className="sr-only z-[60] bg-cafe-oscuro px-4 py-3 text-sm font-semibold text-papel focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
  Saltar al contenido
</a>
<ProveedorSesion>
  <ProveedorCarrito>
    <Suspense
      fallback={
        <header className="h-20 border-b border-borde bg-crema" />
      }
    >
      <Encabezado />
    </Suspense>

    <main id="contenido" tabIndex={-1} className="flex-1 focus:outline-none">{children}</main>
    <PiePagina />
    <Suspense fallback={null}>
      <AsistenteChat />
    </Suspense>
    <BotonWhatsapp />
    <AvisoCookies />
  </ProveedorCarrito>
</ProveedorSesion>

      </body>
    </html>
  );
}