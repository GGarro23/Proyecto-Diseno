import { exito, leerCuerpo, manejar } from "@/lib/respuesta";
import * as catalogo from "@/modules/catalogo-inventario/service";

export function GET() {
  return manejar(async () => exito(await catalogo.consultarInventario()));
}

export function POST(peticion: Request) {
  return manejar(async () => exito(await catalogo.registrarMovimiento(await leerCuerpo<unknown>(peticion)), 201));
}
