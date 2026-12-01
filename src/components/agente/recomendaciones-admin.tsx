"use client";

import { useCallback, useState } from "react";
import { useSesion } from "@/components/sesion/proveedor-sesion";
import { Aviso, avisoError, type MensajeAviso } from "@/components/ui/aviso";
import { Boton } from "@/components/ui/boton";
import { Icono } from "@/components/ui/icono";
import { Insignia, Sobretitulo } from "@/components/ui/textos";
import { llamarApi } from "@/lib/api";
import type { Prioridad, RecomendacionDetalle, ResultadoGeneracion, TipoRecomendacion } from "@/modules/agente-apoyo/schema";
import { useRecomendaciones } from "./recomendaciones";
import { formatearFecha } from "@/lib/formato";
import { EstadoCarga, EstadoVacio } from "@/components/ui/estado";

const FILTROS = ["Pendientes", "Revisadas", "Todas"] as const;

const ORDEN_PRIORIDAD: Record<Prioridad, number> = { Alta: 0, Media: 1, Baja: 2 };

const ESTILO_PRIORIDAD: Record<Prioridad, string> = {
  Alta: "bg-naranja text-white",
  Media: "bg-naranja-claro text-cafe",
  Baja: "border border-borde text-gris",
};

export function RecomendacionesAdmin() {
  const { sesion } = useSesion();
  const { dato: recomendaciones, cargando, error, recargar } = useRecomendaciones();
  const [ocupado, setOcupado] = useState<TipoRecomendacion | null>(null);
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]>("Pendientes");
  const [aviso, setAviso] = useState<MensajeAviso | null>(null);
  const cerrarAviso = useCallback(() => setAviso(null), []);

  if (!sesion) return null;

  const pendientes = recomendaciones.filter((r) => r.estado === "Pendiente").length;
  const visibles = recomendaciones
    .filter((r) => filtro === "Todas" || (filtro === "Pendientes" ? r.estado === "Pendiente" : r.estado === "Revisada"))
    .sort(
      (a, b) =>
        (a.estado === "Pendiente" && b.estado === "Pendiente" ? ORDEN_PRIORIDAD[a.prioridad ?? "Media"] - ORDEN_PRIORIDAD[b.prioridad ?? "Media"] : 0) ||
        b.fechaGeneracion.localeCompare(a.fechaGeneracion) ||
        b.idRecomendacion - a.idRecomendacion
    );

  const generar = async (tipo: TipoRecomendacion) => {
    setOcupado(tipo);
    const resultado = await llamarApi<ResultadoGeneracion>("/api/recomendaciones", "POST", { tipo });
    setOcupado(null);
    if (!resultado.ok) return setAviso(avisoError(resultado.error));
    recargar();
    const { creadas: n, conIa, conReglas, aviso: nota } = resultado.dato;
    const texto = tipo === "Reabastecimiento" ? "de reabastecimiento" : "de promoción académica";
    const detalle = n > 0 ? ` (${conIa} con IA, ${conReglas} con reglas)` : "";
    const base = n === 0 ? `No hay recomendaciones nuevas ${texto}` : `${n} ${n === 1 ? "recomendación nueva" : "recomendaciones nuevas"} ${texto}${detalle}`;
    setAviso(nota ? `${base}. ${nota}` : base);
    if (n > 0) setFiltro("Pendientes");
  };

  const revisar = async (r: RecomendacionDetalle) => {
    const resultado = await llamarApi<RecomendacionDetalle>(`/api/recomendaciones/${r.idRecomendacion}/revision`, "POST");
    if (resultado.ok) recargar();
    setAviso(resultado.ok ? `Recomendación sobre ${r.elemento} marcada como revisada` : avisoError(resultado.error));
  };

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Sobretitulo>Administración · Agente de apoyo</Sobretitulo>
        <h1 className="mt-3 font-serif text-4xl sm:text-5xl">
          Recomendaciones para <em className="text-naranja">revisar</em>
        </h1>
        <p className="mt-2 text-gris">
          {pendientes} {pendientes === 1 ? "recomendación pendiente" : "recomendaciones pendientes"}. El agente solo sugiere; no cambia
          inventario ni cursos.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {FILTROS.map((f) => (
            <button
              key={f}
              onClick={() => setFiltro(f)}
              className={`border px-4 py-2 text-sm ${f === filtro ? "border-cafe bg-cafe text-papel" : "border-borde bg-papel hover:border-cafe"}`}
            >
              {f}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Boton variante="secundario" disabled={ocupado !== null} onClick={() => generar("Promoción académica")} className="rounded-md">
            {ocupado === "Promoción académica" ? "El agente está analizando…" : "Generar promoción académica"}
          </Boton>
          <Boton disabled={ocupado !== null} onClick={() => generar("Reabastecimiento")} className="rounded-md">
            {ocupado === "Reabastecimiento" ? "El agente está analizando…" : "Generar reabastecimiento"}
          </Boton>
        </div>
      </div>

      <section className="border border-borde bg-papel px-4 sm:px-7">
        {cargando ? (
          <EstadoCarga texto="Cargando recomendaciones…" />
        ) : error ? (
          <p className="py-12 text-center text-error">{error}</p>
        ) : visibles.length === 0 ? (
          <EstadoVacio
            titulo={filtro === "Revisadas" ? "Todavía no hay recomendaciones revisadas." : "No hay recomendaciones en esta lista."}
            detalle={filtro === "Revisadas" ? "Las recomendaciones que marques como revisadas aparecerán aquí." : "Usa los botones de arriba para que el agente analice el inventario o la academia."}
          />
        ) : (
          <ul>
            {visibles.map((r) => (
              <li key={r.idRecomendacion} className="flex flex-wrap items-center gap-4 border-b border-borde py-6 last:border-b-0 sm:gap-6">
                <span className="flex size-14 shrink-0 items-center justify-center bg-naranja-claro text-cafe">
                  <Icono nombre={r.tipo === "Reabastecimiento" ? "caja" : "libro"} className="size-6" />
                </span>
                <div className="min-w-0 flex-1 basis-56">
                  <div className="flex flex-wrap items-center gap-2">
                    <Insignia>{r.tipo}</Insignia>
                    {r.prioridad && (
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${ESTILO_PRIORIDAD[r.prioridad]}`}>Prioridad {r.prioridad.toLowerCase()}</span>
                    )}
                    <span className="rounded-full border border-borde px-2.5 py-0.5 text-xs text-gris">
                      {r.origen === "IA" ? "Generada con IA" : "Generada con reglas"}
                    </span>
                  </div>
                  <h2 className="mt-2 font-serif text-2xl">{r.elemento}</h2>
                  <p className="mt-1 whitespace-pre-line text-sm text-gris">{r.motivo}</p>
                  {r.cantidadSugerida !== null && (
                    <p className="mt-1 text-sm font-medium text-tinta">
                      Cantidad sugerida: {r.cantidadSugerida} {r.cantidadSugerida === 1 ? "unidad" : "unidades"}
                    </p>
                  )}
                  {r.consultasAgente && <p className="mt-1 text-xs text-gris">El agente consultó: {r.consultasAgente}</p>}
                  <p className="mt-1 text-xs text-gris">
                    Generada el {formatearFecha(r.fechaGeneracion)}
                    {r.estado === "Revisada" && ` · Revisada el ${formatearFecha(r.fechaRevision)} por ${r.revisor}`}
                  </p>
                </div>
                {r.estado === "Pendiente" ? (
                  <Boton variante="secundario" onClick={() => revisar(r)} className="rounded-md">Marcar revisada</Boton>
                ) : (
                  <span className="text-sm font-medium text-gris">Revisada</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <Aviso texto={aviso} alCerrar={cerrarAviso} />
    </div>
  );
}
