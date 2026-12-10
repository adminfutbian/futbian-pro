// src/app/tablas/page.tsx
"use client";

import React, { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { collection, onSnapshot } from "firebase/firestore";
import { ActaPartido, Club, SERIES_OFICIALES, SerieOficial } from "@/types";
import { Search, ExternalLink } from "lucide-react";

export default function TablasPage() {
  const [clubes, setClubes] = useState<Club[]>([]);
  const [actas, setActas] = useState<ActaPartido[]>([]);
  const [serieActiva, setSerieActiva] = useState<SerieOficial | "GENERAL">("Honor");
  const [busquedaClub, setBusquedaClub] = useState("");
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    const unsubClubes = onSnapshot(collection(db, "equipos"), (snap) => {
      const data: Club[] = snap.docs.map((d) => ({
        id: d.id,
        nombre: d.data().nombre || d.id,
        escudoUrl: d.data().escudoUrl || "",
        colorPrimario: d.data().colorPrimario || "#1d4ed8",
        series: d.data().series || ["Honor"],
        instagramUrl:
          d.data().instagramUrl || d.data().redesSociales?.instagram || "",
        puntos: d.data().puntos || 0,
        goles_favor: d.data().goles_favor || 0,
        goles_contra: d.data().goles_contra || 0,
        estadisticasPorSerie: d.data().estadisticasPorSerie || {},
        saldoDeudor: d.data().saldoDeudor || 0,
        bloqueadoDeportivo: d.data().bloqueadoDeportivo || false,
      }));
      setClubes(data);
      setCargando(false);
    });

    const unsubActas = onSnapshot(collection(db, "actas"), (snap) => {
      const lista: ActaPartido[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActaPartido, "id">),
      }));
      setActas(lista);
    });

    return () => {
      unsubClubes();
      unsubActas();
    };
  }, []);

  const obtenerStatsClub = (c: Club) => {
    let pj = 0;
    let pg = 0;
    let pe = 0;
    let pp = 0;

    for (const a of actas) {
      const esFinalizado =
        a.estado === "cerrado_inmutable" ||
        a.estado === "pendiente_ratificacion_arbitro";
      if (!esFinalizado) continue;
      if (serieActiva !== "GENERAL" && a.serie !== serieActiva) continue;

      if (a.clubLocalId === c.id) {
        pj++;
        if (a.golesLocal > a.golesVisita) pg++;
        else if (a.golesLocal === a.golesVisita) pe++;
        else pp++;
      } else if (a.clubVisitaId === c.id) {
        pj++;
        if (a.golesVisita > a.golesLocal) pg++;
        else if (a.golesVisita === a.golesLocal) pe++;
        else pp++;
      }
    }

    if (serieActiva === "GENERAL") {
      return { pj, pg, pe, pp, pts: c.puntos, gf: c.goles_favor, gc: c.goles_contra };
    }
    const statsSerie = c.estadisticasPorSerie?.[serieActiva];
    if (statsSerie) {
      return {
        pj,
        pg,
        pe,
        pp,
        pts: statsSerie.puntos || 0,
        gf: statsSerie.goles_favor || 0,
        gc: statsSerie.goles_contra || 0,
      };
    }
    if (serieActiva === "Honor") {
      return { pj, pg, pe, pp, pts: c.puntos, gf: c.goles_favor, gc: c.goles_contra };
    }
    return { pj, pg, pe, pp, pts: 0, gf: 0, gc: 0 };
  };

  const clubesDeLaSerie = clubes
    .filter((c) => {
      if (serieActiva !== "GENERAL" && !(c.series || ["Honor"]).includes(serieActiva)) {
        return false;
      }
      return c.nombre.toLowerCase().includes(busquedaClub.toLowerCase());
    })
    .sort((a, b) => {
      const stA = obtenerStatsClub(a);
      const stB = obtenerStatsClub(b);
      if (stB.pts !== stA.pts) return stB.pts - stA.pts;
      return stB.gf - stB.gc - (stA.gf - stA.gc);
    });

  const normalizarLinkInstagram = (raw: string) => {
    if (!raw) return "";
    if (raw.startsWith("http")) return raw;
    return `https://instagram.com/${raw.replace(/^@/, "")}`;
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 py-8 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Cabecera */}
        <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-4">
            <h1 className="text-2xl font-bold text-white">
              Tabla de Posiciones — {serieActiva === "GENERAL" ? "General" : `Serie ${serieActiva}`}
            </h1>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar club..."
                value={busquedaClub}
                onChange={(e) => setBusquedaClub(e.target.value)}
                className="w-full bg-slate-950 text-white border border-slate-700 pl-9 pr-3 py-2 rounded-lg text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-800">
            {SERIES_OFICIALES.map((serie) => (
              <button
                key={serie}
                type="button"
                onClick={() => setSerieActiva(serie)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                  serieActiva === serie
                    ? "bg-blue-700 text-white border-blue-500"
                    : "bg-slate-950 text-slate-400 border-slate-800 hover:text-white"
                }`}
              >
                {serie}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSerieActiva("GENERAL")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition ${
                serieActiva === "GENERAL"
                  ? "bg-blue-700 text-white border-blue-500"
                  : "bg-slate-950 text-slate-400 border-slate-800 hover:text-white"
              }`}
            >
              General
            </button>
          </div>
        </div>

        {/* Tabla Compacta y Legible */}
        <div className="bg-[#0f172a] rounded-xl border border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-950 border-b border-slate-800 text-xs font-semibold uppercase text-slate-400">
                  <th className="py-3.5 px-3 text-center w-12">Pos</th>
                  <th className="py-3.5 px-3 min-w-[220px]">Club</th>
                  <th className="py-3.5 px-2 text-center w-12" title="Partidos Jugados">PJ</th>
                  <th className="py-3.5 px-2 text-center w-12" title="Partidos Ganados">PG</th>
                  <th className="py-3.5 px-2 text-center w-12" title="Partidos Empatados">PE</th>
                  <th className="py-3.5 px-2 text-center w-12" title="Partidos Perdidos">PP</th>
                  <th className="py-3.5 px-2 text-center w-12" title="Goles a Favor">GF</th>
                  <th className="py-3.5 px-2 text-center w-12" title="Goles en Contra">GC</th>
                  <th className="py-3.5 px-2 text-center w-14" title="Diferencia de Gol">DIF</th>
                  <th className="py-3.5 px-3 text-center w-16 text-white">PTS</th>
                  <th className="py-3.5 px-3 text-center w-28">Red Social</th>
                  <th className="py-3.5 px-3 text-center w-28">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-base">
                {cargando ? (
                  <tr>
                    <td colSpan={12} className="p-8 text-center text-sm text-slate-400">
                      Cargando posiciones...
                    </td>
                  </tr>
                ) : (
                  clubesDeLaSerie.map((club, idx) => {
                    const st = obtenerStatsClub(club);
                    const dif = st.gf - st.gc;
                    const igLink = normalizarLinkInstagram(club.instagramUrl || "");
                    return (
                      <tr
                        key={club.id}
                        className={`hover:bg-slate-800/40 transition ${
                          idx < 4 ? "border-l-2 border-l-blue-500" : ""
                        }`}
                      >
                        <td className="py-3.5 px-3 text-center font-semibold text-slate-300 tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {club.escudoUrl ? (
                              <img
                                src={club.escudoUrl}
                                alt={club.nombre}
                                className="w-8 h-8 rounded-lg object-contain bg-slate-950 p-0.5 border border-slate-700 shrink-0"
                              />
                            ) : (
                              <div
                                style={{ backgroundColor: club.colorPrimario || "#1d4ed8" }}
                                className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs text-white shrink-0 border border-white/10"
                              >
                                {club.nombre.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <span className="font-semibold text-white whitespace-nowrap truncate">
                              {club.nombre}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-2 text-center font-medium text-slate-200 tabular-nums">
                          {st.pj}
                        </td>
                        <td className="py-3.5 px-2 text-center text-emerald-400 tabular-nums">
                          {st.pg}
                        </td>
                        <td className="py-3.5 px-2 text-center text-slate-400 tabular-nums">
                          {st.pe}
                        </td>
                        <td className="py-3.5 px-2 text-center text-red-400 tabular-nums">
                          {st.pp}
                        </td>
                        <td className="py-3.5 px-2 text-center text-slate-300 tabular-nums">
                          {st.gf}
                        </td>
                        <td className="py-3.5 px-2 text-center text-slate-300 tabular-nums">
                          {st.gc}
                        </td>
                        <td className="py-3.5 px-2 text-center font-mono text-sm text-slate-300 tabular-nums">
                          {dif > 0 ? `+${dif}` : dif}
                        </td>
                        <td className="py-3.5 px-3 text-center font-bold text-lg text-white tabular-nums">
                          {st.pts}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {igLink ? (
                            <a
                              href={igLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-400 hover:text-blue-300 whitespace-nowrap"
                            >
                              Instagram
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          ) : (
                            <span className="text-slate-600 text-sm">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {club.bloqueadoDeportivo ? (
                            <span className="inline-block bg-red-950/70 text-red-300 border border-red-800 px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap">
                              Bloqueado
                            </span>
                          ) : (
                            <span className="inline-block bg-emerald-950/70 text-emerald-300 border border-emerald-800 px-2.5 py-1 rounded text-xs font-medium whitespace-nowrap">
                              Habilitado
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}