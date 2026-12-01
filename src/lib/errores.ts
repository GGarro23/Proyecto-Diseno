export const CODIGOS_BD = {
  unico: "23505",
  referencia: "23503",
  restriccion: "23514",
  nulo: "23502",
  textoLargo: "22001",
  fueraDeRango: "22003",
  reglaDeNegocio: "P0001",
} as const;

export type CodigoBd = (typeof CODIGOS_BD)[keyof typeof CODIGOS_BD];

export function codigoBd(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string") return error.code;
  return undefined;
}

export function esErrorBd(error: unknown, ...codigos: CodigoBd[]): boolean {
  const codigo = codigoBd(error);
  return codigo !== undefined && (codigos as string[]).includes(codigo);
}

export type CodigoDominio =
  | "CANTIDAD_INVALIDA"
  | "PRODUCTO_NO_DISPONIBLE"
  | "CANTIDAD_MAXIMA"
  | "SIN_EXISTENCIAS"
  | "CARRITO_NO_ENCONTRADO"
  | "PRODUCTO_NO_EN_CARRITO";

export class ErrorDominio extends Error {
  constructor(public codigo: CodigoDominio) {
    super(codigo);
    this.name = "ErrorDominio";
  }
}
