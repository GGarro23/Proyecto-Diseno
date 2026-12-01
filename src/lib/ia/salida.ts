export function limpiarTextoIa(valor: unknown, minimo: number, maximo: number): string | null {
  if (typeof valor !== "string") return null;
  const limpio = valor
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/<[^>]*>/g, "")
    .replace(/[<>]/g, "")
    .replace(/\*\*|__|`+|^#+\s*/gm, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (limpio.length < minimo || limpio.length > maximo) return null;
  return limpio;
}

export function enteroIa(valor: unknown, minimo: number, maximo: number): number | null {
  const numero = typeof valor === "string" && /^\s*\d+\s*$/.test(valor) ? Number(valor) : valor;
  if (typeof numero !== "number" || !Number.isInteger(numero) || numero < minimo || numero > maximo) return null;
  return numero;
}

export function idsIa(valor: unknown, permitidos: Set<number>, maximo: number): { ids: number[]; descartados: number } {
  if (!Array.isArray(valor)) return { ids: [], descartados: 0 };
  const ids: number[] = [];
  let descartados = 0;
  for (const elemento of valor) {
    const id = enteroIa(elemento, 1, Number.MAX_SAFE_INTEGER);
    if (id === null || !permitidos.has(id) || ids.includes(id) || ids.length >= maximo) {
      descartados++;
      continue;
    }
    ids.push(id);
  }
  return { ids, descartados };
}

export function normalizarBusqueda(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const VACIAS = new Set(
  "a al algo alguna alguno algun ante busco buscando con cual cuales de del el ella en entre es esta este esto hay la las lo los me mi mis necesito para por que quiero se sin sobre su sus tengo tienen un una uno unos unas y ya yo hola gracias favor puedes podrias recomiendas recomienda recomendar ayuda ayudar mas muy bueno buena".split(" ")
);

export function palabrasClave(texto: string): string[] {
  return [...new Set(normalizarBusqueda(texto).split(/[^a-z0-9ñ]+/).filter((p) => p.length >= 3 && !VACIAS.has(p)))].slice(0, 8);
}

function variantes(palabra: string): string[] {
  const lista = [palabra];
  if (palabra.length > 5 && palabra.endsWith("es")) lista.push(palabra.slice(0, -2));
  if (palabra.length > 4 && palabra.endsWith("s")) lista.push(palabra.slice(0, -1));
  return lista;
}

export function coincide(palabras: string[], ...campos: string[]): number {
  const texto = normalizarBusqueda(campos.join(" "));
  return palabras.filter((p) => variantes(p).some((v) => texto.includes(v))).length;
}
