"use client";

import { useState } from "react";
import { avisarAsistenciasActualizadas, useAsistencias } from "@/components/academia/asistencias";
import { Avatar } from "@/components/ui/avatar";
import { Boton } from "@/components/ui/boton";
import { Insignia } from "@/components/ui/textos";
import type { Asistencia, DiaSemana, Inscripcion } from "@/modules/academia/schema";
import { validarFechaAsistencia } from "@/modules/academia/validaciones";

type Estado = Asistencia["estadoAsistencia"];
type Props = {
  idCurso: number;
  dias: DiaSemana[];
  inscripciones: Inscripcion[];
  nombreDe: (idUsuario: number) => string;
};

export function RegistroAsistenciasProfesor({ idCurso, dias, inscripciones, nombreDe }: Props) {
  const asistencias = useAsistencias();
  const [fecha, setFecha] = useState(() => new Date().toLocaleDateString("en-CA"));
  const [marcas, setMarcas] = useState<Record<number, Estado>>({});
  const [mensaje, setMensaje] = useState<{ texto: string; error: boolean } | null>(null);
  const [procesando, setProcesando] = useState(false);

  const registradas = asistencias.filter(
    (a) => a.fecha === fecha && inscripciones.some((i) => i.idInscripcion === a.idInscripcion)
  );
  const registrada = (idInscripcion: number) => registradas.some((a) => a.idInscripcion === idInscripcion);
  const pendientes = inscripciones.filter((i) => !registrada(i.idInscripcion));
  const etiqueta =
    registradas.length === 0 ? "Sin registro previo" : pendientes.length === 0 ? "Registrada" : "Registro parcial";

  const estadoDe = (idInscripcion: number): Estado =>
    registradas.find((a) => a.idInscripcion === idInscripcion)?.estadoAsistencia ?? marcas[idInscripcion] ?? "Presente";

  const alternar = (idInscripcion: number) =>
    setMarcas({ ...marcas, [idInscripcion]: estadoDe(idInscripcion) === "Presente" ? "Ausente" : "Presente" });

  const guardar = async () => {
    if (procesando || pendientes.length === 0) return;
    const errorFecha = validarFechaAsistencia(fecha, dias, new Date().toLocaleDateString("en-CA"));
    if (errorFecha) return setMensaje({ texto: errorFecha, error: true });
    setProcesando(true);
    setMensaje(null);
    try {
      const respuesta = await fetch("/api/asistencias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idCurso,
          fecha,
          registros: pendientes.map((i) => ({
            idInscripcion: i.idInscripcion,
            estadoAsistencia: estadoDe(i.idInscripcion),
          })),
        }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok || !resultado.ok) {
        setMensaje({ texto: resultado.error ?? "No se pudo registrar la asistencia.", error: true });
        return;
      }
      setMensaje({ texto: "Asistencia guardada en PostgreSQL.", error: false });
      setMarcas({});
      avisarAsistenciasActualizadas();
    } catch {
      setMensaje({ texto: "No se pudo conectar con el servidor.", error: true });
    } finally {
      setProcesando(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-4">
        <label className="flex flex-col gap-2 text-sm">
          Fecha de la sesión
          <input
            type="date"
            max={new Date().toLocaleDateString("en-CA")}
            value={fecha}
            onChange={(e) => { setFecha(e.target.value); setMarcas({}); setMensaje(null); }}
            className="border border-borde bg-white px-4 py-2 text-sm focus:border-cafe"
          />
        </label>
        <Insignia>{etiqueta}</Insignia>
      </div>

      {inscripciones.length === 0 ? (
        <p className="text-gris">El curso no tiene estudiantes inscritos.</p>
      ) : (
        <ul>
          {inscripciones.map((i) => {
            const estado = estadoDe(i.idInscripcion);
            return (
              <li key={i.idInscripcion} className="flex items-center gap-4 border-b border-borde py-4">
                <Avatar nombre={nombreDe(i.idUsuario)} />
                <span className="flex-1 font-medium">{nombreDe(i.idUsuario)}</span>
                <button
                  onClick={() => alternar(i.idInscripcion)}
                  disabled={registrada(i.idInscripcion)}
                  className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs ${
                    estado === "Presente" ? "bg-exito-claro text-exito" : "bg-error-claro text-error"
                  } disabled:cursor-default`}
                >
                  <span className={`size-2 rounded-full ${estado === "Presente" ? "bg-exito" : "bg-error"}`} />
                  {estado}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {mensaje && <p className={`text-sm ${mensaje.error ? "text-error" : "text-gris"}`}>{mensaje.texto}</p>}
      {pendientes.length > 0 && (
        <Boton onClick={guardar} disabled={procesando} className="self-start rounded-md">{procesando ? "Guardando..." : "Guardar asistencia"}</Boton>
      )}
    </div>
  );
}