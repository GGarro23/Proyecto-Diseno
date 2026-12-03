"use client";

import { useId, type ComponentProps, type ReactNode } from "react";

const control =
  "w-full border border-borde bg-white px-4 py-3 text-base text-tinta focus:border-cafe aria-[invalid=true]:border-error aria-[invalid=true]:bg-error-claro/40";

type Base = { etiqueta: string; error?: string; ayuda?: string };

type Envoltura = Base & { idAyuda: string; idError: string; children: ReactNode };

function Envoltura({ etiqueta, error, ayuda, idAyuda, idError, children }: Envoltura) {
  return (
    <label className="flex flex-col gap-2 text-base text-tinta">
      {etiqueta}
      {children}
      {ayuda && !error && (
        <span id={idAyuda} className="text-sm text-gris">
          {ayuda}
        </span>
      )}
      {error && (
        <span id={idError} className="flex items-start gap-1.5 text-sm font-medium text-error">
          <span aria-hidden className="mt-px inline-flex size-3.5 shrink-0 items-center justify-center rounded-full bg-error text-[9px] font-bold text-white">
            !
          </span>
          {error}
        </span>
      )}
    </label>
  );
}

function descripcion(error: string | undefined, ayuda: string | undefined, idError: string, idAyuda: string) {
  if (error) return idError;
  if (ayuda) return idAyuda;
  return undefined;
}

function useIds() {
  const id = useId();
  return { idAyuda: `${id}-ayuda`, idError: `${id}-error` };
}

export function Campo({ etiqueta, error, ayuda, className = "", ...props }: Base & ComponentProps<"input">) {
  const ids = useIds();
  return (
    <Envoltura etiqueta={etiqueta} error={error} ayuda={ayuda} {...ids}>
      <input
        className={`${control} ${className}`}
        aria-invalid={!!error}
        aria-describedby={descripcion(error, ayuda, ids.idError, ids.idAyuda)}
        {...props}
      />
    </Envoltura>
  );
}

export function AreaTexto({ etiqueta, error, ayuda, className = "", ...props }: Base & ComponentProps<"textarea">) {
  const ids = useIds();
  return (
    <Envoltura etiqueta={etiqueta} error={error} ayuda={ayuda} {...ids}>
      <textarea
        className={`${control} min-h-24 ${className}`}
        aria-invalid={!!error}
        aria-describedby={descripcion(error, ayuda, ids.idError, ids.idAyuda)}
        {...props}
      />
    </Envoltura>
  );
}

export function Selector({ etiqueta, error, ayuda, className = "", children, ...props }: Base & ComponentProps<"select">) {
  const ids = useIds();
  return (
    <Envoltura etiqueta={etiqueta} error={error} ayuda={ayuda} {...ids}>
      <select
        className={`${control} ${className}`}
        aria-invalid={!!error}
        aria-describedby={descripcion(error, ayuda, ids.idError, ids.idAyuda)}
        {...props}
      >
        {children}
      </select>
    </Envoltura>
  );
}
