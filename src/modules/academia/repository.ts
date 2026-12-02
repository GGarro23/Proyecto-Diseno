import type { PoolClient } from "pg";
import { consulta } from "@/lib/db";
import type { Asistencia, CursoAcademia, Horario, Inscripcion } from "./schema";
import type { DatosCurso } from "./validaciones";
import { DIAS_SEMANA } from "./validaciones";

type FilaCurso = {
  idCurso: number;
  nombre: string;
  descripcion: string;
  cupoMaximo: number;
  estado: "ABIERTO" | "CERRADO";
  idProfesor: number | null;
  imagenUrl: string | null;
  profesor: string | null;
  cuposDisponibles: number;
};

type FilaHorario = { idHorario: number; idCurso: number; diaSemana: number; horaInicio: string; horaFin: string };

export type CursoParaValidar = { idCurso: number; nombre: string; estado: "Abierto" | "Cerrado"; inscritos: number; cupoMaximo: number };

const estadoBd = (estado: DatosCurso["estado"]) => (estado === "Abierto" ? "ABIERTO" : "CERRADO");

export async function listarOferta(): Promise<CursoAcademia[]> {
  const [cursos, horarios] = await Promise.all([
    consulta<FilaCurso>(
      `SELECT c.id_curso AS "idCurso", c.nombre, c.descripcion, c.cupo_maximo AS "cupoMaximo", c.estado,
              c.id_profesor AS "idProfesor", c.imagen_url AS "imagenUrl", u.nombre AS profesor,
              GREATEST(c.cupo_maximo - COALESCE(i.ocupados, 0), 0)::integer AS "cuposDisponibles"
         FROM curso c
         LEFT JOIN usuario u ON u.id_usuario = c.id_profesor
         LEFT JOIN (SELECT id_curso, COUNT(*)::integer AS ocupados FROM inscripcion WHERE estado = 'CONFIRMADA' GROUP BY id_curso) i
           ON i.id_curso = c.id_curso
        ORDER BY c.id_curso`
    ),
    consulta<FilaHorario>(
      `SELECT id_horario AS "idHorario", id_curso AS "idCurso", dia_semana AS "diaSemana",
              hora_inicio::text AS "horaInicio", hora_fin::text AS "horaFin"
         FROM horario ORDER BY dia_semana, hora_inicio`
    ),
  ]);
  const todos: Horario[] = horarios.map((h) => ({
    idHorario: h.idHorario,
    idCurso: h.idCurso,
    diaSemana: DIAS_SEMANA[Number(h.diaSemana) - 1],
    horaInicio: h.horaInicio.slice(0, 5),
    horaFin: h.horaFin.slice(0, 5),
  }));
  return cursos.map((c) => ({
    curso: {
      idCurso: c.idCurso,
      nombre: c.nombre,
      descripcion: c.descripcion,
      cupoMaximo: c.cupoMaximo,
      estado: c.estado === "ABIERTO" ? "Abierto" : "Cerrado",
      idProfesor: c.idProfesor,
      imagenUrl: c.imagenUrl ?? "",
    },
    horarios: todos.filter((h) => h.idCurso === c.idCurso),
    profesor: c.profesor,
    cuposDisponibles: c.cuposDisponibles,
  }));
}

export async function cifras(): Promise<{ profesores: number; cursosAbiertos: number }> {
  const filas = await consulta<{ profesores: number; cursosAbiertos: number }>(
    `SELECT (SELECT COUNT(DISTINCT u.id_usuario) FROM usuario u
               JOIN usuario_rol ur ON ur.id_usuario = u.id_usuario
               JOIN rol r ON r.id_rol = ur.id_rol
              WHERE r.nombre = 'Profesor' AND u.activo)::integer AS profesores,
            (SELECT COUNT(*) FROM curso WHERE estado = 'ABIERTO')::integer AS "cursosAbiertos"`
  );
  return filas[0];
}

export function listarCursosParaValidar(): Promise<CursoParaValidar[]> {
  return consulta<CursoParaValidar>(
    `SELECT c.id_curso AS "idCurso", c.nombre, c.cupo_maximo AS "cupoMaximo",
            CASE c.estado WHEN 'ABIERTO' THEN 'Abierto' ELSE 'Cerrado' END AS estado,
            (SELECT COUNT(*) FROM inscripcion i WHERE i.id_curso = c.id_curso AND i.estado = 'CONFIRMADA')::integer AS inscritos
       FROM curso c`
  );
}

export async function insertarCurso(datos: DatosCurso): Promise<number> {
  const filas = await consulta<{ idCurso: number }>(
    `INSERT INTO curso (nombre, descripcion, cupo_maximo, estado, imagen_url)
     VALUES ($1, $2, $3, $4, $5) RETURNING id_curso AS "idCurso"`,
    [datos.nombre, datos.descripcion, Number(datos.cupoMaximo), estadoBd(datos.estado), datos.imagenUrl || null]
  );
  return filas[0].idCurso;
}

export async function actualizarCurso(idCurso: number, datos: DatosCurso): Promise<boolean> {
  const filas = await consulta(
    `UPDATE curso SET nombre = $2, descripcion = $3, cupo_maximo = $4, estado = $5, imagen_url = $6
      WHERE id_curso = $1 RETURNING id_curso`,
    [idCurso, datos.nombre, datos.descripcion, Number(datos.cupoMaximo), estadoBd(datos.estado), datos.imagenUrl || null]
  );
  return filas.length > 0;
}

export async function insertarHorario(idCurso: number, dia: number, inicio: string, fin: string): Promise<number> {
  const filas = await consulta<{ idHorario: number }>(
    `INSERT INTO horario (id_curso, dia_semana, hora_inicio, hora_fin) VALUES ($1, $2, $3, $4) RETURNING id_horario AS "idHorario"`,
    [idCurso, dia, inicio, fin]
  );
  return filas[0].idHorario;
}

export async function actualizarHorario(idHorario: number, dia: number, inicio: string, fin: string): Promise<boolean> {
  const filas = await consulta(
    "UPDATE horario SET dia_semana = $2, hora_inicio = $3, hora_fin = $4 WHERE id_horario = $1 RETURNING id_horario",
    [idHorario, dia, inicio, fin]
  );
  return filas.length > 0;
}

export function listarProfesores(): Promise<{ idUsuario: number; nombre: string }[]> {
  return consulta(
    `SELECT DISTINCT u.id_usuario AS "idUsuario", u.nombre
       FROM usuario u
       JOIN usuario_rol ur ON ur.id_usuario = u.id_usuario
       JOIN rol r ON r.id_rol = ur.id_rol
      WHERE u.activo AND r.nombre = 'Profesor'
      ORDER BY u.nombre`
  );
}

export async function asignarProfesor(idCurso: number, idProfesor: number): Promise<boolean> {
  const filas = await consulta("UPDATE curso SET id_profesor = $2 WHERE id_curso = $1 RETURNING id_curso", [idCurso, idProfesor]);
  return filas.length > 0;
}

const CAMPOS_INSCRIPCION = `
  SELECT i.id_inscripcion AS "idInscripcion", u.nombre AS "nombreEstudiante",
         i.id_usuario AS "idUsuario", i.id_curso AS "idCurso",
         i.fecha_inscripcion::text AS "fechaInscripcion",
         CASE WHEN i.estado = 'CONFIRMADA' THEN 'Activa' ELSE 'Finalizada' END AS estado
    FROM inscripcion i JOIN usuario u ON u.id_usuario = i.id_usuario`;

export type AlcanceConsulta = { tipo: "todas" } | { tipo: "propias"; idUsuario: number; comoProfesor: boolean };

export function listarInscripciones(alcance: AlcanceConsulta): Promise<Inscripcion[]> {
  if (alcance.tipo === "todas") return consulta<Inscripcion>(`${CAMPOS_INSCRIPCION} ORDER BY i.fecha_inscripcion DESC, i.id_inscripcion DESC`);
  return consulta<Inscripcion>(
    `${CAMPOS_INSCRIPCION}
      WHERE i.id_usuario = $1
         OR ($2::boolean AND EXISTS (SELECT 1 FROM curso c WHERE c.id_curso = i.id_curso AND c.id_profesor = $1))
      ORDER BY i.fecha_inscripcion DESC, i.id_inscripcion DESC`,
    [alcance.idUsuario, alcance.comoProfesor]
  );
}

export async function situacionInscripcion(idUsuario: number, idCurso: number) {
  const filas = await consulta<{ estado: "ABIERTO" | "CERRADO"; cupos: number; yaInscrito: boolean; puedeInscribirse: boolean }>(
    `SELECT c.estado,
            (c.cupo_maximo - (SELECT COUNT(*) FROM inscripcion i WHERE i.id_curso = c.id_curso AND i.estado = 'CONFIRMADA'))::integer AS cupos,
            EXISTS (SELECT 1 FROM inscripcion i WHERE i.id_curso = c.id_curso AND i.id_usuario = $1) AS "yaInscrito",
            EXISTS (SELECT 1 FROM usuario u JOIN usuario_rol ur ON ur.id_usuario = u.id_usuario JOIN rol r ON r.id_rol = ur.id_rol
                     WHERE u.id_usuario = $1 AND u.activo AND r.nombre IN ('Cliente', 'Estudiante')) AS "puedeInscribirse"
       FROM curso c WHERE c.id_curso = $2`,
    [idUsuario, idCurso]
  );
  return filas[0] ?? null;
}

export async function inscribir(idUsuario: number, idCurso: number): Promise<number> {
  const filas = await consulta<{ idInscripcion: number }>(`SELECT inscribir_en_curso($1, $2) AS "idInscripcion"`, [idUsuario, idCurso]);
  return Number(filas[0].idInscripcion);
}

export function listarAsistencias(alcance: AlcanceConsulta): Promise<Asistencia[]> {
  const base = `
    SELECT a.id_asistencia AS "idAsistencia", a.id_inscripcion AS "idInscripcion", a.fecha::text AS fecha,
           CASE WHEN a.estado_asistencia = 'PRESENTE' THEN 'Presente' ELSE 'Ausente' END AS "estadoAsistencia"
      FROM asistencia a JOIN inscripcion i ON i.id_inscripcion = a.id_inscripcion`;
  if (alcance.tipo === "todas") return consulta<Asistencia>(`${base} ORDER BY a.fecha DESC, a.id_asistencia`);
  return consulta<Asistencia>(
    `${base}
      WHERE i.id_usuario = $1
         OR ($2::boolean AND EXISTS (SELECT 1 FROM curso c WHERE c.id_curso = i.id_curso AND c.id_profesor = $1))
      ORDER BY a.fecha DESC, a.id_asistencia`,
    [alcance.idUsuario, alcance.comoProfesor]
  );
}

export async function bloquearCursoParaAsistencia(cliente: PoolClient, idCurso: number) {
  const curso = await cliente.query<{ idProfesor: number | null }>(
    `SELECT id_profesor AS "idProfesor" FROM curso WHERE id_curso = $1 FOR UPDATE`,
    [idCurso]
  );
  if (!curso.rows[0]) return null;
  const [horarios, inscritas] = await Promise.all([
    cliente.query<{ dia: number }>("SELECT DISTINCT dia_semana AS dia FROM horario WHERE id_curso = $1 ORDER BY dia_semana", [idCurso]),
    cliente.query<{ idInscripcion: number }>(
      `SELECT id_inscripcion AS "idInscripcion" FROM inscripcion WHERE id_curso = $1 AND estado = 'CONFIRMADA' FOR UPDATE`,
      [idCurso]
    ),
  ]);
  return {
    idProfesor: curso.rows[0].idProfesor === null ? null : Number(curso.rows[0].idProfesor),
    dias: horarios.rows.map((h) => DIAS_SEMANA[Number(h.dia) - 1]),
    inscripciones: new Set(inscritas.rows.map((i) => Number(i.idInscripcion))),
  };
}

export async function insertarAsistencia(cliente: PoolClient, idInscripcion: number, fecha: string, presente: boolean): Promise<number> {
  const resultado = await cliente.query<{ idAsistencia: number }>(
    `INSERT INTO asistencia (id_inscripcion, fecha, estado_asistencia) VALUES ($1, $2::date, $3) RETURNING id_asistencia AS "idAsistencia"`,
    [idInscripcion, fecha, presente ? "PRESENTE" : "AUSENTE"]
  );
  return Number(resultado.rows[0].idAsistencia);
}
