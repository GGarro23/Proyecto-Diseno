export const MENSAJES_MAXIMOS = 12;
export const LARGO_MAXIMO_USUARIO = 500;
export const LARGO_MAXIMO_ASISTENTE = 1500;

export type MensajeChat = { rol: "usuario" | "asistente"; texto: string };

export type TarjetaProducto = {
  idProducto: number;
  nombre: string;
  categoria: string;
  precio: number;
  existencias: number;
  imagenUrl: string;
};

export type TarjetaCurso = {
  idCurso: number;
  nombre: string;
  profesor: string | null;
  cuposDisponibles: number;
  horarios: string[];
  imagenUrl: string;
};

export type RespuestaAsistente = {
  texto: string;
  productos: TarjetaProducto[];
  cursos: TarjetaCurso[];
  origen: "IA" | "Reglas";
};
