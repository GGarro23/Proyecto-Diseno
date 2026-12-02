
import { CODIGOS_BD, ErrorDominio, esErrorBd, type CodigoDominio } from "@/lib/errores";
import { ErrorApi } from "@/lib/respuesta";
import { requerirSesion } from "@/modules/autenticacion-usuarios/service";
import * as repositorio from "./repository";
import { CANTIDAD_MAXIMA_LINEA, LIMITES_ENTREGA } from "./validaciones";
import {
  prepararNotificacionCompra,
  enviarYRegistrarNotificacion,
} from "@/modules/notificaciones/service";

function validarIdProducto(idProducto: number) {
  if (!Number.isSafeInteger(idProducto) || idProducto <= 0) {
    throw new ErrorApi(400, "El identificador del producto no es válido.");
  }
}

function validarCantidad(cantidad: number) {
  if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
    throw new ErrorApi(400, "La cantidad debe ser un entero positivo.");
  }
  if (cantidad > CANTIDAD_MAXIMA_LINEA) {
    throw new ErrorApi(409, `Puedes llevar como máximo ${CANTIDAD_MAXIMA_LINEA} unidades de un mismo producto.`);
  }
}

const ERRORES_CARRITO: Record<CodigoDominio, [number, string]> = {
  CANTIDAD_INVALIDA: [400, "La cantidad debe ser un entero positivo."],
  PRODUCTO_NO_DISPONIBLE: [404, "El producto no está disponible."],
  CANTIDAD_MAXIMA: [409, `Puedes llevar como máximo ${CANTIDAD_MAXIMA_LINEA} unidades de un mismo producto.`],
  SIN_EXISTENCIAS: [409, "No hay existencias suficientes."],
  CARRITO_NO_ENCONTRADO: [404, "Tu carrito está vacío."],
  PRODUCTO_NO_EN_CARRITO: [404, "El producto no está en el carrito."],
};

function manejarErrorCarrito(error: unknown): never {
  if (error instanceof ErrorDominio) {
    const [estado, mensaje] = ERRORES_CARRITO[error.codigo];
    throw new ErrorApi(estado, mensaje);
  }
  if (esErrorBd(error, CODIGOS_BD.restriccion)) {
    throw new ErrorApi(409, `Puedes llevar como máximo ${CANTIDAD_MAXIMA_LINEA} unidades de un mismo producto.`);
  }
  throw error;
}

export async function consultarCarrito() {
  const sesion = await requerirSesion();
  const idUsuario = sesion.usuario.idUsuario;

  const carrito = await repositorio.obtenerCarrito(idUsuario);

  if (!carrito) {
    return {
      idCarrito: null,
      productos: [],
      total: 0,
    };
  }

  const productos = await repositorio.obtenerLineasCarrito(
    carrito.idCarrito
  );

  const total = productos.reduce(
    (acumulado, producto) =>
      acumulado + Number(producto.subtotal),
    0
  );

  return {
    idCarrito: carrito.idCarrito,
    productos,
    total: Math.round(total * 100) / 100,
  };
}

export async function agregarAlCarrito(
  idProducto: number,
  cantidad: number
) {
  const sesion = await requerirSesion();

  validarIdProducto(idProducto);
  validarCantidad(cantidad);

  try {
    return await repositorio.agregarProductoCarrito(
      sesion.usuario.idUsuario,
      idProducto,
      cantidad
    );
  } catch (error) {
    manejarErrorCarrito(error);
  }
}

export async function actualizarCantidad(
  idProducto: number,
  cantidad: number
) {
  const sesion = await requerirSesion();

  validarIdProducto(idProducto);
  validarCantidad(cantidad);

  try {
    return await repositorio.actualizarCantidadCarrito(
      sesion.usuario.idUsuario,
      idProducto,
      cantidad
    );
  } catch (error) {
    manejarErrorCarrito(error);
  }
}

export async function eliminarDelCarrito(idProducto: number) {
  const sesion = await requerirSesion();

  validarIdProducto(idProducto);

  try {
    return await repositorio.eliminarProductoCarrito(
      sesion.usuario.idUsuario,
      idProducto
    );
  } catch (error) {
    manejarErrorCarrito(error);
  }
}


export async function crearPedido(
  modalidadEntrega: "ENVIO" | "RETIRO",
  direccionEntrega: string | null
) {
  const sesion = await requerirSesion();
  const idUsuario = sesion.usuario.idUsuario;

  if (
    modalidadEntrega !== "ENVIO" &&
    modalidadEntrega !== "RETIRO"
  ) {
    throw new ErrorApi(
      400,
      "La modalidad de entrega no es válida."
    );
  }

  const direccion =
    typeof direccionEntrega === "string"
      ? direccionEntrega.trim()
      : null;

  if (modalidadEntrega === "ENVIO" && !direccion) {
    throw new ErrorApi(
      400,
      "Debes indicar una dirección para el envío."
    );
  }

  if (
    modalidadEntrega === "ENVIO" &&
    direccion &&
    (direccion.length < 10 || direccion.length > LIMITES_ENTREGA.direccionCompleta)
  ) {
    throw new ErrorApi(
      400,
      `La dirección debe tener entre 10 y ${LIMITES_ENTREGA.direccionCompleta} caracteres.`
    );
  }

  if (modalidadEntrega === "RETIRO" && direccion) {
    throw new ErrorApi(
      400,
      "El retiro presencial no requiere dirección."
    );
  }

  const carrito = await repositorio.obtenerCarrito(idUsuario);

  if (!carrito) {
    throw new ErrorApi(400, "Tu carrito está vacío.");
  }

  const productos = await repositorio.obtenerLineasCarrito(
    carrito.idCarrito
  );

  if (productos.length === 0) {
    throw new ErrorApi(400, "Tu carrito está vacío.");
  }

  const idPedido = await repositorio.crearPedidoDesdeCarrito(
    idUsuario,
    modalidadEntrega,
    modalidadEntrega === "ENVIO" ? direccion : null
  );

  return {
    idPedido,
    modalidadEntrega,
    estadoPago: "PENDIENTE",
    mensaje: "Pedido registrado correctamente. Pendiente de pago.",
  };
}


export async function simularPago(
  idPedido: number,
  codigoEscenario: "PAGO_OK" | "PAGO_RECHAZADO"
) {
  const sesion = await requerirSesion();
  const idUsuario = sesion.usuario.idUsuario;

  if (!Number.isSafeInteger(idPedido) || idPedido <= 0) {
    throw new ErrorApi(
      400,
      "El identificador del pedido no es válido."
    );
  }

  if (
    codigoEscenario !== "PAGO_OK" &&
    codigoEscenario !== "PAGO_RECHAZADO"
  ) {
    throw new ErrorApi(
      400,
      "El escenario de pago no es válido."
    );
  }

  const estadoPago = await repositorio.estadoPagoPedido(idUsuario, idPedido);
  if (estadoPago === null) throw new ErrorApi(404, "El pedido no existe.");
  if (estadoPago === "CONFIRMADO") throw new ErrorApi(409, "Este pedido ya fue pagado.");

  let resultado: Awaited<ReturnType<typeof repositorio.simularPagoPedido>>;
  try {
    resultado = await repositorio.simularPagoPedido(idUsuario, idPedido, codigoEscenario);
  } catch (error) {
    if (esErrorBd(error, CODIGOS_BD.reglaDeNegocio)) throw new ErrorApi(409, "No se pudo procesar el pago de este pedido. Actualiza la página e intenta de nuevo.");
    throw error;
  }

if (resultado.resultadoConfirmacion === "CONFIRMADO") {
  try {
    const notificacion = await prepararNotificacionCompra(idPedido);

    await enviarYRegistrarNotificacion(notificacion);
  } catch (error) {
    console.error(
      "No se pudo procesar la notificación de compra:",
      error
    );
  }
}
  return {
    idPedido,
    resultadoSimulacion: resultado.resultadoSimulacion,
    resultadoConfirmacion: resultado.resultadoConfirmacion,
    mensaje:
      resultado.resultadoConfirmacion === "CONFIRMADO"
        ? "Pago simulado aprobado. Pedido confirmado."
        : resultado.resultadoConfirmacion === "RECHAZADO_STOCK"
          ? "Pago simulado aprobado, pero no hay existencias suficientes."
          : "Pago simulado rechazado.",
  };
}
