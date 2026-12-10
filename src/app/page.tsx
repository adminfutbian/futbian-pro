// src/app/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  onSnapshot,
  doc,
  getDoc,
  setDoc,
} from "firebase/firestore";
import { AnuncioPublicitario, Auspiciador, Club, Jugador } from "@/types";
import { registrarAccionAuditoria } from "@/lib/auditLogger";
import {
  Calendar,
  MapPin,
  ExternalLink,
  Radio,
  Users,
  BarChart3,
  Trophy,
  Plus,
  Trash2,
  Image as ImageIcon,
} from "lucide-react";

export default function HomePage() {
  const [clubes, setClubes] = useState<Club[]>([]);
  const [goleadores, setGoleadores] = useState<Jugador[]>([]);
  const [fechaHoy, setFechaHoy] = useState<string>("");
  const [rolUsuario, setRolUsuario] = useState<string>("hincha");

  const [logoAsociacion, setLogoAsociacion] = useState<string>("");
  const [auspiciadores, setAuspiciadores] = useState<Auspiciador[]>([]);
  const [anuncios, setAnuncios] = useState<AnuncioPublicitario[]>([]);

  const [tituloAnuncio, setTituloAnuncio] = useState("");
  const [descAnuncio, setDescAnuncio] = useState("");
  const [linkAnuncio, setLinkAnuncio] = useState("");
  const [imgAnuncio, setImgAnuncio] = useState("");

  useEffect(() => {
    const actualizarReloj = () => {
      setFechaHoy(
        new Date().toLocaleDateString("es-CL", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    actualizarReloj();
    const timer = setInterval(actualizarReloj, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (u) {
        const s = await getDoc(doc(db, "users", u.uid));
        if (s.exists()) setRolUsuario(s.data().rol || "hincha");
      }
    });

    const unsubClubes = onSnapshot(collection(db, "equipos"), (snap) => {
      const lista: Club[] = snap.docs.map((d) => ({
        id: d.id,
        nombre: d.data().nombre || d.id,
        colorPrimario: d.data().colorPrimario || "#1d4ed8",
        escudoUrl: d.data().escudoUrl || "",
        instagramUrl:
          d.data().instagramUrl || d.data().redesSociales?.instagram || "",
        canchaLocal: d.data().canchaLocal || "Estadio Municipal",
        puntos: d.data().puntos || 0,
        goles_favor: d.data().goles_favor || 0,
        goles_contra: d.data().goles_contra || 0,
        saldoDeudor: d.data().saldoDeudor || 0,
        bloqueadoDeportivo: d.data().bloqueadoDeportivo || false,
      }));
      lista.sort((a, b) => b.puntos - a.puntos);
      setClubes(lista);
    });

    const unsubJug = onSnapshot(collection(db, "jugadores"), (snap) => {
      const lista: Jugador[] = snap.docs
        .map((d) => ({
          id: d.id,
          nombre: d.data().nombre || "",
          club: d.data().club || "",
          clubId: d.data().clubId || "",
          serie: d.data().serie || "Honor",
          goles: Number(d.data().goles || 0),
          sancionado: d.data().sancionado || false,
        }))
        .filter((j) => j.goles > 0);
      setGoleadores(lista);
    });

    const unsubIdentidad = onSnapshot(
      doc(db, "configuracion", "identidad_asociacion"),
      (snap) => {
        if (snap.exists()) {
          setLogoAsociacion(snap.data().logoAsociacionUrl || "");
          setAuspiciadores(snap.data().auspiciadores || []);
          setAnuncios(snap.data().anuncios || []);
        }
      }
    );

    return () => {
      unsubAuth();
      unsubClubes();
      unsubJug();
      unsubIdentidad();
    };
  }, []);

  const comprimirImagen = (
    file: File,
    callback: (dataUrl: string) => void
  ) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 320 / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        callback(canvas.toDataURL("image/webp", 0.85));
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const publicarAnuncioPublicitario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tituloAnuncio.trim()) return;

    const nuevo: AnuncioPublicitario = {
      id: Date.now().toString(),
      titulo: tituloAnuncio.trim(),
      descripcion: descAnuncio.trim(),
      imagenUrl: imgAnuncio,
      enlaceUrl: linkAnuncio.trim(),
      etiqueta: "Anuncio Oficial",
    };

    const nuevaLista = [nuevo, ...anuncios];
    setAnuncios(nuevaLista);
    await setDoc(
      doc(db, "configuracion", "identidad_asociacion"),
      { anuncios: nuevaLista },
      { merge: true }
    );

    await registrarAccionAuditoria(
      "PUBLICIDAD_INICIO",
      "PUBLICAR_ANUNCIO",
      `Anuncio publicado: ${nuevo.titulo}`
    );

    setTituloAnuncio("");
    setDescAnuncio("");
    setLinkAnuncio("");
    setImgAnuncio("");
  };

  const borrarAnuncio = async (id: string) => {
    const nuevaLista = anuncios.filter((a) => a.id !== id);
    setAnuncios(nuevaLista);
    await setDoc(
      doc(db, "configuracion", "identidad_asociacion"),
      { anuncios: nuevaLista },
      { merge: true }
    );
  };

  const puedeEditarPublicidad =
    rolUsuario === "admingeneral" ||
    rolUsuario === "admin" ||
    rolUsuario === "adminasociacion" ||
    rolUsuario === "multimedia";

  const maxPuntos = Math.max(...clubes.map((c) => c.puntos), 1);
  const maxGolesClub = Math.max(...clubes.map((c) => c.goles_favor), 1);

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-12">
      {/* Encabezado Institucional Azul Marino Oscuro */}
      <section className="bg-gradient-to-b from-[#0f1d3a] to-[#070b14] border-b border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12 flex flex-col lg:flex-row justify-between items-center gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left min-w-0">
            {logoAsociacion ? (
              <img
                src={logoAsociacion}
                alt="Logo Asociación"
                className="w-20 h-20 rounded-xl object-contain bg-white p-1.5 shadow-md shrink-0"
              />
            ) : (
              <div className="w-20 h-20 rounded-xl bg-blue-950 border border-blue-800 flex items-center justify-center font-bold text-2xl text-white shrink-0">
                ASF
              </div>
            )}

            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-300 mb-1.5 capitalize">
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span>{fechaHoy}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Asociación de Fútbol San Fabián
              </h1>
              <p className="text-sm text-slate-300 mt-1 max-w-xl">
                Portal oficial de resultados, tablas de posiciones por serie, fixture y transmisiones en directo.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-3 w-full lg:w-auto shrink-0">
            <Link
              href="/hazte-fan"
              className="flex-1 sm:flex-initial justify-center px-5 py-2.5 rounded-lg bg-white text-slate-950 hover:bg-slate-200 font-semibold text-sm flex items-center gap-2 transition"
            >
              <Users className="w-4 h-4" />
              Hazte Fan
            </Link>
            <Link
              href="/en-vivo"
              className="flex-1 sm:flex-initial justify-center px-5 py-2.5 rounded-lg bg-blue-900/70 hover:bg-blue-800 text-white border border-blue-700 font-semibold text-sm flex items-center gap-2 transition"
            >
              <Radio className="w-4 h-4 text-red-400" />
              Ver En Vivo
            </Link>
          </div>
        </div>
      </section>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 mt-8 space-y-8">
        {/* Directorio de Clubes */}
        <section className="space-y-4">
          <div className="flex flex-wrap justify-between items-end gap-2">
            <div>
              <h2 className="text-lg font-bold text-white">Clubes Federados</h2>
              <p className="text-sm text-slate-400">
                {clubes.length} instituciones participantes en la temporada actual
              </p>
            </div>
            <Link
              href="/tablas"
              className="text-sm font-medium text-blue-400 hover:text-blue-300 hover:underline"
            >
              Ver tabla completa
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {clubes.map((c) => {
              const igHref = c.instagramUrl
                ? c.instagramUrl.startsWith("http")
                  ? c.instagramUrl
                  : `https://instagram.com/${c.instagramUrl.replace(/^@/, "")}`
                : "";
              return (
                <div
                  key={c.id}
                  className="bg-[#0f172a] p-4 rounded-xl border border-slate-800 hover:border-blue-700/70 transition flex flex-col justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {c.escudoUrl ? (
                      <img
                        src={c.escudoUrl}
                        alt={c.nombre}
                        className="w-11 h-11 rounded-lg object-contain bg-slate-950 p-1 border border-slate-700 shrink-0"
                      />
                    ) : (
                      <div
                        style={{ backgroundColor: c.colorPrimario || "#1d4ed8" }}
                        className="w-11 h-11 rounded-lg flex items-center justify-center font-bold text-sm text-white shrink-0"
                      >
                        {c.nombre.slice(0, 2).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-white text-base truncate">
                        {c.nombre}
                      </h3>
                      <p className="text-xs text-slate-400 flex items-center gap-1 truncate mt-0.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                        <span className="truncate">{c.canchaLocal}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs">
                    <span className="font-semibold text-slate-200">
                      {c.puntos} pts · {c.goles_favor} GF
                    </span>

                    {igHref ? (
                      <a
                        href={igHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-blue-400 hover:text-blue-300"
                      >
                        Instagram
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    ) : (
                      <span className="text-slate-600">Sin red social</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Estadísticas Rápidas */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800 space-y-4">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Trophy className="w-4 h-4 text-blue-400" />
              <h2 className="text-sm font-bold text-white">
                Rendimiento por Puntos
              </h2>
            </div>

            <div className="space-y-3">
              {clubes.map((c) => {
                const pct = Math.max(6, Math.round((c.puntos / maxPuntos) * 100));
                return (
                  <div key={c.id} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-slate-200 truncate pr-2">
                        {c.nombre}
                      </span>
                      <span className="text-white font-semibold shrink-0">
                        {c.puntos} pts
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all duration-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-400" />
                <h2 className="text-sm font-bold text-white">
                  Goles a Favor por Club
                </h2>
              </div>
              <span className="text-xs text-slate-400">
                {goleadores.length} goleadores activos
              </span>
            </div>

            <div className="space-y-3">
              {clubes.map((c) => {
                const pct = Math.max(
                  6,
                  Math.round((c.goles_favor / maxGolesClub) * 100)
                );
                return (
                  <div key={c.id} className="space-y-1">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-slate-200 truncate pr-2">
                        {c.nombre}
                      </span>
                      <span className="text-white font-semibold shrink-0">
                        {c.goles_favor} goles
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                      <div
                        className="h-full bg-sky-400 rounded-full transition-all duration-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Anuncios y Auspiciadores */}
        <section className="space-y-4">
          <h2 className="text-lg font-bold text-white">
            Comunicados y Auspiciadores
          </h2>

          {puedeEditarPublicidad && (
            <form
              onSubmit={publicarAnuncioPublicitario}
              className="bg-[#0f172a] p-4 rounded-xl border border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
            >
              <div className="lg:col-span-3">
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Título
                </label>
                <input
                  type="text"
                  placeholder="Ej: Descuento Ferretería"
                  value={tituloAnuncio}
                  onChange={(e) => setTituloAnuncio(e.target.value)}
                  className="w-full bg-slate-950 text-white border border-slate-700 px-3 py-2 rounded-lg text-sm"
                  required
                />
              </div>

              <div className="lg:col-span-4">
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Descripción
                </label>
                <input
                  type="text"
                  placeholder="Detalle del anuncio..."
                  value={descAnuncio}
                  onChange={(e) => setDescAnuncio(e.target.value)}
                  className="w-full bg-slate-950 text-white border border-slate-700 px-3 py-2 rounded-lg text-sm"
                />
              </div>

              <div className="lg:col-span-2">
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Enlace (opcional)
                </label>
                <input
                  type="text"
                  placeholder="https://..."
                  value={linkAnuncio}
                  onChange={(e) => setLinkAnuncio(e.target.value)}
                  className="w-full bg-slate-950 text-white border border-slate-700 px-3 py-2 rounded-lg text-sm"
                />
              </div>

              <div className="lg:col-span-3 flex gap-2">
                <label className="flex-1 cursor-pointer bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700 px-3 py-2 rounded-lg text-sm font-medium flex items-center justify-center gap-1.5">
                  <ImageIcon className="w-4 h-4" />
                  {imgAnuncio ? "Lista" : "Imagen"}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) comprimirImagen(f, setImgAnuncio);
                    }}
                    className="hidden"
                  />
                </label>
                <button
                  type="submit"
                  className="bg-blue-700 hover:bg-blue-600 text-white font-medium px-4 py-2 rounded-lg text-sm flex items-center gap-1"
                >
                  <Plus className="w-4 h-4" />
                  Publicar
                </button>
              </div>
            </form>
          )}

          {anuncios.length === 0 ? (
            <div className="bg-[#0f172a] p-6 rounded-xl border border-slate-800 text-center text-sm text-slate-400">
              No hay comunicados o anuncios publicados actualmente.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {anuncios.map((an) => (
                <div
                  key={an.id}
                  className="bg-[#0f172a] rounded-xl border border-slate-800 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-medium text-blue-300 bg-blue-950 border border-blue-900 px-2 py-0.5 rounded">
                        {an.etiqueta || "Aviso"}
                      </span>
                      {puedeEditarPublicidad && (
                        <button
                          type="button"
                          onClick={() => borrarAnuncio(an.id)}
                          className="text-slate-500 hover:text-red-400"
                          title="Eliminar anuncio"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {an.imagenUrl && (
                      <img
                        src={an.imagenUrl}
                        alt={an.titulo}
                        className="w-full h-36 object-cover rounded-lg border border-slate-800"
                      />
                    )}
                    <h3 className="text-base font-semibold text-white">
                      {an.titulo}
                    </h3>
                    <p className="text-sm text-slate-300">{an.descripcion}</p>
                  </div>

                  {an.enlaceUrl && (
                    <a
                      href={
                        an.enlaceUrl.startsWith("http")
                          ? an.enlaceUrl
                          : `https://${an.enlaceUrl}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sm font-medium text-blue-400 hover:text-blue-300 pt-2"
                    >
                      Más información
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Logos de Auspiciadores */}
          {auspiciadores.length > 0 && (
            <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800">
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-4">
                Auspiciadores Oficiales
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4">
                {auspiciadores.map((aus) => (
                  <div
                    key={aus.id}
                    className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex flex-col items-center justify-center"
                  >
                    <img
                      src={aus.logoUrl}
                      alt={aus.nombre}
                      className="h-10 object-contain"
                    />
                    <span className="text-xs font-medium text-slate-300 mt-1.5 truncate w-full text-center">
                      {aus.nombre}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}