import { exito, leerCuerpo, manejar } from "@/lib/respuesta";
import * as academia from "@/modules/academia/service";

export function GET() {
  return manejar(async () => exito(await academia.consultarInscripciones()));
}

export function POST(peticion: Request) {
  return manejar(async () => exito(await academia.inscribir(await leerCuerpo<unknown>(peticion)), 201));
}
