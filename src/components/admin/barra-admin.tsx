"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icono, type NombreIcono } from "@/components/ui/icono";

const SECCIONES: { href: string; texto: string; icono: NombreIcono }[] = [
  { href: "/admin", texto: "Resumen", icono: "grafico" },
  { href: "/admin/inventario", texto: "Inventario", icono: "caja" },
  { href: "/admin/pedidos", texto: "Pedidos", icono: "lista" },
  { href: "/admin/academia", texto: "Academia", icono: "libro" },
  { href: "/admin/recomendaciones", texto: "Recomendaciones", icono: "foco" },
  { href: "/admin/etl", texto: "Importación ETL", icono: "subir" },
];

export function BarraAdmin() {
  const ruta = usePathname();
  return (
    <aside className="shrink-0 bg-cafe-oscuro text-papel lg:flex lg:w-60 lg:flex-col">
      <div className="hidden items-center gap-3 border-b border-papel/15 p-6 lg:flex">
        <span className="flex size-10 items-center justify-center rounded-full border border-papel/40 font-serif">IV</span>
        <div>
          <p className="font-serif text-lg leading-none">Administración</p>
          <p className="mt-1 text-[10px] tracking-[0.2em] text-papel/80">INTERVALLUM</p>
        </div>
      </div>
      <nav aria-label="Administración" className="flex gap-1 overflow-x-auto px-2 py-2 lg:flex-col lg:overflow-visible lg:p-4">
        {SECCIONES.map((s) => {
          const activa = s.href === "/admin" ? ruta === "/admin" : ruta.startsWith(s.href);
          return (
            <Link
              key={s.href}
              href={s.href}
              aria-current={activa ? "page" : undefined}
              className={`flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 py-3 text-sm lg:gap-3 lg:border-b-0 lg:border-l-2 lg:px-4 ${
                activa ? "border-naranja bg-papel/10" : "border-transparent text-papel/75 hover:bg-papel/5"
              }`}
            >
              <Icono nombre={s.icono} className="size-5" />
              {s.texto}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}