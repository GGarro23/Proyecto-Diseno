import { exito, leerCuerpo, manejar } from "@/lib/respuesta";
import * as academia from "@/modules/academia/service";

export function GET() {
  return manejar(async () => exito(await academia.obtenerOfertaAcademica()));
}

export function POST(peticion: Request) {
  return manejar(async () => exito(await academia.crearCurso(await leerCuerpo<unknown>(peticion)), 201));
}

export function PUT(peticion: Request) {
  return manejar(async () => exito(await academia.editarCurso(await leerCuerpo<unknown>(peticion))));
}
