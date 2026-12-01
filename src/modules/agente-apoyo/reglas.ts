import type { Curso, Inscripcion } from "@/modules/academia/schema";
import { tieneInventarioBajo, UMBRAL_INVENTARIO_BAJO } from "@/modules/catalogo-inventario/reglas";
import type { Producto } from "@/modules/catalogo-inventario/schema";
import { ocupacionCurso } from "@/modules/reportes/reportes";
import { enteroIa, limpiarTextoIa } from "@/lib/ia/salida";
import type { Prioridad, Recomendacion, TipoRecomendacion } from "./schema";

export const UMBRAL_OCUPACION_PROMOCION = 50;
export const UMBRAL_OCUPACION_CRITICA = 25;
export const CANTIDAD_SUGERIDA_MAXIMA = 500;
export const EXISTENCIAS_MAXIMAS = 100000;
export const MOTIVO_MINIMO = 15;
export const MOTIVO_MAXIMO = 400;
export const PRIORIDADES: Prioridad[] = ["Alta", "Media", "Baja"];

export type Propuesta = {
  idElemento: number;
  motivo: string;
  prioridad: Prioridad;
  cantidadSugerida: number | null;
};

export type Candidato = Propuesta & { nombre: string; existencias: number | null; datos: Record<string, unknown> };

const pendiente = (r: Recomendacion, tipo: TipoRecomendacion) => r.tipo === tipo && r.estado === "Pendiente";

export function cantidadPorReglas(existencias: number): number {
  return Math.max(UMBRAL_INVENTARIO_BAJO * 3 - existencias, 1);
}

export function productosParaReabastecer(productos: Producto[], recomendaciones: Recomendacion[]): Candidato[] {
  const yaPendientes = new Set(recomendaciones.filter((r) => pendiente(r, "Reabastecimiento")).map((r) => r.idProducto));
  return productos
    .filter((p) => tieneInventarioBajo(p) && !yaPendientes.has(p.idProducto))
    .map((p) => ({
      idElemento: p.idProducto,
      nombre: p.nombre,
      existencias: p.existencias,
      prioridad: p.existencias === 0 ? "Alta" : "Media",
      cantidadSugerida: cantidadPorReglas(p.existencias),
      motivo:
        p.existencias === 0
          ? "Producto agotado."
          : `Quedan ${p.existencias} ${p.existencias === 1 ? "unidad" : "unidades"}; el umbral de alerta es ${UMBRAL_INVENTARIO_BAJO}.`,
      datos: { idProducto: p.idProducto, nombre: p.nombre, idCategoria: p.idCategoria, precio: p.precio, existencias: p.existencias },
    }));
}

export function cursosParaPromocionar(cursos: Curso[], inscripciones: Inscripcion[], recomendaciones: Recomendacion[]): Candidato[] {
  const yaPendientes = new Set(recomendaciones.filter((r) => pendiente(r, "Promoción académica")).map((r) => r.idCurso));
  return cursos
    .filter((c) => c.estado === "Abierto" && !yaPendientes.has(c.idCurso))
    .map((c) => ({ curso: c, ...ocupacionCurso(c, inscripciones) }))
    .filter(({ curso, inscritos, porcentaje }) => inscritos < curso.cupoMaximo && porcentaje < UMBRAL_OCUPACION_PROMOCION)
    .map(({ curso, inscritos, porcentaje }) => {
      const libres = curso.cupoMaximo - inscritos;
      return {
        idElemento: curso.idCurso,
        nombre: curso.nombre,
        existencias: null,
        prioridad: porcentaje < UMBRAL_OCUPACION_CRITICA ? "Alta" : "Media",
        cantidadSugerida: null,
        motivo: `Ocupación de ${porcentaje}% (${inscritos} de ${curso.cupoMaximo} cupos); quedan ${libres} ${libres === 1 ? "cupo disponible" : "cupos disponibles"}.`,
        datos: { idCurso: curso.idCurso, nombre: curso.nombre, cupoMaximo: curso.cupoMaximo, inscritos, porcentajeOcupacion: porcentaje },
      };
    });
}

export function validarPropuestasIa(
  tipo: TipoRecomendacion,
  valor: unknown,
  candidatos: Candidato[]
): { validas: Propuesta[]; descartadas: number } {
  const lista = valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>).recomendaciones : undefined;
  if (!Array.isArray(lista)) return { validas: [], descartadas: 0 };
  const porId = new Map(candidatos.map((c) => [c.idElemento, c]));
  const usados = new Set<number>();
  const validas: Propuesta[] = [];
  let descartadas = 0;

  for (const elemento of lista) {
    const datos = elemento && typeof elemento === "object" && !Array.isArray(elemento) ? (elemento as Record<string, unknown>) : {};
    const idElemento = enteroIa(datos.idElemento, 1, Number.MAX_SAFE_INTEGER);
    const candidato = idElemento === null ? undefined : porId.get(idElemento);
    const prioridad = PRIORIDADES.find((p) => p === datos.prioridad);
    const motivo = limpiarTextoIa(datos.motivo, MOTIVO_MINIMO, MOTIVO_MAXIMO);
    let cantidadSugerida: number | null = null;
    let cantidadValida = true;

    if (tipo === "Reabastecimiento" && candidato) {
      cantidadSugerida = enteroIa(datos.cantidadSugerida, 1, CANTIDAD_SUGERIDA_MAXIMA);
      cantidadValida = cantidadSugerida !== null && (candidato.existencias ?? 0) + cantidadSugerida <= EXISTENCIAS_MAXIMAS;
    }

    if (!candidato || usados.has(candidato.idElemento) || !prioridad || !motivo || !cantidadValida) {
      descartadas++;
      continue;
    }
    usados.add(candidato.idElemento);
    validas.push({ idElemento: candidato.idElemento, prioridad, motivo, cantidadSugerida });
  }
  return { validas, descartadas };
}
