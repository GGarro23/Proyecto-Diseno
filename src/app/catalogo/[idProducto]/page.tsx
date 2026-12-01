
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CompraProducto } from "@/components/catalogo/compra-producto";
import { Foto } from "@/components/ui/foto";
import { EstadoDisponibilidad } from "@/components/catalogo/disponibilidad";
import { Sobretitulo } from "@/components/ui/textos";
import { formatearColones } from "@/lib/formato";
import { obtenerProductoPorId } from "@/modules/catalogo-inventario/service";
import { CANTIDAD_MAXIMA_LINEA } from "@/modules/ventas-pagos/validaciones";
import { EstadoCarga } from "@/components/ui/estado";

async function ContenidoDetalle({
  params,
}: {
  params: Promise<{ idProducto: string }>;
}) {
  const { idProducto } = await params;

  if (!/^\d+$/.test(idProducto)) {
    notFound();
  }

  const id = Number(idProducto);

  if (!Number.isSafeInteger(id) || id <= 0) {
    notFound();
  }

  const datos = await obtenerProductoPorId(id);

  if (!datos) {
    notFound();
  }

  const { producto, categoria } = datos;

  const ficha = [
    { dato: "Categoría", valor: categoria.nombre },
    { dato: "Código", valor: producto.codigo },
    { dato: "Entrega", valor: "Envío a domicilio o retiro en la tienda (Alajuela)" },
    { dato: "Compra máxima", valor: `${CANTIDAD_MAXIMA_LINEA} unidades por pedido` },
  ];

  return (
    <div className="mx-auto max-w-6xl px-6 py-10">
      <nav className="mb-8 flex items-center gap-3 text-xs text-gris">
        <Link
          href="/catalogo"
          className="hover:text-naranja"
        >
          ← Volver
        </Link>

        <span className="h-4 w-px bg-borde" />

        <Link
          href="/catalogo"
          className="hover:text-naranja"
        >
          Instrumentos
        </Link>

        <span>/</span>

        <Link
          href={`/catalogo?categoria=${categoria.idCategoria}`}
          className="hover:text-naranja"
        >
          {categoria.nombre}
        </Link>

        <span>/</span>

        <span className="text-tinta">
          {producto.nombre}
        </span>
      </nav>

      <div className="grid gap-12 lg:grid-cols-2">
        <Foto
          src={producto.imagenUrl}
          alt={`${producto.nombre}, ${categoria.nombre.toLowerCase()}`}
          simbolo={categoria.simbolo}
          className="h-[460px]"
        />

        <div className="flex flex-col gap-6 lg:pt-6">
          <Sobretitulo>
            {categoria.nombre}
          </Sobretitulo>

          <h1 className="font-serif text-4xl sm:text-5xl">
            {producto.nombre}
          </h1>

          <div className="flex flex-wrap items-center gap-4 border-b border-borde pb-6">
            <span className="text-3xl font-bold tabular-nums text-naranja">
              {formatearColones(producto.precio)}
            </span>

            <EstadoDisponibilidad existencias={producto.existencias} />
          </div>

          <p className="leading-relaxed text-gris">
            {producto.descripcion}
          </p>

          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-y border-borde py-5 text-sm">
            {ficha.map((fila) => (
              <div key={fila.dato} className="contents">
                <dt className="text-gris">{fila.dato}</dt>
                <dd className="text-tinta">{fila.valor}</dd>
              </div>
            ))}
          </dl>

          <CompraProducto producto={producto} />
        </div>
      </div>
    </div>
  );
}

export default function DetalleProducto({
  params,
}: PageProps<"/catalogo/[idProducto]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-6"><EstadoCarga texto="Cargando instrumento…" /></div>
      }
    >
      <ContenidoDetalle params={params} />
    </Suspense>
  );
}
