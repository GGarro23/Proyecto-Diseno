"use client";

import { useEffect, useState } from "react";

export type MensajeAviso = string | { texto: string; tipo: "exito" | "error" };

export function avisoError(texto: string): MensajeAviso {
  return { texto, tipo: "error" };
}

const DURACION_EXITO = 8000;

export function Aviso({ texto, alCerrar }: { texto: MensajeAviso | null; alCerrar: () => void }) {
  const [pausado, setPausado] = useState(false);
  const mensaje = texto === null ? null : typeof texto === "string" ? { texto, tipo: "exito" as const } : texto;
  const error = mensaje?.tipo === "error";
  const contenido = mensaje?.texto ?? null;

  useEffect(() => {
    if (contenido === null || error || pausado) return;
    const temporizador = setTimeout(alCerrar, DURACION_EXITO);
    return () => clearTimeout(temporizador);
  }, [contenido, error, pausado, alCerrar]);

  if (!mensaje) return null;
  return (
    <div
      role={error ? "alert" : "status"}
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)}
      onBlur={() => setPausado(false)}
      className={`fixed bottom-8 left-1/2 z-50 flex w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 items-start gap-3 px-5 py-4 text-base shadow-lg ${
        error ? "border-l-4 border-error bg-papel text-tinta" : "bg-cafe-oscuro text-papel"
      }`}
    >
      <span
        aria-hidden
        className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${error ? "bg-error" : "bg-naranja"}`}
      >
        {error ? "!" : "✓"}
      </span>
      <p className="flex-1">
        <span className="sr-only">{error ? "Error: " : "Listo: "}</span>
        {mensaje.texto}
      </p>
      <button
        type="button"
        onClick={alCerrar}
        className={`shrink-0 rounded-md px-2 text-sm font-semibold underline-offset-4 hover:underline ${error ? "text-error" : "text-papel/90"}`}
      >
        Cerrar
      </button>
    </div>
  );
}
