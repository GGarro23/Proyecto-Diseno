import { exito, leerCuerpo, manejar } from "@/lib/respuesta";
import * as catalogo from "@/modules/catalogo-inventario/service";

export function GET() {
  return manejar(async () => exito(await catalogo.obtenerProductos()));
}

export function POST(peticion: Request) {
  return manejar(async () => exito(await catalogo.crearProducto(await leerCuerpo<unknown>(peticion)), 201));
}

export function PUT(peticion: Request) {
  return manejar(async () => exito(await catalogo.editarProducto(await leerCuerpo<unknown>(peticion))));
}

export function PATCH(peticion: Request) {
  return manejar(async () => exito(await catalogo.desactivarProducto(await leerCuerpo<unknown>(peticion))));
}
