import type { PoolClient } from "pg";
import { consulta } from "@/lib/db";
import type { DatosProducto } from "./validaciones";
import type { Categoria, MovimientoInventario, Producto } from "./schema";

export type CategoriaConTotal = Categoria & { totalProductos: number };

export type TipoMovimientoManual = "Entrada" | "Ajuste positivo" | "Ajuste negativo";

const COLUMNAS_PRODUCTO = `
  p.id_producto AS "idProducto",
  p.id_categoria AS "idCategoria",
  p.codigo,
  p.nombre,
  COALESCE(p.descripcion, '') AS descripcion,
  p.precio,
  p.activo,
  p.existencias,
  COALESCE(p.imagen_url, '') AS "imagenUrl"`;

const COLUMNAS_CATEGORIA = `
  c.id_categoria AS "idCategoria",
  c.nombre,
  COALESCE(c.descripcion, '') AS descripcion,
  c.simbolo`;

const TIPOS_BD: Record<TipoMovimientoManual, string> = {
  Entrada: "ENTRADA_MANUAL",
  "Ajuste positivo": "AJUSTE_POSITIVO",
  "Ajuste negativo": "AJUSTE_NEGATIVO",
};

export function listarProductosActivos(): Promise<Producto[]> {
  return consulta<Producto>(`SELECT ${COLUMNAS_PRODUCTO} FROM producto p WHERE p.activo ORDER BY p.nombre`);
}

export function listarProductos(): Promise<Producto[]> {
  return consulta<Producto>(`SELECT ${COLUMNAS_PRODUCTO} FROM producto p ORDER BY p.nombre`);
}

export async function buscarProductoActivo(idProducto: number): Promise<{ producto: Producto; categoria: Categoria } | null> {
  const filas = await consulta<Producto & { categoria: Categoria }>(
    `SELECT ${COLUMNAS_PRODUCTO},
            json_build_object('idCategoria', c.id_categoria, 'nombre', c.nombre,
                              'descripcion', COALESCE(c.descripcion, ''), 'simbolo', c.simbolo) AS categoria
       FROM producto p JOIN categoria c ON c.id_categoria = p.id_categoria
      WHERE p.id_producto = $1 AND p.activo`,
    [idProducto]
  );
  if (!filas[0]) return null;
  const { categoria, ...producto } = filas[0];
  return { producto, categoria: { ...categoria, idCategoria: Number(categoria.idCategoria) } };
}

export async function existeProductoActivo(idProducto: number): Promise<boolean> {
  return (await consulta("SELECT 1 FROM producto WHERE id_producto = $1 AND activo", [idProducto])).length > 0;
}

export async function insertarProducto(datos: DatosProducto): Promise<Producto> {
  const filas = await consulta<Producto>(
    `INSERT INTO producto AS p (id_categoria, codigo, nombre, descripcion, precio, imagen_url)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${COLUMNAS_PRODUCTO}`,
    [Number(datos.idCategoria), datos.codigo, datos.nombre, datos.descripcion || null, Number(datos.precio), datos.imagenUrl || null]
  );
  return filas[0];
}

export async function actualizarProducto(idProducto: number, datos: DatosProducto): Promise<Producto | null> {
  const filas = await consulta<Producto>(
    `UPDATE producto AS p
        SET id_categoria = $2, codigo = $3, nombre = $4, descripcion = $5, precio = $6, imagen_url = $7
      WHERE p.id_producto = $1 AND p.activo
      RETURNING ${COLUMNAS_PRODUCTO}`,
    [idProducto, Number(datos.idCategoria), datos.codigo, datos.nombre, datos.descripcion || null, Number(datos.precio), datos.imagenUrl || null]
  );
  return filas[0] ?? null;
}

export async function desactivarProducto(idProducto: number): Promise<Producto | null> {
  const filas = await consulta<Producto>(
    `UPDATE producto AS p SET activo = FALSE WHERE p.id_producto = $1 AND p.activo RETURNING ${COLUMNAS_PRODUCTO}`,
    [idProducto]
  );
  return filas[0] ?? null;
}

export function listarCategorias(): Promise<Categoria[]> {
  return consulta<Categoria>(`SELECT ${COLUMNAS_CATEGORIA} FROM categoria c ORDER BY c.id_categoria`);
}

export function listarCategoriasConTotal(): Promise<CategoriaConTotal[]> {
  return consulta<CategoriaConTotal>(
    `SELECT ${COLUMNAS_CATEGORIA}, COUNT(p.id_producto)::integer AS "totalProductos"
       FROM categoria c LEFT JOIN producto p ON p.id_categoria = c.id_categoria
      GROUP BY c.id_categoria
      ORDER BY c.nombre`
  );
}

export async function insertarCategoria(nombre: string, descripcion: string, simbolo: string): Promise<Categoria> {
  const filas = await consulta<Categoria>(
    `INSERT INTO categoria AS c (nombre, descripcion, simbolo) VALUES ($1, $2, $3) RETURNING ${COLUMNAS_CATEGORIA}`,
    [nombre, descripcion, simbolo]
  );
  return filas[0];
}

export async function actualizarCategoria(idCategoria: number, nombre: string, descripcion: string, simbolo: string): Promise<Categoria | null> {
  const filas = await consulta<Categoria>(
    `UPDATE categoria AS c SET nombre = $2, descripcion = $3, simbolo = $4
      WHERE c.id_categoria = $1 RETURNING ${COLUMNAS_CATEGORIA}`,
    [idCategoria, nombre, descripcion, simbolo]
  );
  return filas[0] ?? null;
}

export function listarMovimientos(): Promise<MovimientoInventario[]> {
  return consulta<MovimientoInventario>(
    `SELECT m.id_movimiento AS "idMovimiento",
            m.id_producto AS "idProducto",
            CASE m.tipo
              WHEN 'ENTRADA_MANUAL' THEN 'Entrada'
              WHEN 'ENTRADA_ETL' THEN 'Entrada'
              WHEN 'AJUSTE_POSITIVO' THEN 'Ajuste positivo'
              WHEN 'AJUSTE_NEGATIVO' THEN 'Ajuste negativo'
              WHEN 'VENTA' THEN 'Descuento'
            END AS tipo,
            m.cantidad,
            COALESCE(m.motivo, '') AS motivo,
            m.fecha,
            m.id_responsable AS "idResponsable",
            u.nombre AS responsable,
            m.id_pedido AS "idPedido",
            m.id_ejecucion AS "idEjecucion"
       FROM movimiento_inventario m
       LEFT JOIN usuario u ON u.id_usuario = m.id_responsable
      ORDER BY m.fecha, m.id_movimiento`
  );
}

export async function bloquearProducto(cliente: PoolClient, idProducto: number) {
  const resultado = await cliente.query<{ existencias: number; activo: boolean; nombre: string }>(
    "SELECT existencias, activo, nombre FROM producto WHERE id_producto = $1 FOR UPDATE",
    [idProducto]
  );
  return resultado.rows[0] ?? null;
}

export async function registrarMovimiento(
  cliente: PoolClient,
  movimiento: { idProducto: number; tipo: TipoMovimientoManual; cantidad: number; motivo: string; existencias: number; idResponsable: number }
): Promise<number> {
  await cliente.query("UPDATE producto SET existencias = $1 WHERE id_producto = $2", [movimiento.existencias, movimiento.idProducto]);
  const resultado = await cliente.query<{ idMovimiento: number }>(
    `INSERT INTO movimiento_inventario (id_producto, tipo, cantidad, motivo, id_responsable)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id_movimiento AS "idMovimiento"`,
    [movimiento.idProducto, TIPOS_BD[movimiento.tipo], movimiento.cantidad, movimiento.motivo, movimiento.idResponsable]
  );
  return Number(resultado.rows[0].idMovimiento);
}
