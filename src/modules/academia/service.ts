import { transaccion } from "@/lib/db";
import { CODIGOS_BD, esErrorBd } from "@/lib/errores";
import { ErrorApi, leerId } from "@/lib/respuesta";
import { aTexto, espacios } from "@/lib/validacion";
import { requerirPermiso, requerirSesion } from "@/modules/autenticacion-usuarios/service";
import type { Sesion } from "@/modules/autenticacion-usuarios/schema";
import * as repositorio from "./repository";
import { enviarYRegistrarNotificacion, prepararNotificacionInscripcion } from "@/modules/notificaciones/service";
import type { Asistencia, CursoAcademia, DiaSemana, Inscripcion } from "./schema";
import { DIAS_SEMANA, validarCurso, validarFechaAsistencia, validarIntervalo, type DatosCurso } from "./validaciones";

const PERMISO_ADMINISTRAR = "academia.administrar";
const MAXIMO_REGISTROS_ASISTENCIA = 300;

function objeto(valor: unknown, mensaje: string): Record<string, unknown> {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) throw new ErrorApi(400, mensaje);
  return valor as Record<string, unknown>;
}

function hoyEnCostaRica(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Costa_Rica" }).format(new Date());
}

function alcanceDe(sesion: Sesion): repositorio.AlcanceConsulta {
  if (sesion.roles.includes("Administrador") || sesion.roles.includes("Administrador del sistema")) return { tipo: "todas" };
  return { tipo: "propias", idUsuario: sesion.usuario.idUsuario, comoProfesor: sesion.roles.includes("Profesor") };
}

export function obtenerOfertaAcademica(): Promise<CursoAcademia[]> {
  return repositorio.listarOferta();
}

export async function obtenerCursoPorId(idCurso: number): Promise<CursoAcademia | null> {
  return (await repositorio.listarOferta()).find((c) => c.curso.idCurso === idCurso) ?? null;
}

export function obtenerCifrasAcademia() {
  return repositorio.cifras();
}

function leerDatosCurso(cuerpo: Record<string, unknown>): DatosCurso {
  if (cuerpo.estado !== "Abierto" && cuerpo.estado !== "Cerrado") {
    throw new ErrorApi(400, "Estado de curso inválido.", { estado: "Selecciona un estado válido." });
  }
  return {
    nombre: espacios(aTexto(cuerpo.nombre)),
    descripcion: aTexto(cuerpo.descripcion).trim(),
    cupoMaximo: typeof cuerpo.cupoMaximo === "number" ? String(cuerpo.cupoMaximo) : aTexto(cuerpo.cupoMaximo).trim(),
    estado: cuerpo.estado,
    imagenUrl: aTexto(cuerpo.imagenUrl).trim(),
  };
}

async function comprobarCurso(datos: DatosCurso, idCurso?: number) {
  const cursos = await repositorio.listarCursosParaValidar();
  const actual = idCurso === undefined ? undefined : cursos.find((c) => c.idCurso === idCurso);
  if (idCurso !== undefined && !actual) throw new ErrorApi(404, "El curso no existe.");
  const errores = validarCurso(datos, actual?.inscritos ?? 0, cursos, idCurso);
  if (Object.keys(errores).length) {
    const duplicado = errores.nombre === "Ya existe un curso con ese nombre.";
    throw new ErrorApi(duplicado ? 409 : 400, "Revisa los datos del curso.", errores);
  }
}

function traducirErrorCurso(error: unknown): never {
  if (esErrorBd(error, CODIGOS_BD.unico)) throw new ErrorApi(409, "Ya existe un curso con ese nombre.", { nombre: "Ya existe un curso con ese nombre." });
  if (esErrorBd(error, CODIGOS_BD.restriccion, CODIGOS_BD.nulo, CODIGOS_BD.textoLargo)) throw new ErrorApi(400, "Los datos del curso incumplen una restricción.");
  if (esErrorBd(error, CODIGOS_BD.reglaDeNegocio)) throw new ErrorApi(409, "El cupo máximo es inferior a las inscripciones confirmadas.");
  throw error;
}

export async function crearCurso(cuerpo: unknown): Promise<{ idCurso: number; nombre: string }> {
  await requerirPermiso(PERMISO_ADMINISTRAR);
  const datos = leerDatosCurso(objeto(cuerpo, "Indica los datos del curso."));
  await comprobarCurso(datos);
  try {
    return { idCurso: await repositorio.insertarCurso(datos), nombre: datos.nombre };
  } catch (error) {
    traducirErrorCurso(error);
  }
}

export async function editarCurso(cuerpo: unknown): Promise<{ idCurso: number; nombre: string }> {
  await requerirPermiso(PERMISO_ADMINISTRAR);
  const datosCuerpo = objeto(cuerpo, "Indica los datos del curso.");
  const idCurso = leerId(datosCuerpo.idCurso, "Identificador de curso inválido.");
  const datos = leerDatosCurso(datosCuerpo);
  await comprobarCurso(datos, idCurso);
  let actualizado: boolean;
  try {
    actualizado = await repositorio.actualizarCurso(idCurso, datos);
  } catch (error) {
    traducirErrorCurso(error);
  }
  if (!actualizado) throw new ErrorApi(404, "El curso no existe.");
  return { idCurso, nombre: datos.nombre };
}

function leerHorario(cuerpo: Record<string, unknown>) {
  const datos = {
    diaSemana: aTexto(cuerpo.diaSemana) as DiaSemana,
    horaInicio: aTexto(cuerpo.horaInicio).trim(),
    horaFin: aTexto(cuerpo.horaFin).trim(),
  };
  const error = validarIntervalo(datos);
  if (error) throw new ErrorApi(400, error);
  return { dia: DIAS_SEMANA.indexOf(datos.diaSemana) + 1, inicio: datos.horaInicio, fin: datos.horaFin };
}

function traducirErrorHorario(error: unknown): never {
  if (esErrorBd(error, CODIGOS_BD.reglaDeNegocio, CODIGOS_BD.unico, CODIGOS_BD.restriccion)) {
    throw new ErrorApi(409, "El horario se cruza con otro del curso o del profesor, o ya está registrado.");
  }
  if (esErrorBd(error, CODIGOS_BD.referencia)) throw new ErrorApi(404, "El curso no existe.");
  throw error;
}

export async function crearHorario(cuerpo: unknown): Promise<{ idHorario: number }> {
  await requerirPermiso(PERMISO_ADMINISTRAR);
  const datos = objeto(cuerpo, "Indica los datos del horario.");
  const idCurso = leerId(datos.idCurso, "Identificador de curso inválido.");
  const horario = leerHorario(datos);
  try {
    return { idHorario: await repositorio.insertarHorario(idCurso, horario.dia, horario.inicio, horario.fin) };
  } catch (error) {
    traducirErrorHorario(error);
  }
}

export async function editarHorario(cuerpo: unknown): Promise<{ idHorario: number }> {
  await requerirPermiso(PERMISO_ADMINISTRAR);
  const datos = objeto(cuerpo, "Indica los datos del horario.");
  const idHorario = leerId(datos.idHorario, "Identificador de horario inválido.");
  const horario = leerHorario(datos);
  let actualizado: boolean;
  try {
    actualizado = await repositorio.actualizarHorario(idHorario, horario.dia, horario.inicio, horario.fin);
  } catch (error) {
    traducirErrorHorario(error);
  }
  if (!actualizado) throw new ErrorApi(404, "El horario no existe.");
  return { idHorario };
}

export async function consultarProfesores() {
  await requerirPermiso(PERMISO_ADMINISTRAR);
  return repositorio.listarProfesores();
}

export async function asignarProfesor(cuerpo: unknown): Promise<{ idCurso: number; idProfesor: number }> {
  await requerirPermiso(PERMISO_ADMINISTRAR);
  const datos = objeto(cuerpo, "Indica el curso y el profesor.");
  const idCurso = leerId(datos.idCurso, "Identificador de curso inválido.");
  const idProfesor = leerId(datos.idProfesor, "Identificador de profesor inválido.");
  let asignado: boolean;
  try {
    asignado = await repositorio.asignarProfesor(idCurso, idProfesor);
  } catch (error) {
    if (esErrorBd(error, CODIGOS_BD.reglaDeNegocio, CODIGOS_BD.referencia)) {
      throw new ErrorApi(409, "El usuario no es un profesor activo o tiene horarios incompatibles.");
    }
    throw error;
  }
  if (!asignado) throw new ErrorApi(404, "El curso no existe.");
  return { idCurso, idProfesor };
}

export async function consultarInscripciones(): Promise<Inscripcion[]> {
  return repositorio.listarInscripciones(alcanceDe(await requerirSesion()));
}

export async function inscribir(cuerpo: unknown): Promise<{ idInscripcion: number; idCurso: number }> {
  const sesion = await requerirSesion();
  const idCurso = leerId(objeto(cuerpo, "Selecciona un curso.").idCurso, "Selecciona un curso válido.");
  const situacion = await repositorio.situacionInscripcion(sesion.usuario.idUsuario, idCurso);
  if (!situacion) throw new ErrorApi(404, "El curso no existe.");
  if (!situacion.puedeInscribirse) throw new ErrorApi(403, "Solo las cuentas de cliente pueden inscribirse en cursos.");
  if (situacion.yaInscrito) throw new ErrorApi(409, "Ya tienes una inscripción registrada en este curso.");
  if (situacion.estado === "CERRADO") throw new ErrorApi(409, "El curso está cerrado y no recibe inscripciones.");
  if (situacion.cupos <= 0) throw new ErrorApi(409, "El curso ya no tiene cupos disponibles.");
  let idInscripcion: number;
  try {
    idInscripcion = await repositorio.inscribir(sesion.usuario.idUsuario, idCurso);
  } catch (error) {
    if (esErrorBd(error, CODIGOS_BD.unico)) throw new ErrorApi(409, "Ya tienes una inscripción registrada en este curso.");
    if (esErrorBd(error, CODIGOS_BD.reglaDeNegocio)) throw new ErrorApi(409, "No fue posible completar la inscripción: el curso cambió mientras te inscribías. Revisa los cupos e intenta de nuevo.");
    throw error;
  }
  await notificarInscripcion(idInscripcion);
  return { idInscripcion, idCurso };
}

async function notificarInscripcion(idInscripcion: number): Promise<void> {
  try {
    await enviarYRegistrarNotificacion(await prepararNotificacionInscripcion(idInscripcion));
  } catch (error) {
    console.error("La inscripción fue confirmada, pero falló la notificación:", error);
  }
}

export async function consultarAsistencias(): Promise<Asistencia[]> {
  return repositorio.listarAsistencias(alcanceDe(await requerirSesion()));
}

function leerFecha(valor: unknown): string {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) throw new ErrorApi(400, "La fecha debe tener formato AAAA-MM-DD.");
  const fecha = new Date(`${valor}T00:00:00Z`);
  if (!Number.isFinite(fecha.valueOf()) || fecha.toISOString().slice(0, 10) !== valor) throw new ErrorApi(400, "La fecha de la sesión no es válida.");
  return valor;
}

export async function registrarAsistencias(cuerpo: unknown): Promise<Asistencia[]> {
  const sesion = await requerirPermiso("asistencias.registrar");
  const datos = objeto(cuerpo, "Indica los datos de la asistencia.");
  const idCurso = leerId(datos.idCurso, "Identificador de curso inválido.");
  const fecha = leerFecha(datos.fecha);
  if (!Array.isArray(datos.registros) || datos.registros.length === 0) throw new ErrorApi(400, "Selecciona al menos un estudiante inscrito.");
  if (datos.registros.length > MAXIMO_REGISTROS_ASISTENCIA) throw new ErrorApi(400, "Demasiados registros en una solicitud.");
  const registros = datos.registros.map((valor) => {
    const registro = objeto(valor, "Registro de asistencia inválido.");
    if (registro.estadoAsistencia !== "Presente" && registro.estadoAsistencia !== "Ausente") throw new ErrorApi(400, "Estado de asistencia inválido.");
    return { idInscripcion: leerId(registro.idInscripcion, "Inscripción inválida."), presente: registro.estadoAsistencia === "Presente" };
  });
  if (new Set(registros.map((r) => r.idInscripcion)).size !== registros.length) throw new ErrorApi(400, "Hay estudiantes duplicados en la solicitud.");

  try {
    return await transaccion(async (cliente) => {
      const curso = await repositorio.bloquearCursoParaAsistencia(cliente, idCurso);
      if (!curso) throw new ErrorApi(404, "El curso no existe.");
      if (curso.idProfesor !== sesion.usuario.idUsuario) throw new ErrorApi(403, "No tienes asignado este curso.");
      const errorFecha = validarFechaAsistencia(fecha, curso.dias, hoyEnCostaRica());
      if (errorFecha) throw new ErrorApi(400, errorFecha);
      if (registros.some((r) => !curso.inscripciones.has(r.idInscripcion))) {
        throw new ErrorApi(409, "Hay estudiantes sin inscripción confirmada en este curso.");
      }
      const creadas: Asistencia[] = [];
      for (const r of registros) {
        const idAsistencia = await repositorio.insertarAsistencia(cliente, r.idInscripcion, fecha, r.presente);
        creadas.push({ idAsistencia, idInscripcion: r.idInscripcion, fecha, estadoAsistencia: r.presente ? "Presente" : "Ausente" });
      }
      return creadas;
    });
  } catch (error) {
    if (esErrorBd(error, CODIGOS_BD.unico)) throw new ErrorApi(409, "La asistencia para esta fecha ya está registrada.");
    if (esErrorBd(error, CODIGOS_BD.referencia, CODIGOS_BD.reglaDeNegocio)) throw new ErrorApi(409, "Alguna inscripción no existe o no está confirmada.");
    throw error;
  }
}
