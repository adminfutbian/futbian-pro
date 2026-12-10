// src/app/fixture/page.tsx
"use client";

import React, { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import { collection, onSnapshot, doc, getDoc, setDoc } from "firebase/firestore";
import {
  ActaPartido,
  Club,
  EncuentroFixture,
  SERIES_OFICIALES,
  SerieOficial,
} from "@/types";
import { registrarAccionAuditoria } from "@/lib/auditLogger";
import { Calendar, MapPin, RefreshCw, Radio } from "lucide-react";

const ESTADIOS_UNICOS_COMUNA = [
  "Estadio Paso Ancho",
  "Estadio Municipal",
  "Cancha Rural La Punilla",
  "Recinto Las Guardias",
  "Cancha El Caracol",
];

export default function FixturePage() {
  const [clubes, setClubes] = useState<Club[]>([]);
  const [encuentros, setEncuentros] = useState<EncuentroFixture[]>([]);
  const [actas, setActas] = useState<ActaPartido[]>([]);
  const [serieActiva, setSerieActiva] = useState<SerieOficial>("Honor");
  const [esAdminGeneral, setEsAdminGeneral] = useState(false);
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (u) {
        const snap = await getDoc(doc(db, "users", u.uid));
        const rol = snap.exists() ? snap.data().rol : "hincha";
        setEsAdminGeneral(rol === "admingeneral" || rol === "admin");
      } else {
        setEsAdminGeneral(false);
      }
    });

    const unsubClubes = onSnapshot(collection(db, "equipos"), (snap) => {
      const lista: Club[] = snap.docs.map((d) => ({
        id: d.id,
        nombre: d.data().nombre || d.id,
        escudoUrl: d.data().escudoUrl || "",
        colorPrimario: d.data().colorPrimario || "#1d4ed8",
        canchaLocal: d.data().canchaLocal || "Estadio Municipal",
        prioridadCancha:
          d.data().prioridadCancha ||
          (d.data().nombre || "").toLowerCase().includes("paso ancho"),
        puntos: d.data().puntos || 0,
        goles_favor: d.data().goles_favor || 0,
        goles_contra: d.data().goles_contra || 0,
        saldoDeudor: d.data().saldoDeudor || 0,
        bloqueadoDeportivo: d.data().bloqueadoDeportivo || false,
      }));
      setClubes(lista);
    });

    const unsubFix = onSnapshot(collection(db, "fixture_oficial"), (snap) => {
      const lista: EncuentroFixture[] = snap.docs.map(
        (d) => d.data() as EncuentroFixture
      );
      lista.sort((a, b) => a.jornada - b.jornada);
      setEncuentros(lista);
    });

    // Suscripción en tiempo real a las actas (resultados en vivo y finalizados)
    const unsubActas = onSnapshot(collection(db, "actas"), (snap) => {
      const lista: ActaPartido[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActaPartido, "id">),
      }));
      setActas(lista);
    });

    return () => {
      unsubAuth();
      unsubClubes();
      unsubFix();
      unsubActas();
    };
  }, []);

  const esClubPasoAncho = (c: Club) =>
    c.prioridadCancha || c.nombre.toLowerCase().includes("paso ancho");

  const generarYGuardarFixtureOficial = async () => {
    if (!esAdminGeneral || clubes.length < 2) return;

    const participantes: (Club | null)[] = [...clubes];
    if (participantes.length % 2 !== 0) participantes.push(null);

    const n = participantes.length;
    const totalJornadas = n - 1;
    const mitad = n / 2;
    const generados: EncuentroFixture[] = [];

    const catalogoEstadios = Array.from(
      new Set([
        ...ESTADIOS_UNICOS_COMUNA,
        ...clubes.map((c) => c.canchaLocal || "Estadio Municipal"),
      ])
    );

    for (let j = 0; j < totalJornadas; j++) {
      const estadiosOcupadosEnJornada = new Set<string>();
      const paresCrudos: { eq1: Club; eq2: Club }[] = [];

      for (let i = 0; i < mitad; i++) {
        const a = participantes[i];
        const b = participantes[n - 1 - i];
        if (a && b) {
          paresCrudos.push(
            j % 2 === 0 ? { eq1: a, eq2: b } : { eq1: b, eq2: a }
          );
        }
      }

      paresCrudos.sort((dueloA, dueloB) => {
        const mismoRecintoA =
          dueloA.eq1.canchaLocal === dueloA.eq2.canchaLocal ? 1 : 0;
        const mismoRecintoB =
          dueloB.eq1.canchaLocal === dueloB.eq2.canchaLocal ? 1 : 0;
        if (mismoRecintoA !== mismoRecintoB)
          return mismoRecintoB - mismoRecintoA;

        const pasoAnchoA =
          esClubPasoAncho(dueloA.eq1) || esClubPasoAncho(dueloA.eq2) ? 1 : 0;
        const pasoAnchoB =
          esClubPasoAncho(dueloB.eq1) || esClubPasoAncho(dueloB.eq2) ? 1 : 0;
        return pasoAnchoB - pasoAnchoA;
      });

      for (let idx = 0; idx < paresCrudos.length; idx++) {
        const { eq1, eq2 } = paresCrudos[idx];
        const canchaEq1 = eq1.canchaLocal || "Estadio Municipal";
        const canchaEq2 = eq2.canchaLocal || "Estadio Municipal";

        let localFinal = eq1;
        let visitaFinal = eq2;
        let canchaFinal = canchaEq1;
        let motivo: EncuentroFixture["motivoAsignacion"] = "TITULAR_LIBRE";

        if (canchaEq1 === canchaEq2 && !estadiosOcupadosEnJornada.has(canchaEq1)) {
          motivo = "DUELO_MISMO_RECINTO";
          estadiosOcupadosEnJornada.add(canchaFinal);
        } else if (
          esClubPasoAncho(eq1) &&
          !estadiosOcupadosEnJornada.has(canchaEq1)
        ) {
          motivo = "PRIORIDAD_PASO_ANCHO";
          estadiosOcupadosEnJornada.add(canchaFinal);
        } else if (
          esClubPasoAncho(eq2) &&
          !estadiosOcupadosEnJornada.has(canchaEq2)
        ) {
          localFinal = eq2;
          visitaFinal = eq1;
          canchaFinal = canchaEq2;
          motivo = "PRIORIDAD_PASO_ANCHO";
          estadiosOcupadosEnJornada.add(canchaFinal);
        } else if (!estadiosOcupadosEnJornada.has(canchaEq1)) {
          motivo = "TITULAR_LIBRE";
          estadiosOcupadosEnJornada.add(canchaFinal);
        } else if (!estadiosOcupadosEnJornada.has(canchaEq2)) {
          localFinal = eq2;
          visitaFinal = eq1;
          canchaFinal = canchaEq2;
          motivo = "LOCALIA_INVERTIDA_ANTITOPE";
          estadiosOcupadosEnJornada.add(canchaFinal);
        } else {
          const estadioLibre =
            catalogoEstadios.find((est) => !estadiosOcupadosEnJornada.has(est)) ||
            `Estadio Auxiliar #${idx + 1}`;
          canchaFinal = estadioLibre;
          motivo = "REUBICADO_ESTADIO_LIBRE";
          estadiosOcupadosEnJornada.add(canchaFinal);
        }

        const idEncuentro = `f${j + 1}-${localFinal.id}-vs-${visitaFinal.id}`;
        const partidoObj: EncuentroFixture = {
          id: idEncuentro,
          jornada: j + 1,
          localId: localFinal.id,
          localNombre: localFinal.nombre,
          visitaId: visitaFinal.id,
          visitaNombre: visitaFinal.nombre,
          canchaAsignada: canchaFinal,
          motivoAsignacion: motivo,
        };

        generados.push(partidoObj);
        await setDoc(doc(db, "fixture_oficial", idEncuentro), partidoObj, {
          merge: true,
        });
      }

      participantes.splice(1, 0, participantes.pop()!);
    }

    await registrarAccionAuditoria(
      "FIXTURE",
      "GENERACION_AUTOMATICA",
      `Fixture oficial generado con ${generados.length} encuentros.`
    );

    setMensaje("Fixture oficial generado y sincronizado con la Planilla.");
  };

  // Busca el club para obtener su escudo y color
  const obtenerClub = (id: string) => clubes.find((c) => c.id === id);

  // Busca el acta correspondiente al encuentro y a la serie seleccionada
  const obtenerActaEncuentro = (p: EncuentroFixture) =>
    actas.find(
      (a) =>
        a.serie === serieActiva &&
        (a.fixtureMatchId === p.id ||
          (a.jornada === p.jornada &&
            a.clubLocalId === p.localId &&
            a.clubVisitaId === p.visitaId))
    );

  const renderEscudo = (clubId: string, nombre: string) => {
    const club = obtenerClub(clubId);
    if (club?.escudoUrl) {
      return (
        <img
          src={club.escudoUrl}
          alt={nombre}
          className="w-8 h-8 rounded-lg object-contain bg-slate-900 p-0.5 border border-slate-700 shrink-0"
        />
      );
    }
    return (
      <div
        style={{ backgroundColor: club?.colorPrimario || "#1d4ed8" }}
        className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-[11px] text-white shrink-0 border border-white/10"
      >
        {nombre.slice(0, 2).toUpperCase()}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 py-8 px-4 sm:px-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Cabecera + Selector de Serie */}
        <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white">
                Fixture Oficial — Serie {serieActiva}
              </h1>
              <p className="text-sm text-slate-400">
                Programación de jornadas, resultados finalizados y marcadores en vivo
              </p>
            </div>

            {esAdminGeneral && (
              <button
                onClick={generarYGuardarFixtureOficial}
                className="bg-blue-700 hover:bg-blue-600 text-white font-medium px-4 py-2.5 rounded-lg text-sm flex items-center gap-2 transition"
              >
                <RefreshCw className="w-4 h-4" />
                Generar y Publicar Fixture
              </button>
            )}
          </div>

          {/* Filtro por Serie */}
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
          </div>
        </div>

        {mensaje && (
          <div className="bg-emerald-950/60 border border-emerald-800 text-emerald-300 p-4 rounded-xl text-sm">
            {mensaje}
          </div>
        )}

        {/* Listado de Jornadas */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {Array.from(new Set(encuentros.map((e) => e.jornada))).map(
            (numJornada) => (
              <div
                key={numJornada}
                className="bg-[#0f172a] border border-slate-800 rounded-xl p-5 space-y-3"
              >
                <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                    <Calendar className="w-4 h-4 text-blue-400" />
                    Fecha {numJornada}
                  </span>
                  <span className="text-xs text-slate-400">
                    Serie {serieActiva}
                  </span>
                </div>

                <ul className="space-y-3">
                  {encuentros
                    .filter((p) => p.jornada === numJornada)
                    .map((p) => {
                      const acta = obtenerActaEncuentro(p);
                      const enVivo = acta?.estado === "en_juego";
                      const finalizado =
                        acta?.estado === "cerrado_inmutable" ||
                        acta?.estado === "pendiente_ratificacion_arbitro";

                      return (
                        <li
                          key={p.id}
                          className={`bg-slate-950 p-3.5 rounded-xl border space-y-2.5 transition ${
                            enVivo
                              ? "border-red-500/60"
                              : "border-slate-800"
                          }`}
                        >
                          {/* Fila Principal: Escudo Local + Marcador/VS + Escudo Visita */}
                          <div className="grid grid-cols-11 items-center gap-2">
                            {/* Local */}
                            <div className="col-span-4 flex items-center gap-2.5 min-w-0">
                              {renderEscudo(p.localId, p.localNombre)}
                              <span className="text-sm font-semibold text-white truncate">
                                {p.localNombre}
                              </span>
                            </div>

                            {/* Centro: Marcador en Vivo, Finalizado o VS */}
                            <div className="col-span-3 flex flex-col items-center justify-center text-center">
                              {enVivo ? (
                                <>
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-red-400 mb-0.5">
                                    <Radio className="w-3 h-3 animate-pulse" />
                                    En Vivo
                                  </span>
                                  <span className="bg-red-950/70 border border-red-800 text-white font-bold text-sm px-2.5 py-0.5 rounded-md tabular-nums">
                                    {acta.golesLocal} - {acta.golesVisita}
                                  </span>
                                </>
                              ) : finalizado ? (
                                <>
                                  <span className="text-[10px] font-medium uppercase text-emerald-400 mb-0.5">
                                    Finalizado
                                  </span>
                                  <span className="bg-slate-900 border border-slate-700 text-white font-bold text-sm px-2.5 py-0.5 rounded-md tabular-nums">
                                    {acta.golesLocal} - {acta.golesVisita}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="text-xs font-semibold text-slate-500">
                                    vs
                                  </span>
                                  <span className="text-[10px] text-slate-600">
                                    Programado
                                  </span>
                                </>
                              )}
                            </div>

                            {/* Visita */}
                            <div className="col-span-4 flex items-center justify-end gap-2.5 min-w-0">
                              <span className="text-sm font-semibold text-white truncate text-right">
                                {p.visitaNombre}
                              </span>
                              {renderEscudo(p.visitaId, p.visitaNombre)}
                            </div>
                          </div>

                          {/* Fila Inferior: Cancha y Motivo */}
                          <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-900 text-xs text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-slate-500" />
                              {p.canchaAsignada}
                            </span>
                            <span className="text-[11px] text-blue-400">
                              {p.motivoAsignacion === "DUELO_MISMO_RECINTO" &&
                                "Recinto compartido"}
                              {p.motivoAsignacion === "PRIORIDAD_PASO_ANCHO" &&
                                "Prioridad Paso Ancho"}
                              {p.motivoAsignacion === "TITULAR_LIBRE" &&
                                "Recinto titular"}
                              {p.motivoAsignacion ===
                                "LOCALIA_INVERTIDA_ANTITOPE" &&
                                "Localía invertida"}
                              {p.motivoAsignacion ===
                                "REUBICADO_ESTADIO_LIBRE" && "Estadio auxiliar"}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                </ul>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}