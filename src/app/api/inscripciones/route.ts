
import { consulta } from "@/lib/db";
import {
  ErrorApi,
  exito,
  leerCuerpo,
  manejar,
} from "@/lib/respuesta";

import { requerirSesion } from "@/modules/autenticacion-usuarios/service";

import {
  prepararNotificacionInscripcion,
  enviarYRegistrarNotificacion,
} from "@/modules/notificaciones/service";

type Solicitud = {
  idCurso?: unknown;
};

type FilaInscripcion = {
  idInscripcion: number;
  nombreEstudiante: string;
  idUsuario: number;
  idCurso: number;
  fechaInscripcion: string;
  estado: "Activa" | "Finalizada";
};

function traducirError(error: unknown): never {
  if (
    error &&
    typeof error === "object" &&
    "code" in error
  ) {
    if (error.code === "23505") {
      throw new ErrorApi(
        409,
        "Ya tienes una inscripción registrada en este curso."
      );
    }

    if (error.code === "23503") {
      throw new ErrorApi(
        404,
        "El curso no existe."
      );
    }

    if (error.code === "P0001") {
      throw new ErrorApi(
        409,
        "No es posible inscribirse: el curso está cerrado, no tiene cupos disponibles o tu cuenta no cumple los requisitos."
      );
    }
  }

  throw error;
}

const CAMPOS = `
  SELECT
    i.id_inscripcion AS "idInscripcion",
    u.nombre AS "nombreEstudiante",
    i.id_usuario AS "idUsuario",
    i.id_curso AS "idCurso",
    i.fecha_inscripcion::text AS "fechaInscripcion",
    CASE
      WHEN i.estado = 'CONFIRMADA'
        THEN 'Activa'
      ELSE 'Finalizada'
    END AS estado
  FROM inscripcion i
  JOIN usuario u
    ON u.id_usuario = i.id_usuario
`;

/**
 * GET /api/inscripciones
 * Consulta según los permisos del usuario.
 */
export function GET() {
  return manejar(async () => {
    const sesion = await requerirSesion();
    const idUsuario = sesion.usuario.idUsuario;

    let condicion = "WHERE i.id_usuario = $1";

    if (
      sesion.roles.includes("Administrador") ||
      sesion.roles.includes("Administrador del sistema")
    ) {
      condicion = "WHERE $1::bigint > 0";
    } else if (sesion.roles.includes("Profesor")) {
      condicion = `
        WHERE i.id_usuario = $1
           OR EXISTS (
             SELECT 1
             FROM curso c
             WHERE c.id_curso = i.id_curso
               AND c.id_profesor = $1
           )
      `;
    }

    const inscripciones =
      await consulta<FilaInscripcion>(
        `${CAMPOS}
         ${condicion}
         ORDER BY
           i.fecha_inscripcion DESC,
           i.id_inscripcion DESC`,
        [idUsuario]
      );

    return exito(inscripciones);
  });
}

/**
 * POST /api/inscripciones
 *
 * RF-37: registrar inscripción.
 * RF-29: enviar correo de confirmación.
 *
 * Un error de correo no revierte
 * una inscripción ya confirmada.
 */
export function POST(peticion: Request) {
  return manejar(async () => {
    const sesion = await requerirSesion();

    const cuerpo =
      await leerCuerpo<Solicitud>(peticion);

    const idCurso = Number(cuerpo.idCurso);

    if (
      !Number.isSafeInteger(idCurso) ||
      idCurso <= 0
    ) {
      throw new ErrorApi(
        400,
        "Selecciona un curso válido."
      );
    }

    let idInscripcion: number;

    // 1. Confirmar inscripción en PostgreSQL.
    try {
      const filas = await consulta<{
        idInscripcion: number;
      }>(
        `SELECT inscribir_en_curso($1, $2)
         AS "idInscripcion"`,
        [sesion.usuario.idUsuario, idCurso]
      );

      idInscripcion = Number(
        filas[0].idInscripcion
      );
    } catch (error) {
      traducirError(error);
    }

    // 2. Notificar después de confirmar.
    // Este bloque NO debe revertir la inscripción.
    try {
      const notificacion =
        await prepararNotificacionInscripcion(
          idInscripcion
        );

      const resultado =
        await enviarYRegistrarNotificacion(
          notificacion
        );

      console.info(
        "Notificación de inscripción:",
        {
          idInscripcion,
          estado: resultado.estadoSolicitud,
        }
      );
    } catch (error) {
      console.error(
        "La inscripción fue confirmada, pero falló la notificación:",
        error instanceof Error
          ? error.message
          : "Error desconocido"
      );
    }

    // 3. Responder siempre con la inscripción
    // confirmada, independientemente del SMTP.
    return exito(
      {
        idInscripcion,
        idCurso,
      },
      201
    );
  });
}
