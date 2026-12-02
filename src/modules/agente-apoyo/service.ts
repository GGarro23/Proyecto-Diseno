import { transaccion } from "@/lib/db";
import { ErrorIa, iaDisponible } from "@/lib/ia/gemini";
import { ErrorApi } from "@/lib/respuesta";
import { requerirPermiso } from "@/modules/autenticacion-usuarios/service";
import { consultasDe, propuestasConIa } from "./ia";
import * as repositorio from "./repository";
import { cursosParaPromocionar, productosParaReabastecer, type Candidato } from "./reglas";
import type { RecomendacionDetalle, ResultadoGeneracion, TipoRecomendacion } from "./schema";

const PERMISO = "agente.usar";
const MAXIMO_CANDIDATOS_IA = 15;

const AVISOS_IA: Record<ErrorIa["motivo"], string> = {
  "sin-clave": "La IA no está configurada; se usaron las reglas del sistema.",
  cuota: "Se agotó la cuota de la IA; se usaron las reglas del sistema.",
  configuracion: "La IA rechazó la solicitud (revisa la clave o el modelo); se usaron las reglas del sistema.",
  tiempo: "La IA tardó demasiado; se usaron las reglas del sistema.",
  servicio: "La IA no está disponible; se usaron las reglas del sistema.",
  respuesta: "La IA devolvió una respuesta inválida; se usaron las reglas del sistema.",
  pasos: "La IA no terminó a tiempo; se usaron las reglas del sistema.",
};

export async function consultar(): Promise<RecomendacionDetalle[]> {
  await requerirPermiso(PERMISO);
  return repositorio.listar();
}

async function candidatosDe(tipo: TipoRecomendacion): Promise<Candidato[]> {
  const actuales = await repositorio.listar();
  return tipo === "Reabastecimiento"
    ? productosParaReabastecer(await repositorio.productos(), actuales)
    : cursosParaPromocionar(await repositorio.cursos(), await repositorio.inscripciones(), actuales);
}

export async function generar(tipo: TipoRecomendacion): Promise<ResultadoGeneracion> {
  await requerirPermiso(PERMISO);
  if (tipo !== "Reabastecimiento" && tipo !== "Promoción académica") throw new ErrorApi(400, "Tipo de recomendación inválido.");

  let candidatos: Candidato[];
  try {
    candidatos = await candidatosDe(tipo);
  } catch (error) {
    console.error(error);
    throw new ErrorApi(500, "El agente no pudo leer los datos. Intenta de nuevo.");
  }
  if (candidatos.length === 0) return { creadas: 0, conIa: 0, conReglas: 0, descartadas: 0, aviso: null };

  const finales: repositorio.PropuestaRegistro[] = candidatos.map((c) => ({
    idElemento: c.idElemento,
    motivo: c.motivo,
    prioridad: c.prioridad,
    cantidadSugerida: c.cantidadSugerida,
    origen: "Reglas",
    consultas: null,
  }));
  let descartadas = 0;
  let aviso: string | null = null;

  if (!iaDisponible()) {
    aviso = AVISOS_IA["sin-clave"];
  } else {
    const paraIa = candidatos.slice(0, MAXIMO_CANDIDATOS_IA);
    try {
      const resultado = await propuestasConIa(tipo, paraIa);
      const porId = new Map(resultado.validas.map((v) => [v.idElemento, v]));
      finales.forEach((f, i) => {
        const propuesta = porId.get(f.idElemento);
        if (propuesta) finales[i] = { ...propuesta, origen: "IA", consultas: consultasDe(resultado.pasos, f.idElemento) };
      });
      descartadas = resultado.descartadas;
      const sinIa = paraIa.length - resultado.validas.length;
      if (sinIa > 0) aviso = `${sinIa} ${sinIa === 1 ? "recomendación se completó" : "recomendaciones se completaron"} con las reglas porque la respuesta de la IA no pasó la validación.`;
    } catch (error) {
      console.error(error);
      aviso = error instanceof ErrorIa ? AVISOS_IA[error.motivo] : AVISOS_IA.servicio;
    }
  }

  try {
    const creadas = await transaccion((cliente) => repositorio.registrar(cliente, tipo, finales));
    const conIa = creadas.filter((c) => c.origen === "IA").length;
    return { creadas: creadas.length, conIa, conReglas: creadas.length - conIa, descartadas, aviso };
  } catch (error) {
    console.error(error);
    throw new ErrorApi(500, "El agente no pudo guardar las recomendaciones. Intenta de nuevo.");
  }
}

export async function marcarRevisada(idRecomendacion: number): Promise<RecomendacionDetalle> {
  const sesion = await requerirPermiso(PERMISO);
  if (!Number.isSafeInteger(idRecomendacion) || idRecomendacion <= 0) throw new ErrorApi(400, "Recomendación inválida.");
  const actual = await repositorio.buscar(idRecomendacion);
  if (!actual) throw new ErrorApi(404, "La recomendación no existe.");
  if (actual.estado === "Revisada") throw new ErrorApi(409, "Esta recomendación ya fue revisada.");
  if (!(await repositorio.marcarRevisada(idRecomendacion, sesion.usuario.idUsuario))) {
    throw new ErrorApi(409, "Esta recomendación ya fue revisada.");
  }
  return (await repositorio.buscar(idRecomendacion))!;
}
