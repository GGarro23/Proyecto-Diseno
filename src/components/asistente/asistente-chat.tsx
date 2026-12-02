"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Icono } from "@/components/ui/icono";
import { llamarApi } from "@/lib/api";
import { formatearColones } from "@/lib/formato";
import {
  LARGO_MAXIMO_USUARIO,
  MENSAJES_MAXIMOS,
  type MensajeChat,
  type RespuestaAsistente,
} from "@/modules/asistente-compras/schema";

type MensajeVista = MensajeChat & Partial<Omit<RespuestaAsistente, "texto">>;

const SUGERENCIAS = ["Busco una guitarra para empezar", "¿Qué cursos de violín hay?", "Accesorios para mi violín"];

const BIENVENIDA: MensajeVista = {
  rol: "asistente",
  texto: "¡Hola! Soy el asistente de Intervallum. Cuéntame qué instrumento, accesorio o curso buscas y te ayudo a encontrarlo.",
};

export function AsistenteChat() {
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeVista[]>([BIENVENIDA]);
  const [entrada, setEntrada] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (lista.current) lista.current.scrollTop = lista.current.scrollHeight;
  }, [mensajes, enviando, abierto]);

  useEffect(() => {
    if (abierto) campo.current?.focus();
  }, [abierto]);

  if (ruta.startsWith("/admin")) return null;

  const enviar = async (texto: string) => {
    const limpio = texto.trim();
    if (!limpio || enviando || limpio.length > LARGO_MAXIMO_USUARIO) return;
    const nuevos: MensajeVista[] = [...mensajes, { rol: "usuario", texto: limpio }];
    setMensajes(nuevos);
    setEntrada("");
    setError(null);
    setEnviando(true);
    const historial = nuevos
      .filter((m) => m !== BIENVENIDA)
      .slice(-MENSAJES_MAXIMOS)
      .map(({ rol, texto: t }) => ({ rol, texto: t }));
    const resultado = await llamarApi<RespuestaAsistente>("/api/asistente", "POST", { mensajes: historial });
    setEnviando(false);
    if (!resultado.ok) {
      setError(resultado.error);
      return;
    }
    setMensajes((actuales) => [...actuales, { rol: "asistente", ...resultado.dato }]);
  };

  const alEnviar = (evento: FormEvent) => {
    evento.preventDefault();
    void enviar(entrada);
  };

  const reiniciar = () => {
    setMensajes([BIENVENIDA]);
    setError(null);
    setEntrada("");
  };

  return (
    <>
      {abierto && (
        <section
          aria-label="Asistente de compras"
          className="fixed bottom-40 right-6 z-50 flex h-[min(560px,calc(100vh-12rem))] w-[min(380px,calc(100vw-3rem))] flex-col overflow-hidden rounded-2xl border border-borde bg-papel shadow-2xl"
        >
          <header className="flex items-center justify-between gap-3 bg-cafe px-5 py-4 text-papel">
            <div>
              <p className="font-serif text-xl leading-tight">Asistente Intervallum</p>
              <p className="text-xs text-papel/70">Te ayudo a elegir instrumentos y cursos</p>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={reiniciar} className="rounded-md px-2 py-1 text-xs text-papel/80 hover:bg-papel/10 hover:text-papel">
                Reiniciar
              </button>
              <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar asistente" className="rounded-md p-1 hover:bg-papel/10">
                <Icono nombre="cerrar" className="size-5" />
              </button>
            </div>
          </header>

          <div ref={lista} className="flex-1 space-y-4 overflow-y-auto px-4 py-5" aria-live="polite">
            {mensajes.map((m, i) => (
              <div key={i} className={m.rol === "usuario" ? "flex justify-end" : "flex flex-col items-start gap-2"}>
                <p
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm ${
                    m.rol === "usuario" ? "rounded-br-sm bg-naranja text-white" : "rounded-bl-sm bg-crema text-tinta"
                  }`}
                >
                  {m.texto}
                </p>
                {m.origen === "Reglas" && <span className="text-[11px] text-gris">Búsqueda automática en el catálogo (sin IA)</span>}
                {m.productos?.map((p) => (
                  <Link
                    key={`p${p.idProducto}`}
                    href={`/catalogo/${p.idProducto}`}
                    onClick={() => setAbierto(false)}
                    className="flex w-[85%] items-center gap-3 rounded-xl border border-borde bg-white p-2 transition hover:border-cafe"
                  >
                    {p.imagenUrl ? (
                      <img src={p.imagenUrl} alt="" className="size-12 shrink-0 rounded-lg object-cover" />
                    ) : (
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-crema text-cafe">♪</span>
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{p.nombre}</span>
                      <span className="block text-sm font-semibold text-naranja">{formatearColones(p.precio)}</span>
                    </span>
                  </Link>
                ))}
                {m.cursos?.map((c) => (
                  <Link
                    key={`c${c.idCurso}`}
                    href={`/academia/${c.idCurso}`}
                    onClick={() => setAbierto(false)}
                    className="flex w-[85%] items-center gap-3 rounded-xl border border-borde bg-white p-2 transition hover:border-cafe"
                  >
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-naranja-claro text-cafe">
                      <Icono nombre="libro" className="size-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{c.nombre}</span>
                      <span className="block text-xs text-gris">
                        {c.cuposDisponibles} {c.cuposDisponibles === 1 ? "cupo" : "cupos"}
                        {c.horarios.length > 0 && ` · ${c.horarios.join(", ")}`}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            ))}
            {enviando && <p className="w-fit rounded-2xl rounded-bl-sm bg-crema px-4 py-2.5 text-sm text-gris">Buscando en el catálogo…</p>}
            {error && <p className="rounded-xl bg-error-claro px-4 py-2.5 text-sm text-error">{error}</p>}
            {mensajes.length === 1 && !enviando && (
              <div className="flex flex-wrap gap-2">
                {SUGERENCIAS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void enviar(s)}
                    className="rounded-full border border-borde bg-white px-3 py-1.5 text-xs text-cafe hover:border-cafe"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={alEnviar} className="border-t border-borde bg-white px-4 py-3">
            <div className="flex items-end gap-2">
              <textarea
                ref={campo}
                value={entrada}
                onChange={(e) => setEntrada(e.target.value.slice(0, LARGO_MAXIMO_USUARIO))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void enviar(entrada);
                  }
                }}
                rows={1}
                maxLength={LARGO_MAXIMO_USUARIO}
                placeholder="Escribe tu pregunta…"
                aria-label="Mensaje para el asistente"
                className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-borde px-3 py-2 text-sm focus:border-cafe"
              />
              <button
                type="submit"
                disabled={enviando || !entrada.trim()}
                aria-label="Enviar mensaje"
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-naranja text-white transition disabled:opacity-40"
              >
                <Icono nombre="flecha" className="size-5" />
              </button>
            </div>
            <p className="mt-2 flex justify-between gap-3 text-[11px] text-gris">
              <span>El asistente usa IA y puede equivocarse. Confirma precio y disponibilidad en cada ficha.</span>
              <span className="shrink-0">
                {entrada.length}/{LARGO_MAXIMO_USUARIO}
              </span>
            </p>
          </form>
        </section>
      )}

      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        aria-label={abierto ? "Cerrar asistente" : "Abrir asistente de compras"}
        title="Asistente de compras"
        className="group fixed bottom-24 right-6 z-40 flex items-center gap-3 rounded-full bg-cafe p-4 text-papel shadow-lg transition hover:shadow-xl"
      >
        {!abierto && <span className="hidden text-sm font-medium group-hover:inline">Asistente</span>}
        {abierto ? (
          <Icono nombre="cerrar" className="size-6" />
        ) : (
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-4 3v-3H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z" />
            <path d="M12 8.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8z" />
          </svg>
        )}
      </button>
    </>
  );
}
