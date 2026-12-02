"use client";

import type { ReactNode } from "react";
import { Icono } from "./icono";
import { useDialogo } from "./usar-dialogo";

export function Modal({ abierto, alCerrar, titulo, children }: { abierto: boolean; alCerrar: () => void; titulo: string; children: ReactNode }) {
  const dialogo = useDialogo(abierto, alCerrar);
  if (!abierto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/50 p-6" onClick={alCerrar}>
      <div
        ref={dialogo}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="relative max-h-[calc(100vh-3rem)] w-full max-w-lg overflow-y-auto bg-papel p-10 text-tinta shadow-xl focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={alCerrar} aria-label="Cerrar" className="absolute right-5 top-5 text-gris hover:text-tinta">
          <Icono nombre="cerrar" className="size-5" />
        </button>
        {children}
      </div>
    </div>
  );
}