export type Esquema = {
  type: "OBJECT" | "STRING" | "INTEGER" | "NUMBER" | "ARRAY" | "BOOLEAN";
  description?: string;
  enum?: string[];
  properties?: Record<string, Esquema>;
  required?: string[];
  items?: Esquema;
  minimum?: number;
  maximum?: number;
};

export type Herramienta = {
  nombre: string;
  descripcion: string;
  parametros?: Esquema;
  ejecutar: (argumentos: Record<string, unknown>) => Promise<unknown>;
};

export type Funcion = { nombre: string; descripcion: string; parametros: Esquema };

export type MensajeAgente = { rol: "usuario" | "modelo"; texto: string };

export type PasoAgente = { herramienta: string; argumentos: Record<string, unknown>; correcto: boolean };

export type MotivoFallaIa = "sin-clave" | "cuota" | "configuracion" | "tiempo" | "servicio" | "respuesta" | "pasos";

export class ErrorIa extends Error {
  constructor(public motivo: MotivoFallaIa, mensaje: string) {
    super(mensaje);
  }
}

type Parte = {
  text?: string;
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
  thoughtSignature?: string;
  thought?: boolean;
};

type Contenido = { role: "user" | "model"; parts: Parte[] };

type RespuestaGemini = {
  candidates?: { content?: Contenido; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
};

const URL_BASE = "https://generativelanguage.googleapis.com/v1beta";
const MODELO = "gemini-flash-latest";
const TAMANO_MAXIMO_RESULTADO = 12000;

export function iaDisponible(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function modeloIa(): string {
  return process.env.GEMINI_MODELO?.trim() || MODELO;
}

function configuracionPensamiento(modelo: string): Record<string, unknown> | undefined {
  const version = /^gemini-(\d+)(?:\.(\d+))?/.exec(modelo);
  if (!version) return undefined;
  const mayor = Number(version[1]);
  if (mayor >= 3) return { thinkingLevel: "low" };
  if (mayor === 2 && version[2] === "5" && modelo.includes("flash")) return { thinkingBudget: 0 };
  return undefined;
}

function declarar(nombre: string, descripcion: string, parametros?: Esquema) {
  return parametros ? { name: nombre, description: descripcion, parameters: parametros } : { name: nombre, description: descripcion };
}

function recortar(valor: unknown): Record<string, unknown> {
  const texto = JSON.stringify(valor ?? null);
  if (texto.length <= TAMANO_MAXIMO_RESULTADO) return { resultado: valor ?? null };
  return { resultado: texto.slice(0, TAMANO_MAXIMO_RESULTADO), recortado: true };
}

async function llamarModelo(cuerpo: unknown, tiempoLimiteMs: number): Promise<Contenido> {
  const base = (process.env.GEMINI_URL_BASE?.trim() || URL_BASE).replace(/\/$/, "");
  let respuesta: Response;
  try {
    respuesta = await fetch(`${base}/models/${encodeURIComponent(modeloIa())}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY!.trim() },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(tiempoLimiteMs),
      cache: "no-store",
    });
  } catch (error) {
    const nombre = (error as Error)?.name;
    if (nombre === "TimeoutError" || nombre === "AbortError") throw new ErrorIa("tiempo", "El modelo tardó demasiado en responder.");
    throw new ErrorIa("servicio", "No se pudo conectar con el servicio de IA.");
  }
  if (respuesta.status === 429) throw new ErrorIa("cuota", "Se agotó la cuota del servicio de IA.");
  if (respuesta.status === 400 || respuesta.status === 401 || respuesta.status === 403 || respuesta.status === 404) {
    throw new ErrorIa("configuracion", `El servicio de IA rechazó la solicitud (${respuesta.status}). Revisa la clave y el modelo.`);
  }
  if (!respuesta.ok) throw new ErrorIa("servicio", `El servicio de IA respondió con el estado ${respuesta.status}.`);
  let datos: RespuestaGemini;
  try {
    datos = (await respuesta.json()) as RespuestaGemini;
  } catch {
    throw new ErrorIa("respuesta", "La respuesta del modelo no tiene un formato válido.");
  }
  if (datos.promptFeedback?.blockReason) throw new ErrorIa("respuesta", "El modelo bloqueó la solicitud.");
  const contenido = datos.candidates?.[0]?.content;
  if (!contenido || !Array.isArray(contenido.parts)) throw new ErrorIa("respuesta", "El modelo no devolvió contenido.");
  return { role: "model", parts: contenido.parts };
}

export async function ejecutarAgente(opciones: {
  instrucciones: string;
  mensajes: MensajeAgente[];
  herramientas: Herramienta[];
  final: Funcion;
  maxPasos?: number;
  tiempoLimiteMs?: number;
}): Promise<{ argumentos: Record<string, unknown>; pasos: PasoAgente[] }> {
  if (!iaDisponible()) throw new ErrorIa("sin-clave", "No hay una clave de API configurada para la IA.");
  const { instrucciones, herramientas, final } = opciones;
  const maxPasos = opciones.maxPasos ?? 6;
  const limite = Date.now() + (opciones.tiempoLimiteMs ?? 45000);
  const porNombre = new Map(herramientas.map((h) => [h.nombre, h]));
  const contenidos: Contenido[] = opciones.mensajes.map((m) => ({
    role: m.rol === "usuario" ? "user" : "model",
    parts: [{ text: m.texto }],
  }));
  const pasos: PasoAgente[] = [];
  const pensamiento = configuracionPensamiento(modeloIa());
  const cuerpoBase = {
    systemInstruction: { parts: [{ text: instrucciones }] },
    tools: [
      {
        functionDeclarations: [
          ...herramientas.map((h) => declarar(h.nombre, h.descripcion, h.parametros)),
          declarar(final.nombre, final.descripcion, final.parametros),
        ],
      },
    ],
    toolConfig: { functionCallingConfig: { mode: "ANY" } },
    ...(pensamiento ? { generationConfig: { thinkingConfig: pensamiento } } : {}),
  };

  for (let paso = 0; paso < maxPasos; paso++) {
    const restante = limite - Date.now();
    if (restante <= 1000) throw new ErrorIa("tiempo", "El agente superó el tiempo máximo.");
    const contenido = await llamarModelo({ ...cuerpoBase, contents: contenidos }, Math.min(restante, 25000));
    const llamadas = contenido.parts.filter((p) => p.functionCall?.name);
    contenidos.push(contenido);

    if (llamadas.length === 0) {
      contenidos.push({ role: "user", parts: [{ text: `Responde únicamente llamando a la función ${final.nombre}.` }] });
      continue;
    }

    const cierre = llamadas.find((p) => p.functionCall!.name === final.nombre);
    if (cierre) {
      const argumentos = cierre.functionCall!.args;
      if (!argumentos || typeof argumentos !== "object" || Array.isArray(argumentos)) {
        throw new ErrorIa("respuesta", "El modelo entregó una respuesta final sin datos.");
      }
      return { argumentos, pasos };
    }

    const respuestas: Parte[] = [];
    for (const parte of llamadas) {
      const { id, name, args } = parte.functionCall!;
      const argumentos = args && typeof args === "object" && !Array.isArray(args) ? args : {};
      const herramienta = porNombre.get(name);
      let resultado: Record<string, unknown>;
      let correcto = true;
      if (!herramienta) {
        correcto = false;
        resultado = { error: `La herramienta ${name} no existe.` };
      } else {
        try {
          resultado = recortar(await herramienta.ejecutar(argumentos));
        } catch (error) {
          correcto = false;
          resultado = { error: error instanceof Error ? error.message : "La herramienta falló." };
        }
      }
      pasos.push({ herramienta: name, argumentos, correcto });
      respuestas.push({ functionResponse: { ...(id ? { id } : {}), name, response: resultado } });
    }
    contenidos.push({ role: "user", parts: respuestas });
  }
  throw new ErrorIa("pasos", "El agente no terminó dentro del número máximo de pasos.");
}