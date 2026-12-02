import { exito, leerCuerpo, manejar } from "@/lib/respuesta";
import * as academia from "@/modules/academia/service";

export function POST(peticion: Request) {
  return manejar(async () => exito(await academia.crearHorario(await leerCuerpo<unknown>(peticion)), 201));
}

export function PUT(peticion: Request) {
  return manejar(async () => exito(await academia.editarHorario(await leerCuerpo<unknown>(peticion))));
}
