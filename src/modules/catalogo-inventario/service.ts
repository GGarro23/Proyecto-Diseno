import { transaccion } from "@/lib/db";
import { CODIGOS_BD, esErrorBd } from "@/lib/errores";
import { ErrorApi, leerId } from "@/lib/respuesta";
import { aTexto, espacios } from "@/lib/validacion";
import { requerirPermiso } from "@/modules/autenticacion-usuarios/service";
import * as repositorio from "./repository";
import type { Categoria, MovimientoInventario, Producto } from "./schema";
import {
  LIMITES_CATALOGO,
  validarAjuste,
  validarCantidad,
  validarCategoria,
  validarMotivo,
  validarProducto,
  type DatosCategoria,
  type DatosProducto,
} from "./validaciones";

const PERMISO = "catalogo.administrar";
const TIPOS_MOVIMIENTO = ["Entrada", "Ajuste positivo", "Ajuste negativo"] as const;

export type ResultadoMovimiento = {
  idMovimiento: number;
  idProducto: number;
  nombre: string;
  tipo: repositorio.TipoMovimientoManual;
  cantidad: number;
  existencias: number;
};

export function obtenerProductos(): Promise<Producto[]> {
  return repositorio.listarProductosActivos();
}

export function obtenerCategorias(): Promise<Categoria[]> {
  return repositorio.listarCategorias();
}

export function obtenerProductoPorId(idProducto: number) {
  return repositorio.buscarProductoActivo(idProducto);
}

export function consultarCategorias() {
  return repositorio.listarCategoriasConTotal();
}

function objeto(valor: unknown, mensaje: string): Record<string, unknown> {
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) throw new ErrorApi(400, mensaje);
  return valor as Record<string, unknown>;
}

function leerDatosCategoria(cuerpo: Record<string, unknown>): DatosCategoria {
  return {
    nombre: espacios(aTexto(cuerpo.nombre)),
    descripcion: espacios(aTexto(cuerpo.descripcion)),
    simbolo: aTexto(cuerpo.simbolo),
  };
}

function leerDatosProducto(cuerpo: Record<string, unknown>): DatosProducto {
  const campos = ["codigo", "nombre", "idCategoria", "precio", "descripcion", "imagenUrl"] as const;
  const datos = {} as DatosProducto;
  for (const campo of campos) {
    const dato = cuerpo[campo];
    if (typeof dato === "string") datos[campo] = dato.trim();
    else if ((campo === "idCategoria" || campo === "precio") && typeof dato === "number" && Number.isFinite(dato)) datos[campo] = String(dato);
    else if ((campo === "descripcion" || campo === "imagenUrl") && dato == null) datos[campo] = "";
    else throw new ErrorApi(400, "Revisa los datos del producto.", { [campo]: "Valor inválido." });
  }
  datos.nombre = espacios(datos.nombre);
  return datos;
}

function traducirErrorProducto(error: unknown): never {
  if (esErrorBd(error, CODIGOS_BD.unico)) throw new ErrorApi(409, "Ya existe un producto con ese código.", { codigo: "Código duplicado." });
  if (esErrorBd(error, CODIGOS_BD.referencia)) throw new ErrorApi(400, "La categoría seleccionada no existe.", { idCategoria: "Categoría inexistente." });
  if (esErrorBd(error, CODIGOS_BD.restriccion, CODIGOS_BD.textoLargo, CODIGOS_BD.fueraDeRango)) {
    throw new ErrorApi(400, "Los datos del producto no cumplen las restricciones de la base de datos.");
  }
  throw error;
}

function traducirErrorCategoria(error: unknown): never {
  if (esErrorBd(error, CODIGOS_BD.unico)) {
    throw new ErrorApi(409, "Ya existe una categoría con ese nombre.", { nombre: "Ya existe una categoría con ese nombre." });
  }
  if (esErrorBd(error, CODIGOS_BD.restriccion, CODIGOS_BD.textoLargo)) throw new ErrorApi(400, "Los datos de la categoría no cumplen las reglas permitidas.");
  throw error;
}

async function comprobarCategoria(datos: DatosCategoria, idCategoria?: number) {
  const categorias = await repositorio.listarCategorias();
  if (idCategoria !== undefined && !categorias.some((c) => c.idCategoria === idCategoria)) throw new ErrorApi(404, "La categoría no existe.");
  const errores = validarCategoria(datos, categorias, idCategoria);
  if (Object.keys(errores).length > 0) {
    const duplicado = errores.nombre === "Ya existe una categoría con ese nombre.";
    throw new ErrorApi(duplicado ? 409 : 400, duplicado ? errores.nombre! : "Revisa los datos marcados.", errores);
  }
}

export async function crearCategoria(cuerpo: unknown): Promise<Categoria> {
  await requerirPermiso(PERMISO);
  const datos = leerDatosCategoria(objeto(cuerpo, "Indica los datos de la categoría."));
  await comprobarCategoria(datos);
  try {
    return await repositorio.insertarCategoria(datos.nombre, datos.descripcion, datos.simbolo);
  } catch (error) {
    traducirErrorCategoria(error);
  }
}

export async function editarCategoria(cuerpo: unknown): Promise<Categoria> {
  await requerirPermiso(PERMISO);
  const datosCuerpo = objeto(cuerpo, "Indica los datos de la categoría.");
  const idCategoria = leerId(datosCuerpo.idCategoria, "El identificador de la categoría no es válido.");
  const datos = leerDatosCategoria(datosCuerpo);
  await comprobarCategoria(datos, idCategoria);
  let categoria: Categoria | null;
  try {
    categoria = await repositorio.actualizarCategoria(idCategoria, datos.nombre, datos.descripcion, datos.simbolo);
  } catch (error) {
    traducirErrorCategoria(error);
  }
  if (!categoria) throw new ErrorApi(404, "La categoría no existe.");
  return categoria;
}

async function comprobarProducto(datos: DatosProducto, idProducto?: number) {
  const [productos, categorias] = await Promise.all([repositorio.listarProductosActivos(), repositorio.listarCategorias()]);
  const errores = validarProducto(datos, productos, categorias, idProducto);
  if (Object.keys(errores).length) {
    const duplicado = errores.codigo === "Ya existe un producto con ese código.";
    throw new ErrorApi(duplicado ? 409 : 400, "Revisa los datos marcados.", errores);
  }
}

export async function crearProducto(cuerpo: unknown): Promise<Producto> {
  await requerirPermiso(PERMISO);
  const datos = leerDatosProducto(objeto(cuerpo, "Indica los datos del producto."));
  await comprobarProducto(datos);
  try {
    return await repositorio.insertarProducto(datos);
  } catch (error) {
    traducirErrorProducto(error);
  }
}

export async function editarProducto(cuerpo: unknown): Promise<Producto> {
  await requerirPermiso(PERMISO);
  const datosCuerpo = objeto(cuerpo, "Indica los datos del producto.");
  const idProducto = leerId(datosCuerpo.idProducto, "Identificador de producto inválido.");
  const datos = leerDatosProducto(datosCuerpo);
  if (!(await repositorio.existeProductoActivo(idProducto))) throw new ErrorApi(404, "El producto no existe o está desactivado.");
  await comprobarProducto(datos, idProducto);
  let producto: Producto | null;
  try {
    producto = await repositorio.actualizarProducto(idProducto, datos);
  } catch (error) {
    traducirErrorProducto(error);
  }
  if (!producto) throw new ErrorApi(404, "El producto no existe.");
  return producto;
}

export async function desactivarProducto(cuerpo: unknown): Promise<Producto> {
  await requerirPermiso(PERMISO);
  const idProducto = leerId(objeto(cuerpo, "Indica el producto.").idProducto, "Identificador de producto inválido.");
  const producto = await repositorio.desactivarProducto(idProducto);
  if (!producto) throw new ErrorApi(404, "El producto no existe o ya está desactivado.");
  return producto;
}

export async function consultarInventario(): Promise<{ productos: Producto[]; categorias: Categoria[]; movimientos: MovimientoInventario[] }> {
  await requerirPermiso(PERMISO);
  const [productos, categorias, movimientos] = await Promise.all([
    repositorio.listarProductos(),
    repositorio.listarCategorias(),
    repositorio.listarMovimientos(),
  ]);
  return { productos, categorias: [...categorias].sort((a, b) => a.nombre.localeCompare(b.nombre, "es")), movimientos };
}

export async function registrarMovimiento(cuerpo: unknown): Promise<ResultadoMovimiento> {
  const sesion = await requerirPermiso(PERMISO);
  const datos = objeto(cuerpo, "Indica los datos del movimiento.");
  const idProducto = leerId(datos.idProducto, "Producto inválido.");
  const tipo = TIPOS_MOVIMIENTO.find((t) => t === datos.tipo);
  if (!tipo) throw new ErrorApi(400, "Tipo de movimiento inválido.");
  if (typeof datos.cantidad !== "string") throw new ErrorApi(400, "Cantidad inválida.");
  const errorCantidad = validarCantidad(datos.cantidad);
  if (errorCantidad) throw new ErrorApi(400, errorCantidad);
  const cantidad = Number(datos.cantidad);
  const motivo = espacios(aTexto(datos.motivo));
  if (tipo === "Entrada") {
    const errorMotivo = validarMotivo(motivo, false);
    if (errorMotivo) throw new ErrorApi(400, errorMotivo);
  }

  return transaccion(async (cliente) => {
    const producto = await repositorio.bloquearProducto(cliente, idProducto);
    if (!producto || !producto.activo) throw new ErrorApi(404, "El producto no existe o está desactivado.");
    if (tipo !== "Entrada") {
      const errores = validarAjuste(producto.existencias, tipo, datos.cantidad as string, motivo);
      if (errores.cantidad || errores.motivo) throw new ErrorApi(400, errores.cantidad ?? errores.motivo ?? "Ajuste inválido.");
    }
    const existencias = producto.existencias + (tipo === "Ajuste negativo" ? -cantidad : cantidad);
    if (existencias < 0 || existencias > LIMITES_CATALOGO.existenciasMaximas) {
      throw new ErrorApi(400, `Las existencias resultantes deben estar entre 0 y ${LIMITES_CATALOGO.existenciasMaximas.toLocaleString("es-CR")} unidades.`);
    }
    const idMovimiento = await repositorio.registrarMovimiento(cliente, {
      idProducto,
      tipo,
      cantidad,
      motivo: tipo === "Entrada" ? motivo || "Entrada manual de inventario" : motivo,
      existencias,
      idResponsable: sesion.usuario.idUsuario,
    });
    return { idMovimiento, idProducto, nombre: producto.nombre, tipo, cantidad, existencias };
  });
}
