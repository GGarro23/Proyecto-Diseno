import { exito, leerCuerpo, manejar } from "@/lib/respuesta";
import * as catalogo from "@/modules/catalogo-inventario/service";

export function GET() {
  return manejar(async () => exito(await catalogo.consultarCategorias()));
}

export function POST(peticion: Request) {
  return manejar(async () => exito(await catalogo.crearCategoria(await leerCuerpo<unknown>(peticion)), 201));
}

export function PUT(peticion: Request) {
  return manejar(async () => exito(await catalogo.editarCategoria(await leerCuerpo<unknown>(peticion))));
}
