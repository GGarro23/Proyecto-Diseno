export type TipoRecomendacion = "Reabastecimiento" | "Promoción académica";

export type Prioridad = "Alta" | "Media" | "Baja";

export type OrigenRecomendacion = "IA" | "Reglas";

export type Recomendacion = {
  idRecomendacion: number;
  tipo: TipoRecomendacion;
  idProducto: number | null;
  idCurso: number | null;
  motivo: string;
  fechaGeneracion: string;
  estado: "Pendiente" | "Revisada";
  fechaRevision: string | null;
  idRevisor: number | null;
  origen: OrigenRecomendacion;
  prioridad: Prioridad | null;
  cantidadSugerida: number | null;
  consultasAgente: string | null;
};

export type RecomendacionDetalle = Recomendacion & {
  elemento: string;
  revisor: string | null;
};

export type ResultadoGeneracion = {
  creadas: number;
  conIa: number;
  conReglas: number;
  descartadas: number;
  aviso: string | null;
};
