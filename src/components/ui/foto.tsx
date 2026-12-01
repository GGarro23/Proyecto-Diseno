"use client";

import { useState } from "react";

type Props = { src: string; alt: string; className?: string; simbolo?: string };

export function Foto({ src, alt, className = "", simbolo = "♪" }: Props) {
  const [fallida, setFallida] = useState<string | null>(null);

  if (!src || fallida === src) {
    return (
      <div
        role="img"
        aria-label={`${alt}. Imagen no disponible`}
        className={`flex flex-col items-center justify-center gap-2 bg-crema text-cafe ${className}`}
      >
        <span aria-hidden className="font-serif text-5xl leading-none">
          {simbolo}
        </span>
        <span aria-hidden className="text-xs text-gris">
          Imagen no disponible
        </span>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-borde ${className}`}>
      <img src={src} alt={alt} loading="lazy" onError={() => setFallida(src)} className="absolute inset-0 h-full w-full object-cover" />
    </div>
  );
}
