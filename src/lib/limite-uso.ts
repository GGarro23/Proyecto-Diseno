const registros = new Map<string, number[]>();

export function dentroDelLimite(clave: string, maximo: number, ventanaMs: number): boolean {
  const ahora = Date.now();
  if (registros.size > 5000) {
    for (const [k, marcas] of registros) if (marcas.every((m) => ahora - m > ventanaMs)) registros.delete(k);
  }
  const recientes = (registros.get(clave) ?? []).filter((m) => ahora - m < ventanaMs);
  if (recientes.length >= maximo) {
    registros.set(clave, recientes);
    return false;
  }
  recientes.push(ahora);
  registros.set(clave, recientes);
  return true;
}

export function claveCliente(peticion: Request): string {
  const reenviada = peticion.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return reenviada || peticion.headers.get("x-real-ip")?.trim() || "local";
}
