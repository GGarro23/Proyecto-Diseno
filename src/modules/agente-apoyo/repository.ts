import type { PoolClient } from "pg";
import { consulta } from "@/lib/db";
import type { Curso, Inscripcion } from "@/modules/academia/schema";
import type { Producto } from "@/modules/catalogo-inventario/schema";
import type { Propuesta } from "./reglas";
import type { Recomendacion, RecomendacionDetalle } from "./schema";

const TIPO_A_BD: Record<Recomendacion["tipo"], string> = {
  Reabastecimiento: "REABASTECIMIENTO",
  "Promoción académica": "PROMOCION_ACADEMICA",
};

const COLUMNAS = `
  r.id_recomendacion AS "idRecomendacion",
  CASE r.tipo WHEN 'REABASTECIMIENTO' THEN 'Reabastecimiento' ELSE 'Promoción académica' END AS tipo,
  r.id_producto AS "idProducto",
  r.id_curso AS "idCurso",
  r.motivo,
  to_char(r.fecha_generacion AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD"T"HH24:MI:SS') AS "fechaGeneracion",
  CASE r.estado WHEN 'PENDIENTE' THEN 'Pendiente' ELSE 'Revisada' END AS estado,
  to_char(r.fecha_revision AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD"T"HH24:MI:SS') AS "fechaRevision",
  r.id_revisor AS "idRevisor",
  CASE r.origen WHEN 'IA' THEN 'IA' ELSE 'Reglas' END AS origen,
  CASE r.prioridad WHEN 'ALTA' THEN 'Alta' WHEN 'MEDIA' THEN 'Media' WHEN 'BAJA' THEN 'Baja' END AS prioridad,
  r.cantidad_sugerida AS "cantidadSugerida",
  r.consultas_agente AS "consultasAgente",
  COALESCE(p.nombre, c.nombre, '') AS elemento,
  u.nombre AS revisor`;

const DESDE = `
  FROM recomendacion r
  LEFT JOIN producto p ON p.id_producto = r.id_producto
  LEFT JOIN curso c ON c.id_curso = r.id_curso
  LEFT JOIN usuario u ON u.id_usuario = r.id_revisor`;

export async function listar(): Promise<RecomendacionDetalle[]> {
  return consulta<RecomendacionDetalle>(`SELECT ${COLUMNAS} ${DESDE} ORDER BY r.fecha_generacion DESC, r.id_recomendacion DESC`);
}

export async function buscar(idRecomendacion: number): Promise<RecomendacionDetalle | null> {
  const filas = await consulta<RecomendacionDetalle>(`SELECT ${COLUMNAS} ${DESDE} WHERE r.id_recomendacion = $1`, [idRecomendacion]);
  return filas[0] ?? null;
}

export async function productos(): Promise<Producto[]> {
  return consulta<Producto>(
    `SELECT id_producto AS "idProducto", id_categoria AS "idCategoria", codigo, nombre,
            COALESCE(descripcion, '') AS descripcion, precio, activo, existencias,
            COALESCE(imagen_url, '') AS "imagenUrl"
       FROM producto`
  );
}

export async function cursos(): Promise<Curso[]> {
  return consulta<Curso>(
    `SELECT id_curso AS "idCurso", nombre, descripcion, cupo_maximo AS "cupoMaximo",
            CASE estado WHEN 'ABIERTO' THEN 'Abierto' ELSE 'Cerrado' END AS estado,
            id_profesor AS "idProfesor", COALESCE(imagen_url, '') AS "imagenUrl"
       FROM curso`
  );
}

export async function inscripciones(): Promise<Inscripcion[]> {
  return consulta<Inscripcion>(
    `SELECT id_inscripcion AS "idInscripcion", id_usuario AS "idUsuario", id_curso AS "idCurso",
            fecha_inscripcion::TEXT AS "fechaInscripcion",
            CASE estado WHEN 'CONFIRMADA' THEN 'Activa' ELSE 'Finalizada' END AS estado
       FROM inscripcion`
  );
}

export type PropuestaRegistro = Propuesta & { origen: Recomendacion["origen"]; consultas: string | null };

export async function registrar(cliente: PoolClient, tipo: Recomendacion["tipo"], propuestas: PropuestaRegistro[]): Promise<PropuestaRegistro[]> {
  const creadas: PropuestaRegistro[] = [];
  for (const p of propuestas) {
    const { rowCount } = await cliente.query(
      `INSERT INTO recomendacion (tipo, id_producto, id_curso, motivo, origen, prioridad, cantidad_sugerida, consultas_agente)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT DO NOTHING`,
      [
        TIPO_A_BD[tipo],
        tipo === "Reabastecimiento" ? p.idElemento : null,
        tipo === "Promoción académica" ? p.idElemento : null,
        p.motivo,
        p.origen === "IA" ? "IA" : "REGLAS",
        p.prioridad.toUpperCase(),
        tipo === "Reabastecimiento" ? p.cantidadSugerida : null,
        p.consultas,
      ]
    );
    if (rowCount) creadas.push(p);
  }
  return creadas;
}

export async function ventasProducto(idProducto: number, dias: number) {
  const filas = await consulta<{ unidades: number; pedidos: number; enCarritos: number }>(
    `SELECT
       (SELECT COALESCE(SUM(d.cantidad), 0)::INT FROM detalle_pedido d JOIN pedido p ON p.id_pedido = d.id_pedido
         WHERE d.id_producto = $1 AND p.estado_pago = 'CONFIRMADO' AND p.fecha_creacion >= NOW() - make_interval(days => $2)) AS unidades,
       (SELECT COUNT(DISTINCT d.id_pedido)::INT FROM detalle_pedido d JOIN pedido p ON p.id_pedido = d.id_pedido
         WHERE d.id_producto = $1 AND p.estado_pago = 'CONFIRMADO' AND p.fecha_creacion >= NOW() - make_interval(days => $2)) AS pedidos,
       (SELECT COALESCE(SUM(cantidad), 0)::INT FROM linea_carrito WHERE id_producto = $1) AS "enCarritos"`,
    [idProducto, dias]
  );
  return { dias, unidadesVendidas: filas[0].unidades, pedidosConfirmados: filas[0].pedidos, unidadesEnCarritos: filas[0].enCarritos };
}

export async function movimientosProducto(idProducto: number) {
  return consulta<{ tipo: string; cantidad: number; motivo: string; fecha: string }>(
    `SELECT tipo, cantidad, COALESCE(motivo, '') AS motivo,
            to_char(fecha AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD') AS fecha
       FROM movimiento_inventario WHERE id_producto = $1
      ORDER BY fecha DESC, id_movimiento DESC LIMIT 10`,
    [idProducto]
  );
}

export async function inscripcionesRecientes(idCurso: number, dias: number) {
  const filas = await consulta<{ nuevas: number; total: number }>(
    `SELECT COUNT(*) FILTER (WHERE fecha_inscripcion >= NOW() - make_interval(days => $2))::INT AS nuevas,
            COUNT(*)::INT AS total
       FROM inscripcion WHERE id_curso = $1 AND estado = 'CONFIRMADA'`,
    [idCurso, dias]
  );
  return { dias, inscripcionesNuevas: filas[0].nuevas, inscripcionesVigentes: filas[0].total };
}

export async function marcarRevisada(idRecomendacion: number, idRevisor: number): Promise<boolean> {
  const filas = await consulta(
    `UPDATE recomendacion SET estado = 'REVISADA', fecha_revision = NOW(), id_revisor = $2
      WHERE id_recomendacion = $1 AND estado = 'PENDIENTE'
      RETURNING id_recomendacion`,
    [idRecomendacion, idRevisor]
  );
  return filas.length > 0;
}
