"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useCarrito } from "@/components/carrito/proveedor-carrito";
import { useSesion } from "@/components/sesion/proveedor-sesion";

function Logo() {
  return (
    <Link href="/" className="flex shrink-0 items-center gap-3">
      <span className="flex size-11 items-center justify-center rounded-full border border-cafe font-serif text-lg text-cafe">
        IV
      </span>
      <span className="sr-only min-[460px]:hidden">Intervallum, inicio</span>
      <span className="hidden flex-col leading-none min-[460px]:flex">
        <span className="-mr-[0.25em] font-serif text-xl tracking-[0.25em] text-tinta">INTERVALLUM</span>
        <span className="mt-1 flex justify-between text-[10px] text-naranja" aria-label="Tienda · Academia">
          {"TIENDA · ACADEMIA".split("").map((letra, indice) => (
            <span key={indice} aria-hidden>{letra}</span>
          ))}
        </span>
      </span>
    </Link>
  );
}

const iconos = {
  buscar: "M21 21l-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14z",
  usuario: "M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z",
  bolsa: "M6 8h12l-1 13H7L6 8zm3 0V6a3 3 0 0 1 6 0v2",
  menu: "M4 7h16M4 12h16M4 17h16",
  cerrar: "M6 6l12 12M18 6L6 18",
};

function Icono({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.5}>
      <path d={d} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ROLES_CON_PANEL = ["Estudiante", "Profesor", "Encargado de pedidos", "Administrador", "Administrador del sistema"];

export function Encabezado() {
  const ruta = usePathname();
  const { sesion } = useSesion();
  const tienePanel = !!sesion?.roles.some((r) => ROLES_CON_PANEL.includes(r));
  const { cantidadTotal } = useCarrito();
  const montado = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [menu, setMenu] = useState<string | null>(null);
  const menuAbierto = menu === ruta;

  useEffect(() => {
    if (!menuAbierto) return;
    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setMenu(null);
    };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [menuAbierto]);

  const enlaces = sesion
    ? [
        { href: "/catalogo", texto: "Instrumentos" },
        { href: "/academia", texto: "Academia" },
        ...(tienePanel ? [{ href: "/panel", texto: "Mi panel" }] : []),
        { href: "/perfil", texto: "Mi perfil" },
        { href: "/nosotros", texto: "Nosotros" },
      ]
    : [
        { href: "/catalogo", texto: "Instrumentos" },
        { href: "/academia", texto: "Academia" },
        { href: "/iniciar-sesion", texto: "Iniciar sesión" },
        { href: "/nosotros", texto: "Nosotros" },
      ];

  const activa = (href: string) => ruta.startsWith(href);

  return (
    <header className="relative border-b border-borde bg-crema">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Principal" className="flex items-center gap-4 lg:gap-10">
          <ul className="hidden gap-8 text-sm text-gris lg:flex">
            {enlaces.map((e) => (
              <li key={e.href}>
                <Link
                  href={e.href}
                  aria-current={activa(e.href) ? "page" : undefined}
                  className={`border-b py-7 hover:text-tinta ${activa(e.href) ? "border-naranja text-tinta" : "border-transparent"}`}
                >
                  {e.texto}
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-1 text-tinta sm:gap-2">
            <Link href="/catalogo" aria-label="Buscar" className="p-2">
              <Icono d={iconos.buscar} />
            </Link>
            <Link href={sesion ? "/perfil" : "/iniciar-sesion"} aria-label="Cuenta" className="p-2">
              <Icono d={iconos.usuario} />
            </Link>
            <Link
              href="/carrito"
              aria-label={montado && cantidadTotal > 0 ? `Carrito, ${cantidadTotal} ${cantidadTotal === 1 ? "producto" : "productos"}` : "Carrito"}
              className="relative p-2"
            >
              <Icono d={iconos.bolsa} />
              {montado && cantidadTotal > 0 && (
                <span aria-hidden className="absolute right-0 top-0 flex size-4 items-center justify-center rounded-full bg-naranja text-[10px] text-papel">
                  {cantidadTotal}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setMenu(menuAbierto ? null : ruta)}
              aria-expanded={menuAbierto}
              aria-controls="menu-principal"
              aria-label={menuAbierto ? "Cerrar menú" : "Abrir menú"}
              className="p-2 lg:hidden"
            >
              <Icono d={menuAbierto ? iconos.cerrar : iconos.menu} />
            </button>
          </div>
        </nav>
      </div>
      {menuAbierto && (
        <nav id="menu-principal" aria-label="Menú" className="absolute inset-x-0 top-full z-40 border-b border-borde bg-crema shadow-lg lg:hidden">
          <ul className="mx-auto flex max-w-6xl flex-col px-4 py-2 sm:px-6">
            {enlaces.map((e) => (
              <li key={e.href}>
                <Link
                  href={e.href}
                  onClick={() => setMenu(null)}
                  aria-current={activa(e.href) ? "page" : undefined}
                  className={`flex border-l-2 px-4 py-3 text-base ${activa(e.href) ? "border-naranja font-medium text-tinta" : "border-transparent text-gris hover:text-tinta"}`}
                >
                  {e.texto}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </header>
  );
}
