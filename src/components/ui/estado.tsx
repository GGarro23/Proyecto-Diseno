import type { ReactNode } from "react";

export function EstadoCarga({ texto, className = "" }: { texto: string; className?: string }) {
  return (
    <p role="status" className={`flex items-center justify-center gap-3 py-12 text-base text-gris ${className}`}>
      <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-borde border-t-naranja" />
      {texto}
    </p>
  );
}

export function EstadoVacio({ titulo, detalle, accion, className = "" }: { titulo: string; detalle?: string; accion?: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col items-center gap-2 px-6 py-12 text-center ${className}`}>
      <span aria-hidden className="font-serif text-4xl leading-none text-cafe/60">
        ♪
      </span>
      <p className="font-medium text-tinta">{titulo}</p>
      {detalle && <p className="max-w-md text-base text-gris">{detalle}</p>}
      {accion && <div className="mt-2">{accion}</div>}
    </div>
  );
}

export function EstadoError({ texto, accion, className = "" }: { texto: string; accion?: ReactNode; className?: string }) {
  return (
    <div role="alert" className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-l-4 border-error bg-error-claro px-5 py-4 text-base text-error ${className}`}>
      <span className="flex-1">{texto}</span>
      {accion}
    </div>
  );
}
