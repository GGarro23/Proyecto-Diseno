import { claveCliente, dentroDelLimite } from "@/lib/limite-uso";
import { ErrorApi, exito, leerCuerpo, manejar } from "@/lib/respuesta";
import { responder } from "@/modules/asistente-compras/service";
import { validarConversacion } from "@/modules/asistente-compras/validaciones";

const POR_CLIENTE = { maximo: 12, ventanaMs: 5 * 60 * 1000 };
const GLOBAL = { maximo: 300, ventanaMs: 60 * 60 * 1000 };

export function POST(peticion: Request) {
  return manejar(async () => {
    if (!dentroDelLimite(`asistente:${claveCliente(peticion)}`, POR_CLIENTE.maximo, POR_CLIENTE.ventanaMs)) {
      throw new ErrorApi(429, "Enviaste muchos mensajes seguidos. Espera unos minutos e intenta de nuevo.");
    }
    if (!dentroDelLimite("asistente:global", GLOBAL.maximo, GLOBAL.ventanaMs)) {
      throw new ErrorApi(429, "El asistente está muy ocupado. Intenta de nuevo más tarde o escríbenos por WhatsApp.");
    }
    const { mensajes } = await leerCuerpo<{ mensajes: unknown }>(peticion);
    return exito(await responder(validarConversacion(mensajes)));
  });
}
