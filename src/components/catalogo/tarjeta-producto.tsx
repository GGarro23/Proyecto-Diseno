import { AccionesProducto } from "@/components/carrito/acciones-producto";
import { Foto } from "@/components/ui/foto";
import { formatearColones } from "@/lib/formato";
import { resumenDescripcion } from "@/modules/catalogo-inventario/reglas";
import type { Categoria, Producto } from "@/modules/catalogo-inventario/schema";
import { EstadoDisponibilidad } from "./disponibilidad";

type Props = { producto: Producto; categoria?: Categoria; className?: string };

export function TarjetaProducto({ producto, categoria, className = "" }: Props) {
  const agotado = producto.existencias === 0;

  return (
    <article className={`flex flex-col border border-borde bg-papel ${className}`}>
      <div className="relative">
        <Foto
          src={producto.imagenUrl}
          alt={categoria ? `${producto.nombre}, ${categoria.nombre.toLowerCase()}` : producto.nombre}
          simbolo={categoria?.simbolo}
          className="h-52"
        />
        {agotado && (
          <span className="absolute left-4 top-4 rounded-full bg-naranja px-3 py-1 text-xs font-semibold uppercase tracking-wider text-papel">
            Agotado
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5 text-center">
        {categoria && <p className="text-xs uppercase tracking-[0.2em] text-naranja-oscuro">{categoria.nombre}</p>}
        <h3 className="font-serif text-2xl">{producto.nombre}</h3>
        {producto.descripcion && <p className="line-clamp-2 text-sm text-gris">{resumenDescripcion(producto.descripcion)}</p>}
        <div className="flex flex-1 flex-col items-center justify-center gap-1 py-3">
          <span className="text-2xl font-bold tabular-nums text-naranja">{formatearColones(producto.precio)}</span>
          <EstadoDisponibilidad existencias={producto.existencias} className="text-xs" />
        </div>
        <AccionesProducto producto={producto} />
      </div>
    </article>
  );
}
