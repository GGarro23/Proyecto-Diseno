"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useRecomendaciones } from "@/components/agente/recomendaciones";
import { useInscripciones } from "@/components/academia/inscripciones";
import { usePedidosReales } from "@/components/pedidos/pedidos";
import { Insignia } from "@/components/ui/textos";
import {
  apiReporteAcademia,
  apiReporteInventario,
  apiReporteVentas,
  type ReporteAcademia,
  type ReporteInventario,
  type ReporteVentas,
} from "@/lib/api-reportes";
import { formatearColones } from "@/lib/formato";
import { UMBRAL_INVENTARIO_BAJO } from "@/modules/catalogo-inventario/reglas";
import { UMBRAL_OCUPACION_PROMOCION } from "@/modules/agente-apoyo/reglas";
import { MESES } from "@/modules/reportes/reportes";

const NOMBRES_ESTADO: Record<string, string> = {
  PENDIENTE: "Pendiente",
  EN_PREPARACION: "En preparación",
  EMPACADO: "Empacado",
  ENVIADO: "Enviado",
  LISTO_RETIRO: "Listo para retiro",
  RETIRADO: "Retirado",
};

const ETAPAS_ACTIVAS = ["PENDIENTE", "EN_PREPARACION", "EMPACADO", "LISTO_RETIRO"] as const;

function instante(fecha: string): number {
  const valor = new Date(fecha.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00")).getTime();
  return Number.isNaN(valor) ? 0 : valor;
}

function fechaLocal(milisegundos: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date(milisegundos));
}

function porcentaje(parte: number, total: number): number {
  return total ? Math.round((parte / total) * 100) : 0;
}

function plural(cantidad: number, singular: string, varios: string): string {
  return `${cantidad} ${cantidad === 1 ? singular : varios}`;
}

function lista(nombres: string[]): string {
  if (nombres.length <= 3) return nombres.join(", ");
  return `${nombres.slice(0, 3).join(", ")} y ${nombres.length - 3} más`;
}

export function ResumenAdmin() {
  const { pedidos, historial, cargando: cargandoPedidos, error: errorPedidos } = usePedidosReales();
  const inscripciones = useInscripciones();
  const recomendaciones = useRecomendaciones();

  const hoy = new Date();
  const anioActual = hoy.getFullYear();
  const mesActual = hoy.getMonth();
  const anios = [anioActual, anioActual - 1, anioActual - 2];
  const [anio, setAnio] = useState(anioActual);

  const [reporteVentas, setReporteVentas] = useState<{ anio: number; datos: ReporteVentas | null; error: string | null } | null>(null);

  useEffect(() => {
    let vigente = true;
    apiReporteVentas(`${anio}-01-01`, `${anio}-12-31`).then((resultado) => {
      if (!vigente) return;
      setReporteVentas(resultado.ok ? { anio, datos: resultado.dato, error: null } : { anio, datos: null, error: resultado.error });
    });
    return () => {
      vigente = false;
    };
  }, [anio]);

  const [reportes, setReportes] = useState<{
    inventario: ReporteInventario | null;
    errorInventario: string | null;
    academia: ReporteAcademia | null;
    errorAcademia: string | null;
  } | null>(null);

  useEffect(() => {
    let vigente = true;
    Promise.all([apiReporteInventario(), apiReporteAcademia()]).then(([inventario, academia]) => {
      if (!vigente) return;
      setReportes({
        inventario: inventario.ok ? inventario.dato : null,
        errorInventario: inventario.ok ? null : inventario.error,
        academia: academia.ok ? academia.dato : null,
        errorAcademia: academia.ok ? null : academia.error,
      });
    });
    return () => {
      vigente = false;
    };
  }, []);

  const cargandoVentas = reporteVentas?.anio !== anio;
  const ventas = cargandoVentas ? null : reporteVentas.datos;
  const errorVentas = cargandoVentas ? null : reporteVentas.error;
  const meses = Array.from({ length: 12 }, () => 0);
  for (const venta of ventas?.ventas ?? []) {
    const fecha = new Date(venta.fechaConfirmacion);
    if (!Number.isNaN(fecha.getTime())) meses[fecha.getMonth()] += Number(venta.subtotalLinea);
  }
  const maximo = Math.max(...meses, 1);

  const [ventasMes, setVentasMes] = useState<{ monto: number; error: string | null } | null>(null);
  useEffect(() => {
    let vigente = true;
    const inicio = `${anioActual}-${String(mesActual + 1).padStart(2, "0")}-01`;
    const fin = `${anioActual}-${String(mesActual + 1).padStart(2, "0")}-${String(new Date(anioActual, mesActual + 1, 0).getDate()).padStart(2, "0")}`;
    apiReporteVentas(inicio, fin).then((resultado) => {
      if (!vigente) return;
      setVentasMes(resultado.ok ? { monto: Number(resultado.dato.totalIngresos), error: null } : { monto: 0, error: resultado.error });
    });
    return () => {
      vigente = false;
    };
  }, [anioActual, mesActual]);

  const cargandoReportes = reportes === null;
  const productosReporte = reportes?.inventario?.productos ?? [];
  const cursosReporte = reportes?.academia?.cursos ?? [];

  const activosInventario = productosReporte.filter((p) => p.activo);
  const agotados = activosInventario.filter((p) => Number(p.existencias) === 0);
  const bajos = activosInventario.filter((p) => Number(p.existencias) > 0 && Number(p.existencias) <= UMBRAL_INVENTARIO_BAJO);
  const inventarioOrdenado = [...productosReporte].sort(
    (a, b) => Number(b.activo) - Number(a.activo) || Number(a.existencias) - Number(b.existencias) || a.nombre.localeCompare(b.nombre, "es")
  );

  const cursosAbiertos = cursosReporte.filter((c) => c.estado === "ABIERTO");
  const cuposAbiertos = cursosAbiertos.reduce((suma, c) => suma + Number(c.cupoMaximo), 0);
  const inscritosAbiertos = cursosAbiertos.reduce((suma, c) => suma + Number(c.inscritosConfirmados), 0);
  const ocupacionAcademia = porcentaje(inscritosAbiertos, cuposAbiertos);
  const cursosBajos = cursosAbiertos.filter((c) => porcentaje(Number(c.inscritosConfirmados), Number(c.cupoMaximo)) < UMBRAL_OCUPACION_PROMOCION);
  const cursosOrdenados = [...cursosReporte].sort(
    (a, b) =>
      Number(b.estado === "ABIERTO") - Number(a.estado === "ABIERTO") ||
      porcentaje(Number(a.inscritosConfirmados), Number(a.cupoMaximo)) - porcentaje(Number(b.inscritosConfirmados), Number(b.cupoMaximo))
  );

  const pagados = pedidos.filter((p) => p.estadoPago === "CONFIRMADO");
  const activos = pagados.filter((p) => (ETAPAS_ACTIVAS as readonly string[]).includes(p.estadoOperativo));
  const sinPreparar = activos.filter((p) => p.estadoOperativo === "PENDIENTE");
  const porEtapa = ETAPAS_ACTIVAS.map((etapa) => ({ etapa, cantidad: activos.filter((p) => p.estadoOperativo === etapa).length })).filter(
    (e) => e.cantidad > 0
  );

  const pendientesAgente = recomendaciones.dato.filter((r) => r.estado === "Pendiente");
  const pendientesAlta = pendientesAgente.filter((r) => r.prioridad === "Alta").length;

  const nombreCurso = (idCurso: number) => cursosReporte.find((c) => c.idCurso === idCurso)?.curso ?? "un curso";
  const actividad = [
    ...pedidos.map((p) => ({ fecha: instante(p.fechaCreacion), texto: `Pedido N.º ${p.idPedido} registrado` })),
    ...historial.map((c) => ({ fecha: instante(c.fechaCambio), texto: `Pedido N.º ${c.idPedido} pasó a ${NOMBRES_ESTADO[c.estadoNuevo] ?? c.estadoNuevo}` })),
    ...inscripciones.map((i) => ({ fecha: instante(i.fechaInscripcion), texto: `Nueva inscripción en ${nombreCurso(i.idCurso)}` })),
  ]
    .sort((a, b) => b.fecha - a.fecha)
    .slice(0, 5);

  const nombreMes = new Intl.DateTimeFormat("es-CR", { month: "long" }).format(hoy);

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="font-serif text-4xl sm:text-5xl">
          El pulso de <em className="text-naranja">Intervallum</em>
        </h1>
        <p className="mt-2 text-gris">Primero lo que requiere tu atención; después, los indicadores del período.</p>
      </div>

      <section aria-labelledby="titulo-atencion">
        <h2 id="titulo-atencion" className="font-serif text-3xl">
          Requiere atención
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Alerta
            titulo="Pedidos por preparar"
            cargando={cargandoPedidos}
            error={errorPedidos}
            cantidad={sinPreparar.length}
            detalle={
              sinPreparar.length
                ? `${plural(sinPreparar.length, "pedido pagado espera", "pedidos pagados esperan")} que se empiece a preparar.`
                : "No hay pedidos pagados esperando preparación."
            }
            href="/admin/pedidos"
            accion="Gestionar pedidos"
          />
          <Alerta
            titulo="Inventario bajo"
            cargando={cargandoReportes}
            error={reportes?.errorInventario ?? null}
            cantidad={agotados.length + bajos.length}
            detalle={
              agotados.length + bajos.length
                ? `${plural(agotados.length, "agotado", "agotados")} y ${plural(bajos.length, "con", "con")} ${UMBRAL_INVENTARIO_BAJO} unidades o menos: ${lista([...agotados, ...bajos].map((p) => p.nombre))}.`
                : `Todos los productos activos tienen más de ${UMBRAL_INVENTARIO_BAJO} unidades.`
            }
            href="/admin/inventario"
            accion="Revisar inventario"
          />
          <Alerta
            titulo="Cursos con baja ocupación"
            cargando={cargandoReportes}
            error={reportes?.errorAcademia ?? null}
            cantidad={cursosBajos.length}
            detalle={
              cursosBajos.length
                ? `Cursos abiertos por debajo del ${UMBRAL_OCUPACION_PROMOCION} % de su cupo: ${lista(cursosBajos.map((c) => c.curso))}.`
                : `Todos los cursos abiertos superan el ${UMBRAL_OCUPACION_PROMOCION} % de ocupación.`
            }
            href="/admin/academia"
            accion="Ver cursos"
          />
          <Alerta
            titulo="Recomendaciones del agente"
            cargando={recomendaciones.cargando}
            error={recomendaciones.error}
            cantidad={pendientesAgente.length}
            detalle={
              pendientesAgente.length
                ? `${plural(pendientesAgente.length, "recomendación pendiente", "recomendaciones pendientes")} de revisión${pendientesAlta ? `, ${pendientesAlta} con prioridad alta` : ""}.`
                : "No hay recomendaciones pendientes de revisión."
            }
            href="/admin/recomendaciones"
            accion="Revisar recomendaciones"
          />
        </div>
      </section>

      <section aria-labelledby="titulo-indicadores">
        <h2 id="titulo-indicadores" className="font-serif text-3xl">
          Indicadores
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <Indicador
            titulo={`Ventas de ${nombreMes} ${anioActual}`}
            valor={ventasMes === null ? "Cargando…" : ventasMes.error ? "No disponible" : formatearColones(ventasMes.monto)}
            criterio={ventasMes?.error ?? "Suma en colones de los pedidos con pago confirmado durante el mes en curso."}
            href="#reporte-ventas"
            accion="Ver ventas del año"
          />
          <Indicador
            titulo="Pedidos activos"
            valor={cargandoPedidos ? "Cargando…" : errorPedidos ? "No disponible" : String(activos.length)}
            criterio={
              errorPedidos ??
              (porEtapa.length
                ? `Pagados y aún no enviados ni retirados: ${porEtapa.map((e) => `${e.cantidad} ${NOMBRES_ESTADO[e.etapa].toLowerCase()}`).join(", ")}.`
                : "Pagados y aún no enviados ni retirados. No hay pedidos en proceso.")
            }
            href="/admin/pedidos"
            accion="Ver pedidos"
          />
          <Indicador
            titulo="Ocupación de la academia"
            valor={cargandoReportes ? "Cargando…" : reportes.errorAcademia ? "No disponible" : `${ocupacionAcademia} %`}
            criterio={
              reportes?.errorAcademia ??
              `Inscritos confirmados entre cupos de los cursos abiertos: ${inscritosAbiertos} de ${cuposAbiertos} cupos en ${plural(cursosAbiertos.length, "curso", "cursos")}.`
            }
            href="/admin/academia"
            accion="Ver academia"
          />
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <section id="reporte-ventas" aria-labelledby="titulo-ventas" className="scroll-mt-24 min-w-0 border border-borde bg-papel p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="titulo-ventas" className="font-serif text-3xl">
                Ventas {anio}
              </h2>
              <p className="mt-2 font-serif text-3xl">
                {cargandoVentas ? "Cargando…" : errorVentas ? "No disponible" : formatearColones(ventas?.totalIngresos ?? 0)}
                <span className="font-sans text-xs text-gris"> acumulado del año, pagos confirmados</span>
              </p>
            </div>
            <select
              value={anio}
              onChange={(evento) => setAnio(Number(evento.target.value))}
              className="rounded-md border border-borde bg-white px-3 py-2 text-sm"
              aria-label="Año del reporte"
            >
              {anios.map((valor) => (
                <option key={valor} value={valor}>
                  {valor}
                </option>
              ))}
            </select>
          </div>
          {errorVentas && (
            <p role="alert" className="mt-4 text-sm text-error">
              {errorVentas} Intenta recargar la página.
            </p>
          )}
          <div className="mt-8 flex h-48 items-end gap-1 border-b sm:gap-3 border-borde" role="img" aria-label={`Ventas por mes de ${anio}`}>
            {meses.map((monto, indice) => (
              <div key={indice} className="flex h-full flex-1 flex-col items-center justify-end" title={`${MESES[indice]}: ${formatearColones(monto)}`}>
                <div
                  className={indice === mesActual && anio === anioActual ? "w-full bg-naranja" : "w-full bg-cafe"}
                  style={{ height: `${(monto / maximo) * 100}%`, minHeight: monto ? 4 : 0 }}
                />
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1 text-center text-xs sm:gap-3 text-gris">
            {MESES.map((mes, indice) => (
              <span key={indice} className="flex-1">
                {mes}
              </span>
            ))}
          </div>
        </section>

        <section aria-labelledby="titulo-actividad" className="min-w-0 border border-borde bg-papel p-5 sm:p-7">
          <h2 id="titulo-actividad" className="font-serif text-3xl">
            Actividad reciente
          </h2>
          {actividad.length === 0 ? (
            <p className="mt-4 text-sm text-gris">{cargandoPedidos ? "Cargando…" : "Sin actividad registrada."}</p>
          ) : (
            <ul className="mt-4">
              {actividad.map((elemento, indice) => (
                <li key={indice} className="flex gap-3 border-b border-borde py-3 text-sm">
                  <span className="w-20 shrink-0 text-xs text-gris">{fechaLocal(elemento.fecha)}</span>
                  <span>{elemento.texto}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <section aria-labelledby="titulo-existencias" className="min-w-0 border border-borde bg-papel p-5 sm:p-7">
          <h2 id="titulo-existencias" className="font-serif text-3xl">
            Existencias
          </h2>
          <p className="mt-1 text-xs text-gris">Ordenado por urgencia: primero agotados y con {UMBRAL_INVENTARIO_BAJO} unidades o menos.</p>
          {reportes?.errorInventario && (
            <p role="alert" className="mt-4 text-sm text-error">
              {reportes.errorInventario}
            </p>
          )}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-gris">
                <tr>
                  <th className="pb-2 font-medium">Producto</th>
                  <th className="pb-2 font-medium">Categoría</th>
                  <th className="pb-2 text-right font-medium">Unidades</th>
                  <th className="pb-2 text-right font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {inventarioOrdenado.map((producto) => (
                  <tr key={producto.idProducto} className="border-t border-borde">
                    <td className="py-3">{producto.nombre}</td>
                    <td className="py-3 text-gris">{producto.categoria}</td>
                    <td className="py-3 text-right">{producto.existencias}</td>
                    <td className="py-3 text-right">
                      {!producto.activo ? (
                        <span className="text-gris">Inactivo</span>
                      ) : Number(producto.existencias) === 0 ? (
                        <Insignia>Agotado</Insignia>
                      ) : Number(producto.existencias) <= UMBRAL_INVENTARIO_BAJO ? (
                        <Insignia>Bajo</Insignia>
                      ) : (
                        <span className="text-gris">Normal</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="titulo-cursos" className="min-w-0 border border-borde bg-papel p-5 sm:p-7">
          <h2 id="titulo-cursos" className="font-serif text-3xl">
            Ocupación por curso
          </h2>
          <p className="mt-1 text-xs text-gris">Inscritos confirmados entre el cupo máximo. Primero los cursos abiertos con menor ocupación.</p>
          {reportes?.errorAcademia && (
            <p role="alert" className="mt-4 text-sm text-error">
              {reportes.errorAcademia}
            </p>
          )}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wider text-gris">
                <tr>
                  <th className="pb-2 font-medium">Curso</th>
                  <th className="pb-2 font-medium">Estado</th>
                  <th className="pb-2 text-right font-medium">Inscritos</th>
                  <th className="pb-2 text-right font-medium">Ocupación</th>
                </tr>
              </thead>
              <tbody>
                {cursosOrdenados.map((curso) => {
                  const ocupacion = porcentaje(Number(curso.inscritosConfirmados), Number(curso.cupoMaximo));
                  const baja = curso.estado === "ABIERTO" && ocupacion < UMBRAL_OCUPACION_PROMOCION;
                  return (
                    <tr key={curso.idCurso} className="border-t border-borde">
                      <td className="py-3">{curso.curso}</td>
                      <td className="py-3 text-gris">{curso.estado === "ABIERTO" ? "Abierto" : "Cerrado"}</td>
                      <td className="py-3 text-right">
                        {curso.inscritosConfirmados} / {curso.cupoMaximo}
                      </td>
                      <td className="py-3 text-right">{baja ? <Insignia>{`Baja · ${ocupacion} %`}</Insignia> : `${ocupacion} %`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

function Alerta({
  titulo,
  cargando,
  error,
  cantidad,
  detalle,
  href,
  accion,
}: {
  titulo: string;
  cargando: boolean;
  error: string | null;
  cantidad: number;
  detalle: string;
  href: string;
  accion: string;
}) {
  const atencion = !cargando && !error && cantidad > 0;
  return (
    <article
      className={`flex flex-col border bg-papel p-5 sm:p-6 ${atencion ? "border-naranja border-l-4" : "border-borde"}`}
      aria-label={`${titulo}: ${cargando ? "cargando" : error ? "no disponible" : atencion ? `${cantidad}, requiere atención` : "al día"}`}
    >
      <h3 className="text-sm font-semibold text-tinta">{titulo}</h3>
      {!cargando && !error && (
        <span
          className={`mt-2 w-fit rounded-full px-2.5 py-0.5 text-xs font-semibold ${atencion ? "bg-naranja text-white" : "border border-borde text-gris"}`}
        >
          {atencion ? "Requiere atención" : "✓ Al día"}
        </span>
      )}
      <p className={`mt-3 font-serif text-4xl ${atencion ? "text-naranja-oscuro" : "text-tinta"}`}>{cargando ? "…" : error ? "—" : cantidad}</p>
      <p className="mt-2 flex-1 text-sm text-gris">{cargando ? "Cargando…" : error ? `${error} Intenta recargar la página.` : detalle}</p>
      <EnlaceAccion href={href}>{accion}</EnlaceAccion>
    </article>
  );
}

function Indicador({ titulo, valor, criterio, href, accion }: { titulo: string; valor: string; criterio: string; href: string; accion: string }) {
  return (
    <article className="flex flex-col border border-borde bg-papel p-6">
      <h3 className="text-sm text-gris">{titulo}</h3>
      <p className="mt-2 font-serif text-3xl">{valor}</p>
      <p className="mt-2 flex-1 text-xs text-gris">{criterio}</p>
      <EnlaceAccion href={href}>{accion}</EnlaceAccion>
    </article>
  );
}

function EnlaceAccion({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="mt-4 inline-flex w-fit items-center gap-1 rounded-md text-sm font-semibold text-naranja underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-naranja"
    >
      {children} <span aria-hidden>→</span>
    </Link>
  );
}
