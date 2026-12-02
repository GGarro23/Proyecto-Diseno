import { exito, leerCuerpo, manejar } from "@/lib/respuesta";
import * as academia from "@/modules/academia/service";

export function GET() {
  return manejar(async () => exito(await academia.consultarProfesores()));
}

export function PUT(peticion: Request) {
  return manejar(async () => exito(await academia.asignarProfesor(await leerCuerpo<unknown>(peticion))));
}
