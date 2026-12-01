import { ErrorApi } from "@/lib/respuesta";
import { LARGO_MAXIMO_ASISTENTE, LARGO_MAXIMO_USUARIO, MENSAJES_MAXIMOS, type MensajeChat } from "./schema";

export function validarConversacion(valor: unknown): MensajeChat[] {
  if (!Array.isArray(valor) || valor.length === 0) throw new ErrorApi(400, "Escribe un mensaje para el asistente.");
  if (valor.length > MENSAJES_MAXIMOS * 2) throw new ErrorApi(400, "La conversación es demasiado larga. Reinicia el chat.");
  const mensajes = valor.slice(-MENSAJES_MAXIMOS).map((m, i): MensajeChat => {
    const datos = m && typeof m === "object" && !Array.isArray(m) ? (m as Record<string, unknown>) : {};
    const rol = datos.rol === "usuario" || datos.rol === "asistente" ? datos.rol : null;
    const texto = typeof datos.texto === "string" ? datos.texto.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim() : "";
    if (!rol) throw new ErrorApi(400, `El mensaje ${i + 1} no tiene un rol válido.`);
    const maximo = rol === "usuario" ? LARGO_MAXIMO_USUARIO : LARGO_MAXIMO_ASISTENTE;
    if (!texto) throw new ErrorApi(400, "El mensaje no puede estar vacío.", { texto: "Escribe un mensaje." });
    if (texto.length > maximo) {
      throw new ErrorApi(400, `El mensaje no puede superar los ${maximo} caracteres.`, { texto: `Máximo ${maximo} caracteres.` });
    }
    return { rol, texto };
  });
  if (mensajes[mensajes.length - 1].rol !== "usuario") throw new ErrorApi(400, "El último mensaje debe ser tuyo.");
  while (mensajes.length > 1 && mensajes[0].rol !== "usuario") mensajes.shift();
  return mensajes;
}

export function preciosCoinciden(texto: string, precios: number[]): boolean {
  const montos = [...texto.matchAll(/₡\s?([\d\s.,]+\d)/g)].map((m) => Number(m[1].replace(/[\s.]/g, "").replace(",", ".")));
  return montos.every((monto) => precios.some((precio) => Math.abs(precio - monto) < 1));
}
