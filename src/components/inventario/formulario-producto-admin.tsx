"use client";

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from "react";
import { Boton } from "@/components/ui/boton";
import { AreaTexto, Campo, Selector } from "@/components/ui/campo";
import type { Categoria, Producto } from "@/modules/catalogo-inventario/schema";
import {
  LIMITES_CATALOGO,
  validarProducto,
  type DatosProducto,
  type ErroresProducto,
} from "@/modules/catalogo-inventario/validaciones";

type ResultadoBiblioteca =
  | { ok: true; imagenes: string[] }
  | { ok: false; error: string };

async function pedirBiblioteca(): Promise<ResultadoBiblioteca> {
  try {
    const respuesta = await fetch("/api/imagenes-productos", { cache: "no-store" });
    const resultado = await respuesta.json();
    if (!respuesta.ok || !resultado.ok) throw new Error(resultado.error ?? "No se pudieron cargar las imágenes.");
    return { ok: true, imagenes: resultado.dato };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "No se pudo cargar la biblioteca." };
  }
}

export function FormularioProductoAdmin({
  producto,
  productos,
  categorias,
  alTerminar,
  alCancelar,
}: {
  producto: Producto | null;
  productos: Producto[];
  categorias: Categoria[];
  alTerminar: (texto: string) => void;
  alCancelar: () => void;
}) {
  const [datos, setDatos] = useState<DatosProducto>({
    codigo: producto?.codigo ?? "",
    nombre: producto?.nombre ?? "",
    idCategoria: producto ? String(producto.idCategoria) : "",
    precio: producto ? String(producto.precio) : "",
    descripcion: producto?.descripcion ?? "",
    imagenUrl: producto?.imagenUrl ?? "",
  });
  const [errores, setErrores] = useState<ErroresProducto>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [biblioteca, setBiblioteca] = useState<string[]>([]);
  const [mostrarBiblioteca, setMostrarBiblioteca] = useState(false);
  const [errorImagen, setErrorImagen] = useState<string | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const archivoRef = useRef<HTMLInputElement>(null);

  const aplicarBiblioteca = (resultado: ResultadoBiblioteca) => {
    if (resultado.ok) {
      setBiblioteca(resultado.imagenes);
      setErrorImagen(null);
    } else {
      setErrorImagen(resultado.error);
    }
  };

  const cargarBiblioteca = async () => {
    aplicarBiblioteca(await pedirBiblioteca());
  };

  useEffect(() => {
    let vigente = true;
    pedirBiblioteca().then((resultado) => {
      if (!vigente) return;
      if (resultado.ok) {
        setBiblioteca(resultado.imagenes);
        setErrorImagen(null);
      } else {
        setErrorImagen(resultado.error);
      }
    });
    return () => {
      vigente = false;
    };
  }, []);

  const subirImagen = async (archivo?: File) => {
    if (!archivo) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(archivo.type) || archivo.size > 5 * 1024 * 1024) {
      setErrorImagen("Selecciona una imagen JPG, PNG o WebP de hasta 5 MB.");
      return;
    }
    setSubiendo(true);
    setErrorImagen(null);
    try {
      const cuerpo = new FormData();
      cuerpo.append("imagen", archivo);
      const respuesta = await fetch("/api/imagenes-productos", { method: "POST", body: cuerpo });
      const resultado = await respuesta.json();
      if (!respuesta.ok || !resultado.ok) throw new Error(resultado.error ?? "No se pudo subir la imagen.");
      setDatos((actual) => ({ ...actual, imagenUrl: resultado.dato.imagenUrl }));
      await cargarBiblioteca();
    } catch (error) {
      setErrorImagen(error instanceof Error ? error.message : "No se pudo subir la imagen.");
    } finally {
      setSubiendo(false);
      if (archivoRef.current) archivoRef.current.value = "";
    }
  };

  const archivoElegido = (evento: ChangeEvent<HTMLInputElement>) => {
    void subirImagen(evento.target.files?.[0]);
  };

  const imagenSoltada = (evento: DragEvent<HTMLDivElement>) => {
    evento.preventDefault();
    setArrastrando(false);
    void subirImagen(evento.dataTransfer.files?.[0]);
  };

  const cambiar = (campo: keyof DatosProducto) => (e: { target: { value: string } }) => {
    setDatos((d) => ({ ...d, [campo]: e.target.value }));
    setErrores((actuales) => ({ ...actuales, [campo]: undefined }));
  };

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (procesando || subiendo) return;
    setErrorGeneral(null);
    const encontrados = validarProducto(datos, productos, categorias, producto?.idProducto);
    if (Object.keys(encontrados).length > 0) {
      setErrores(encontrados);
      return setErrorGeneral("Revisa los datos marcados.");
    }
    setProcesando(true);
    setErrores({});
    try {
      const respuesta = await fetch("/api/productos", {
        method: producto ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...datos, ...(producto ? { idProducto: producto.idProducto } : {}) }),
      });
      const resultado = await respuesta.json();
      if (!respuesta.ok || !resultado.ok) {
        setErrores(resultado.errores ?? {});
        setErrorGeneral(resultado.error ?? "No se pudo guardar el producto.");
        return;
      }
      alTerminar(producto
        ? `Producto actualizado: ${resultado.dato.nombre}`
        : `Producto registrado: ${resultado.dato.nombre}`);
    } catch {
      setErrorGeneral("No fue posible conectar con el servidor.");
    } finally {
      setProcesando(false);
    }
  };

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Campo etiqueta="Código" ayuda="Letras, números y guiones, por ejemplo GUIT-CLAS-01." value={datos.codigo} onChange={cambiar("codigo")} error={errores.codigo} maxLength={LIMITES_CATALOGO.codigo} placeholder="GUIT-CLAS-01" />
        <Selector etiqueta="Categoría" value={datos.idCategoria} onChange={cambiar("idCategoria")} error={errores.idCategoria}>
          <option value="">Selecciona una categoría</option>
          {categorias.map((c) => (
            <option key={c.idCategoria} value={c.idCategoria}>{c.nombre}</option>
          ))}
        </Selector>
      </div>
      <Campo etiqueta="Nombre" value={datos.nombre} onChange={cambiar("nombre")} error={errores.nombre} maxLength={LIMITES_CATALOGO.nombreProducto} />
      <Campo etiqueta="Precio (₡)" ayuda="En colones, hasta 2 decimales." type="number" min={1} max={LIMITES_CATALOGO.precioMaximo} step="0.01" inputMode="decimal" value={datos.precio} onChange={cambiar("precio")} error={errores.precio} />
      <AreaTexto etiqueta="Descripción" value={datos.descripcion} onChange={cambiar("descripcion")} error={errores.descripcion} maxLength={LIMITES_CATALOGO.descripcionProducto} />
      <section className="flex flex-col gap-3 text-sm">
        <span>Imagen del producto (opcional)</span>
        <div
          onDragOver={(evento) => { evento.preventDefault(); setArrastrando(true); }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={imagenSoltada}
          className={`border-2 border-dashed p-6 text-center ${arrastrando ? "border-cafe bg-crema" : "border-borde bg-white"}`}
        >
          <p className="mb-3 text-gris">
            {subiendo ? "Subiendo imagen..." : "Arrastrá una imagen aquí o elegí un archivo"}
          </p>
          <input
            ref={archivoRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            aria-label="Seleccionar imagen del producto"
            onChange={archivoElegido}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <Boton type="button" variante="secundario" disabled={subiendo} onClick={() => archivoRef.current?.click()} className="rounded-md">
              Elegir archivo
            </Boton>
            <Boton type="button" variante="secundario" onClick={() => setMostrarBiblioteca((valor) => !valor)} className="rounded-md">
              {mostrarBiblioteca ? "Ocultar imágenes" : "Ver imágenes existentes"}
            </Boton>
          </div>
          <p className="mt-3 text-xs text-gris">JPG, PNG o WebP, máximo 5 MB.</p>
        </div>
        {mostrarBiblioteca && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {biblioteca.length === 0 && <p className="col-span-full text-gris">No hay imágenes disponibles.</p>}
            {biblioteca.map((ruta) => (
              <button
                type="button"
                key={ruta}
                aria-label={`Seleccionar ${ruta.split("/").pop()}`}
                aria-pressed={datos.imagenUrl === ruta}
                onClick={() => setDatos((actual) => ({ ...actual, imagenUrl: ruta }))}
                className={`flex flex-col gap-2 border p-2 text-left ${datos.imagenUrl === ruta ? "border-cafe bg-crema" : "border-borde"}`}
              >
                <img src={ruta} alt="" className="h-24 w-full object-contain" />
                <span className="break-all text-xs">{decodeURIComponent(ruta.split("/").pop() ?? "")}</span>
              </button>
            ))}
          </div>
        )}
        {datos.imagenUrl && (
          <div className="flex items-center gap-4 border border-borde p-3">
            <img src={datos.imagenUrl} alt="Vista previa del producto" className="size-24 object-contain" />
            <div className="min-w-0 flex-1">
              <p className="font-medium">Imagen seleccionada</p>
              <p className="break-all text-xs text-gris">{datos.imagenUrl}</p>
              <button type="button" className="mt-2 text-xs underline" onClick={() => setDatos((actual) => ({ ...actual, imagenUrl: "" }))}>Quitar imagen</button>
            </div>
          </div>
        )}
        <Campo etiqueta="O ingresá una ruta o URL de imagen" placeholder="/imagenes/productos/nombre.jpg" value={datos.imagenUrl} onChange={cambiar("imagenUrl")} error={errores.imagenUrl} maxLength={500} />
        {errorImagen && <p role="alert" className="text-sm text-error">{errorImagen}</p>}
      </section>

      {producto ? (
        <p className="text-xs text-gris">Las existencias no se editan aquí; se cambian con entradas y ajustes.</p>
      ) : (
        <p className="text-xs text-gris">El producto se registra activo y con 0 existencias. Las unidades se agregan con una entrada.</p>
      )}

      {errorGeneral && <p className="text-sm text-error">{errorGeneral}</p>}

      <div className="flex justify-end gap-3">
        <Boton type="button" variante="secundario" onClick={alCancelar} className="rounded-md">Cancelar</Boton>
        <Boton type="submit" disabled={procesando || subiendo} className="rounded-md">{procesando ? "Guardando..." : producto ? "Guardar cambios" : "Registrar producto"}</Boton>
      </div>
    </form>
  );
}