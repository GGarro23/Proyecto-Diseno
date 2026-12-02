import { disponibilidad } from "@/modules/catalogo-inventario/reglas";

const ESTILOS = {
  disponible: { punto: "bg-exito", texto: "text-exito" },
  pocas: { punto: "bg-naranja", texto: "text-naranja-oscuro" },
  agotado: { punto: "bg-error", texto: "text-error" },
};

export function EstadoDisponibilidad({ existencias, className = "" }: { existencias: number; className?: string }) {
  const { estado, texto } = disponibilidad(existencias);
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-medium ${ESTILOS[estado].texto} ${className}`}>
      <span aria-hidden className={`size-2 rounded-full ${ESTILOS[estado].punto}`} />
      {texto}
    </span>
  );
}
