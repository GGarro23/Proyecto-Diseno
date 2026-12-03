import { Suspense } from "react";
import { ListadoCatalogo } from "@/components/catalogo/listado-catalogo";
import {
  obtenerProductos,
  obtenerCategorias,
} from "@/modules/catalogo-inventario/service";
import { EstadoCarga } from "@/components/ui/estado";

async function CatalogoDesdeBD() {
  const [productos, categorias] = await Promise.all([
    obtenerProductos(),
    obtenerCategorias(),
  ]);

  return (
    <ListadoCatalogo
      productos={productos}
      categorias={categorias}
    />
  );
}

export default function Catalogo() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <div className="mb-10 text-center">

        <h1 className="mt-3 font-serif text-4xl sm:text-5xl">
          Instrumentos de nuestro {" "}
          <em className="text-naranja">catálogo</em>
        </h1>

        <p className="mt-3 text-gris">
          Una colección seleccionada por músicos, para músicos.
        </p>
      </div>

      <Suspense
        fallback={
          <EstadoCarga texto="Cargando instrumentos…" />
        }
      >
        <CatalogoDesdeBD />
      </Suspense>
    </div>
  );
}
