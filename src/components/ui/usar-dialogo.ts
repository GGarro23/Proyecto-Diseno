"use client";

import { useEffect, useRef } from "react";

const SELECTOR_CONTROLES =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function useDialogo(abierto: boolean, alCerrar: () => void) {
  const referencia = useRef<HTMLDivElement>(null);
  const cerrar = useRef(alCerrar);

  useEffect(() => {
    cerrar.current = alCerrar;
  }, [alCerrar]);

  useEffect(() => {
    if (!abierto) return;

    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialogo = referencia.current;
    dialogo?.focus();

    const alTeclear = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        evento.preventDefault();
        cerrar.current();
        return;
      }

      if (evento.key !== "Tab" || !dialogo) return;

      const controles = Array.from(dialogo.querySelectorAll<HTMLElement>(SELECTOR_CONTROLES))
        .filter((elemento) =>
          elemento.getClientRects().length > 0 &&
          getComputedStyle(elemento).visibility !== "hidden"
        );

      if (controles.length === 0) {
        evento.preventDefault();
        dialogo.focus();
        return;
      }

      const primero = controles[0];
      const ultimo = controles[controles.length - 1];
      const activo = document.activeElement;

      if (evento.shiftKey && (activo === primero || !dialogo.contains(activo))) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && (activo === ultimo || !dialogo.contains(activo))) {
        evento.preventDefault();
        primero.focus();
      } else if (activo === dialogo) {
        evento.preventDefault();
        (evento.shiftKey ? ultimo : primero).focus();
      }
    };

    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("keydown", alTeclear);
      if (anterior?.isConnected) anterior.focus();
    };
  }, [abierto]);

  return referencia;
}
