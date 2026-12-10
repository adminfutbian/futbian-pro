// src/app/dashboard/planilla/page.tsx
"use client";

import React, { useState, useEffect } from "react";
import {
  ActaPartido,
  CATALOGO_CAUSALES_ROJA,
  CodigoCausalRoja,
  EncuentroFixture,
  Incidencia,
  Jugador,
  SERIES_OFICIALES,
  SerieOficial,
  TIEMPOS_JUEGO_POR_DEFECTO,
} from "@/types";
import {
  guardarActaOfflineFirst,
  sincronizarOutboxConFirestore,
} from "@/lib/offlineDb";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  onSnapshot,
  doc,
  getDoc,
  updateDoc,
  setDoc,
  addDoc,
  increment,
} from "firebase/firestore";
import { registrarAccionAuditoria } from "@/lib/auditLogger";
import {
  Play,
  Pause,
  Square,
  SkipForward,
  Lock,
  CheckCircle2,
  Search,
} from "lucide-react";

export default function PlanillaPage() {
  const [online, setOnline] = useState(true);
  const [rolUsuario, setRolUsuario] = useState<string>("turno");
  const [partidosFixture, setPartidosFixture] = useState<EncuentroFixture[]>([]);
  const [jugadores, setJugadores] = useState<Jugador[]>([]);

  const [jornadaSel, setJornadaSel] = useState<number>(1);
  const [serieSel, setSerieSel] = useState<SerieOficial>("Honor");
  const [fixtureMatchIdSel, setFixtureMatchIdSel] = useState<string>("");

  // Cronómetro y estado de finalización
  const [duracionPorTiempo, setDuracionPorTiempo] = useState<number>(45);
  const [relojCorriendo, setRelojCorriendo] = useState<boolean>(false);
  const [partidoFinalizado, setPartidoFinalizado] = useState<boolean>(false);
  const [segundosTranscurridos, setSegundosTranscurridos] = useState<number>(0);
  const [mitadActual, setMitadActual] = useState<1 | 2>(1);
  const [minuto, setMinuto] = useState<number>(1);

  const [busquedaJugLocal, setBusquedaJugLocal] = useState("");
  const [busquedaJugVisita, setBusquedaJugVisita] = useState("");
  const [jugadorLocalSel, setJugadorLocalSel] = useState("");
  const [jugadorVisitaSel, setJugadorVisitaSel] = useState("");
  const [causalLocal, setCausalLocal] = useState<CodigoCausalRoja>(
    "ROJA_DIRECTA_JUEGO_BRUSCO"
  );
  const [causalVisita, setCausalVisita] = useState<CodigoCausalRoja>(
    "ROJA_DIRECTA_JUEGO_BRUSCO"
  );

  const [nombreTurno, setNombreTurno] = useState("");
  const [firmaArbitro, setFirmaArbitro] = useState("");
  const [alertaOperativa, setAlertaOperativa] = useState("");

  const [acta, setActa] = useState<ActaPartido>({
    id: "partido-f1-honor",
    jornada: 1,
    serie: "Honor",
    duracionTiempoMinutos: 45,
    clubLocalId: "paso-ancho",
    clubLocalNombre: "Paso Ancho",
    clubVisitaId: "la-ribera",
    clubVisitaNombre: "La Ribera",
    golesLocal: 0,
    golesVisita: 0,
    incidencias: [],
    estado: "programado",
    sincronizado: false,
  });

  const soloLectura = rolUsuario === "adminasociacion";
  const bloqueadoPorCierre =
    soloLectura || acta.estado === "cerrado_inmutable" || partidoFinalizado;

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (u) {
        const s = await getDoc(doc(db, "users", u.uid));
        if (s.exists()) setRolUsuario(s.data().rol || "turno");
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!relojCorriendo || partidoFinalizado) return;
    const interval = setInterval(() => {
      setSegundosTranscurridos((prev) => {
        const nuevo = prev + 1;
        setMinuto(Math.floor(nuevo / 60) + 1);
        return nuevo;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [relojCorriendo, partidoFinalizado]);

  useEffect(() => {
    setOnline(navigator.onLine);
    const handleOnline = () => {
      setOnline(true);
      sincronizarOutboxConFirestore();
    };
    const handleOffline = () => setOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    const unsubFix = onSnapshot(collection(db, "fixture_oficial"), (snap) => {
      const lista: EncuentroFixture[] = snap.docs.map(
        (d) => d.data() as EncuentroFixture
      );
      setPartidosFixture(lista);
    });

    const unsubJug = onSnapshot(collection(db, "jugadores"), (snap) => {
      const lista: Jugador[] = snap.docs.map((d) => ({
        id: d.id,
        nombre: d.data().nombre || "",
        rut: d.data().rut || "",
        club: d.data().club || "",
        clubId: d.data().clubId || "",
        serie: (d.data().serie as SerieOficial) || "Honor",
        goles: Number(d.data().goles || 0),
        sancionado: d.data().sancionado || false,
      }));
      setJugadores(lista);
    });

    return () => {
      unsubFix();
      unsubJug();
    };
  }, []);

  const formatearCronometro = (totalSeg: number) => {
    const mins = Math.floor(totalSeg / 60).toString().padStart(2, "0");
    const segs = (totalSeg % 60).toString().padStart(2, "0");
    return `${mins}:${segs}`;
  };

  const cambiarSerieYAjustarTiempo = (nuevaSerie: SerieOficial) => {
    setSerieSel(nuevaSerie);
    const tiempoSugerido = TIEMPOS_JUEGO_POR_DEFECTO[nuevaSerie] || 40;
    setDuracionPorTiempo(tiempoSugerido);
    if (fixtureMatchIdSel) {
      seleccionarEncuentroDelFixture(fixtureMatchIdSel, nuevaSerie, tiempoSugerido);
    } else {
      setActa((prev) => ({
        ...prev,
        serie: nuevaSerie,
        duracionTiempoMinutos: tiempoSugerido,
      }));
    }
  };

  const seleccionarEncuentroDelFixture = (
    matchId: string,
    serieAct: SerieOficial,
    tiempoMin = duracionPorTiempo
  ) => {
    setFixtureMatchIdSel(matchId);
    const match = partidosFixture.find((m) => m.id === matchId);
    if (match) {
      setRelojCorriendo(false);
      setPartidoFinalizado(false);
      setSegundosTranscurridos(0);
      setMitadActual(1);
      setMinuto(1);
      setAlertaOperativa("");
      setActa({
        id: `${match.id}-${serieAct.toLowerCase().replace(/\s+/g, "")}`,
        fixtureMatchId: match.id,
        jornada: match.jornada,
        serie: serieAct,
        cancha: match.canchaAsignada,
        duracionTiempoMinutos: tiempoMin,
        clubLocalId: match.localId,
        clubLocalNombre: match.localNombre,
        clubVisitaId: match.visitaId,
        clubVisitaNombre: match.visitaNombre,
        golesLocal: 0,
        golesVisita: 0,
        incidencias: [],
        estado: "programado",
        sincronizado: false,
      });
    }
  };

  const comenzarOPausarReloj = () => {
    if (bloqueadoPorCierre) return;
    if (!relojCorriendo && acta.estado === "programado") {
      setActa((prev) => ({ ...prev, estado: "en_juego" }));
    }
    setRelojCorriendo(!relojCorriendo);
  };

  const iniciarSegundoTiempo = () => {
    if (bloqueadoPorCierre) return;
    setMitadActual(2);
    setSegundosTranscurridos(duracionPorTiempo * 60);
    setMinuto(duracionPorTiempo + 1);
    setRelojCorriendo(true);
  };

  // NUEVO: Botón Finalizar Partido (detiene el reloj y deja el acta lista para firmas)
  const finalizarTiempoPartido = async () => {
    if (soloLectura || acta.estado === "cerrado_inmutable") return;
    setRelojCorriendo(false);
    setPartidoFinalizado(true);
    const actaFinalizada: ActaPartido = {
      ...acta,
      estado: "pendiente_ratificacion_arbitro",
      sincronizado: false,
    };
    setActa(actaFinalizada);
    await guardarActaOfflineFirst(actaFinalizada);
    setAlertaOperativa(
      `Partido finalizado en el minuto ${minuto}' (${formatearCronometro(
        segundosTranscurridos
      )}). El reloj se ha detenido. Proceda a la firma del Turno y ratificación del Árbitro.`
    );
  };

  const duelosDeLaFecha = partidosFixture.filter((p) => p.jornada === jornadaSel);

  const nominaLocalFiltrada = jugadores.filter(
    (j) =>
      (j.clubId === acta.clubLocalId || j.club === acta.clubLocalNombre) &&
      j.serie === acta.serie &&
      !j.sancionado &&
      j.nombre.toLowerCase().includes(busquedaJugLocal.toLowerCase())
  );

  const nominaVisitaFiltrada = jugadores.filter(
    (j) =>
      (j.clubId === acta.clubVisitaId || j.club === acta.clubVisitaNombre) &&
      j.serie === acta.serie &&
      !j.sancionado &&
      j.nombre.toLowerCase().includes(busquedaJugVisita.toLowerCase())
  );

  const registrarEventoPartido = async (
    tipo: "gol" | "amarilla" | "roja",
    equipo: "local" | "visita"
  ) => {
    if (bloqueadoPorCierre) return;
    setAlertaOperativa("");

    const jugId = equipo === "local" ? jugadorLocalSel : jugadorVisitaSel;
    const clubId = equipo === "local" ? acta.clubLocalId : acta.clubVisitaId;
    const clubNombre =
      equipo === "local" ? acta.clubLocalNombre : acta.clubVisitaNombre;

    const jugObj = jugadores.find((j) => j.id === jugId);
    if (!jugObj) {
      setAlertaOperativa(
        `Seleccione un jugador de ${clubNombre} (${acta.serie}) antes de registrar la incidencia.`
      );
      return;
    }

    const codigoCausal = equipo === "local" ? causalLocal : causalVisita;
    const reglaRoja =
      tipo === "roja" ? CATALOGO_CAUSALES_ROJA[codigoCausal] : undefined;
    const multaAmarilla = tipo === "amarilla" ? 2000 : 0;
    const montoCobro = reglaRoja ? reglaRoja.multaCLP : multaAmarilla;

    const nueva: Incidencia = {
      minuto,
      tiempoSegundo: formatearCronometro(segundosTranscurridos),
      tipo,
      jugadorId: jugObj.id,
      jugadorNombre: jugObj.nombre,
      equipoId: clubId,
      equipoNombre: clubNombre,
      serie: acta.serie,
      causalRoja: reglaRoja?.codigo,
      causalDetalle:
        tipo === "roja"
          ? reglaRoja?.etiqueta
          : tipo === "amarilla"
          ? "Tarjeta Amarilla"
          : "Gol Oficial",
      fechasCastigo: reglaRoja ? reglaRoja.fechasSuspension : 0,
      multaAsociada: montoCobro,
      registradoPor: nombreTurno.trim() || rolUsuario.toUpperCase(),
    };

    const nuevaActa: ActaPartido = {
      ...acta,
      estado: acta.estado === "programado" ? "en_juego" : acta.estado,
      golesLocal:
        tipo === "gol" && equipo === "local" ? acta.golesLocal + 1 : acta.golesLocal,
      golesVisita:
        tipo === "gol" && equipo === "visita" ? acta.golesVisita + 1 : acta.golesVisita,
      incidencias: [nueva, ...acta.incidencias],
      sincronizado: false,
    };

    setActa(nuevaActa);
    await guardarActaOfflineFirst(nuevaActa);

    if (online) {
      if (tipo === "gol") {
        await updateDoc(doc(db, "jugadores", jugObj.id), {
          goles: increment(1),
        });
      } else if (montoCobro > 0) {
        await addDoc(collection(db, "cargos_financieros"), {
          clubId,
          clubNombre,
          tipo: "MULTA_TRIBUNAL_CANCHA",
          concepto: `Sanción Min ${minuto}' (${tipo.toUpperCase()} - ${
            jugObj.nombre
          } - ${acta.serie}): ${nueva.causalDetalle}`,
          monto: montoCobro,
          fecha: new Date().toISOString(),
          estado: "PENDIENTE",
          emitidoPor: `Planilla (${nombreTurno || "Turno/Árbitro"})`,
        });

        await setDoc(
          doc(db, "equipos", clubId),
          {
            saldoDeudor: increment(montoCobro),
            bloqueadoDeportivo: true,
          },
          { merge: true }
        );

        if (tipo === "roja" && reglaRoja) {
          await updateDoc(doc(db, "jugadores", jugObj.id), {
            sancionado: true,
            fechasPendientes: reglaRoja.fechasSuspension,
          });
        }
      }
    }
  };

  const enviarPlanillaPorElTurno = async () => {
    if (!nombreTurno.trim()) {
      setAlertaOperativa("Ingrese el nombre o RUT del Director de Turno.");
      return;
    }
    setRelojCorriendo(false);
    setPartidoFinalizado(true);
    const actaTurno: ActaPartido = {
      ...acta,
      nombreTurno: nombreTurno.trim(),
      estado: "pendiente_ratificacion_arbitro",
      sincronizado: false,
    };
    setActa(actaTurno);
    await guardarActaOfflineFirst(actaTurno);
    setAlertaOperativa(
      `Planilla firmada por el Turno (${nombreTurno}). Lista para ratificación arbitral.`
    );
  };

  const ratificarPorArbitroYSellar = async () => {
    if (soloLectura) return;
    if (!firmaArbitro.trim()) {
      setAlertaOperativa("El Árbitro debe ingresar su PIN o Firma Digital.");
      return;
    }

    setRelojCorriendo(false);
    setPartidoFinalizado(true);

    const rawData = JSON.stringify({
      ...acta,
      nombreTurno,
      ratificadoPorArbitro: true,
    });
    const hashBuffer = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(rawData)
    );
    const selloHex = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");

    const actaCerrada: ActaPartido = {
      ...acta,
      nombreTurno: nombreTurno || "Turno Oficial",
      ratificadoPorArbitro: true,
      firmaArbitro,
      estado: "cerrado_inmutable",
      selloInmutabilidad: selloHex,
      sincronizado: false,
    };

    setActa(actaCerrada);
    await guardarActaOfflineFirst(actaCerrada);

    if (online) {
      const ptsLocal =
        acta.golesLocal > acta.golesVisita
          ? 3
          : acta.golesLocal === acta.golesVisita
          ? 1
          : 0;
      const ptsVisita =
        acta.golesVisita > acta.golesLocal
          ? 3
          : acta.golesLocal === acta.golesVisita
          ? 1
          : 0;

      await setDoc(
        doc(db, "equipos", acta.clubLocalId),
        {
          puntos: increment(ptsLocal),
          goles_favor: increment(acta.golesLocal),
          goles_contra: increment(acta.golesVisita),
          estadisticasPorSerie: {
            [acta.serie]: {
              puntos: increment(ptsLocal),
              goles_favor: increment(acta.golesLocal),
              goles_contra: increment(acta.golesVisita),
            },
          },
        },
        { merge: true }
      );

      await setDoc(
        doc(db, "equipos", acta.clubVisitaId),
        {
          puntos: increment(ptsVisita),
          goles_favor: increment(acta.golesVisita),
          goles_contra: increment(acta.golesLocal),
          estadisticasPorSerie: {
            [acta.serie]: {
              puntos: increment(ptsVisita),
              goles_favor: increment(acta.golesVisita),
              goles_contra: increment(acta.golesLocal),
            },
          },
        },
        { merge: true }
      );

      await registrarAccionAuditoria(
        "PLANILLA",
        "RATIFICACION_ARBITRAL_SHA256",
        `Acta sellada: ${acta.clubLocalNombre} ${acta.golesLocal} - ${acta.golesVisita} ${acta.clubVisitaNombre} (${acta.serie})`
      );

      setAlertaOperativa(
        `Acta ratificada y sellada con SHA-256. Puntos sumados a la Serie ${acta.serie}.`
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 py-8 px-4 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Cabecera y Selectores */}
        <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800 space-y-4">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <h1 className="text-2xl font-bold text-white">Planilla Arbitral</h1>
              <p className="text-sm text-slate-400">
                Control de tiempo, incidencias y ratificación oficial
              </p>
            </div>

            <span
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                acta.estado === "cerrado_inmutable"
                  ? "bg-red-950/70 text-red-300 border-red-800"
                  : partidoFinalizado
                  ? "bg-amber-950/70 text-amber-300 border-amber-700"
                  : relojCorriendo
                  ? "bg-emerald-950/70 text-emerald-300 border-emerald-700"
                  : "bg-slate-900 text-slate-300 border-slate-700"
              }`}
            >
              {acta.estado === "cerrado_inmutable"
                ? "Acta Sellada (Inmutable)"
                : partidoFinalizado
                ? "Partido Finalizado (Pendiente de Firmas)"
                : relojCorriendo
                ? "Partido en Juego"
                : "Reloj Detenido"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-800">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Fecha
              </label>
              <select
                disabled={bloqueadoPorCierre}
                value={jornadaSel}
                onChange={(e) => setJornadaSel(Number(e.target.value))}
                className="w-full bg-slate-950 text-white border border-slate-700 px-3 py-2 rounded-lg text-sm"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <option key={n} value={n}>
                    Fecha {n}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Encuentro del Fixture
              </label>
              <select
                disabled={bloqueadoPorCierre}
                value={fixtureMatchIdSel}
                onChange={(e) =>
                  seleccionarEncuentroDelFixture(e.target.value, serieSel)
                }
                className="w-full bg-slate-950 text-white border border-slate-700 px-3 py-2 rounded-lg text-sm"
              >
                <option value="">Seleccionar partido...</option>
                {duelosDeLaFecha.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.localNombre} vs {d.visitaNombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Serie
              </label>
              <select
                disabled={bloqueadoPorCierre}
                value={serieSel}
                onChange={(e) =>
                  cambiarSerieYAjustarTiempo(e.target.value as SerieOficial)
                }
                className="w-full bg-slate-950 text-white border border-slate-700 px-3 py-2 rounded-lg text-sm"
              >
                {SERIES_OFICIALES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">
                Minutos por Tiempo
              </label>
              <input
                type="number"
                min={15}
                max={50}
                disabled={bloqueadoPorCierre}
                value={duracionPorTiempo}
                onChange={(e) => setDuracionPorTiempo(Number(e.target.value))}
                className="w-full bg-slate-950 text-white border border-slate-700 px-3 py-2 rounded-lg text-sm text-center"
              />
            </div>
          </div>
        </div>

        {alertaOperativa && (
          <div className="bg-blue-950/60 border border-blue-800 text-blue-200 p-4 rounded-xl text-sm">
            {alertaOperativa}
          </div>
        )}

        {/* Cronómetro y Marcador */}
        <div className="bg-[#0f172a] rounded-xl border border-slate-800 p-5 space-y-5">
          {!soloLectura && acta.estado !== "cerrado_inmutable" && (
            <div className="flex flex-wrap justify-between items-center gap-4 bg-slate-950 p-4 rounded-xl border border-slate-800">
              <div className="flex items-center gap-4">
                <span className="font-mono text-3xl font-bold text-white bg-slate-900 px-4 py-2 rounded-lg border border-slate-700">
                  {formatearCronometro(segundosTranscurridos)}
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">
                    {mitadActual}° Tiempo · Minuto {minuto}&prime;
                  </p>
                  <p className="text-xs text-slate-400">
                    Serie {acta.serie} ({duracionPorTiempo} min por tiempo)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {!partidoFinalizado && (
                  <>
                    <button
                      type="button"
                      onClick={comenzarOPausarReloj}
                      className={`px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-1.5 transition ${
                        relojCorriendo
                          ? "bg-amber-600 hover:bg-amber-500 text-white"
                          : "bg-emerald-700 hover:bg-emerald-600 text-white"
                      }`}
                    >
                      {relojCorriendo ? (
                        <>
                          <Pause className="w-4 h-4" /> Pausar
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4" />{" "}
                          {segundosTranscurridos === 0 ? "Comenzar" : "Reanudar"}
                        </>
                      )}
                    </button>

                    {mitadActual === 1 && (
                      <button
                        type="button"
                        onClick={iniciarSegundoTiempo}
                        className="bg-blue-800 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-1.5 transition"
                      >
                        <SkipForward className="w-4 h-4" /> 2° Tiempo
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={finalizarTiempoPartido}
                      className="bg-red-700 hover:bg-red-600 text-white px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-1.5 transition"
                    >
                      <Square className="w-4 h-4" /> Finalizar Partido
                    </button>
                  </>
                )}

                {partidoFinalizado && (
                  <button
                    type="button"
                    onClick={() => setPartidoFinalizado(false)}
                    className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-lg font-medium text-xs border border-slate-700"
                  >
                    Reabrir Marcador
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Marcador */}
          <div className="grid grid-cols-7 items-center text-center gap-2">
            <div className="col-span-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
              <span className="text-xs font-medium text-blue-400 block">Local</span>
              <h2 className="text-lg font-bold text-white mt-0.5 truncate">
                {acta.clubLocalNombre}
              </h2>
              <p className="text-5xl sm:text-6xl font-bold text-white my-2">
                {acta.golesLocal}
              </p>
            </div>

            <div className="col-span-1">
              <span className="text-xs font-medium text-slate-500 block">Min</span>
              <span className="text-xl font-bold text-slate-200">{minuto}&prime;</span>
            </div>

            <div className="col-span-3 bg-slate-950 p-4 rounded-xl border border-slate-800">
              <span className="text-xs font-medium text-slate-400 block">Visita</span>
              <h2 className="text-lg font-bold text-white mt-0.5 truncate">
                {acta.clubVisitaNombre}
              </h2>
              <p className="text-5xl sm:text-6xl font-bold text-white my-2">
                {acta.golesVisita}
              </p>
            </div>
          </div>
        </div>

        {/* Registro de Incidencias (se oculta al finalizar el partido) */}
        {!bloqueadoPorCierre && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Local */}
            <div className="bg-[#0f172a] p-4 rounded-xl border border-slate-800 space-y-3">
              <div className="flex justify-between items-center gap-2">
                <span className="text-sm font-semibold text-white truncate">
                  {acta.clubLocalNombre}
                </span>
                <div className="relative w-36">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filtrar..."
                    value={busquedaJugLocal}
                    onChange={(e) => setBusquedaJugLocal(e.target.value)}
                    className="w-full bg-slate-950 text-white border border-slate-700 pl-7 pr-2 py-1 rounded-lg text-xs"
                  />
                </div>
              </div>

              <select
                value={jugadorLocalSel}
                onChange={(e) => setJugadorLocalSel(e.target.value)}
                className="w-full bg-slate-950 text-white border border-slate-700 p-2.5 rounded-lg text-sm"
              >
                <option value="">
                  Seleccionar jugador ({nominaLocalFiltrada.length})
                </option>
                {nominaLocalFiltrada.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nombre} ({j.rut || "S/R"})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => registrarEventoPartido("gol", "local")}
                className="w-full py-2.5 bg-blue-700 hover:bg-blue-600 text-white font-semibold text-sm rounded-lg transition"
              >
                + Gol Local ({minuto}&prime;)
              </button>

              <select
                value={causalLocal}
                onChange={(e) => setCausalLocal(e.target.value as CodigoCausalRoja)}
                className="w-full bg-slate-950 text-slate-300 border border-slate-700 p-2 rounded-lg text-xs"
              >
                {Object.values(CATALOGO_CAUSALES_ROJA).map((r) => (
                  <option key={r.codigo} value={r.codigo}>
                    {r.etiqueta} (${r.multaCLP.toLocaleString("es-CL")})
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => registrarEventoPartido("amarilla", "local")}
                  className="py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg"
                >
                  Tarjeta Amarilla
                </button>
                <button
                  type="button"
                  onClick={() => registrarEventoPartido("roja", "local")}
                  className="py-2 bg-red-700 hover:bg-red-600 text-white font-semibold text-xs rounded-lg"
                >
                  Tarjeta Roja
                </button>
              </div>
            </div>

            {/* Visita */}
            <div className="bg-[#0f172a] p-4 rounded-xl border border-slate-800 space-y-3">
              <div className="flex justify-between items-center gap-2">
                <span className="text-sm font-semibold text-white truncate">
                  {acta.clubVisitaNombre}
                </span>
                <div className="relative w-36">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filtrar..."
                    value={busquedaJugVisita}
                    onChange={(e) => setBusquedaJugVisita(e.target.value)}
                    className="w-full bg-slate-950 text-white border border-slate-700 pl-7 pr-2 py-1 rounded-lg text-xs"
                  />
                </div>
              </div>

              <select
                value={jugadorVisitaSel}
                onChange={(e) => setJugadorVisitaSel(e.target.value)}
                className="w-full bg-slate-950 text-white border border-slate-700 p-2.5 rounded-lg text-sm"
              >
                <option value="">
                  Seleccionar jugador ({nominaVisitaFiltrada.length})
                </option>
                {nominaVisitaFiltrada.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.nombre} ({j.rut || "S/R"})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => registrarEventoPartido("gol", "visita")}
                className="w-full py-2.5 bg-blue-700 hover:bg-blue-600 text-white font-semibold text-sm rounded-lg transition"
              >
                + Gol Visita ({minuto}&prime;)
              </button>

              <select
                value={causalVisita}
                onChange={(e) => setCausalVisita(e.target.value as CodigoCausalRoja)}
                className="w-full bg-slate-950 text-slate-300 border border-slate-700 p-2 rounded-lg text-xs"
              >
                {Object.values(CATALOGO_CAUSALES_ROJA).map((r) => (
                  <option key={r.codigo} value={r.codigo}>
                    {r.etiqueta} (${r.multaCLP.toLocaleString("es-CL")})
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => registrarEventoPartido("amarilla", "visita")}
                  className="py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg"
                >
                  Tarjeta Amarilla
                </button>
                <button
                  type="button"
                  onClick={() => registrarEventoPartido("roja", "visita")}
                  className="py-2 bg-red-700 hover:bg-red-600 text-white font-semibold text-xs rounded-lg"
                >
                  Tarjeta Roja
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Incidencias Registradas */}
        <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800 space-y-3">
          <h3 className="text-sm font-bold text-white">
            Incidencias del Partido ({acta.incidencias.length})
          </h3>
          {acta.incidencias.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">
              Sin incidencias registradas aún.
            </p>
          ) : (
            <ul className="space-y-2">
              {acta.incidencias.map((inc, idx) => (
                <li
                  key={idx}
                  className="bg-slate-950 p-3 rounded-lg border border-slate-800 flex justify-between items-center text-xs sm:text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-blue-400">
                      {inc.minuto}&prime;
                    </span>
                    <span className="uppercase font-semibold text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                      {inc.tipo}
                    </span>
                    <span className="font-medium text-white">{inc.jugadorNombre}</span>
                    <span className="text-slate-400">({inc.equipoNombre})</span>
                  </div>
                  <span className="text-xs text-slate-500">{inc.tiempoSegundo}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Cierre en 2 Pasos */}
        {!soloLectura && acta.estado !== "cerrado_inmutable" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-white">
                1. Firma del Director de Turno
              </h3>
              <input
                type="text"
                placeholder="Nombre y RUT del Turno"
                value={nombreTurno}
                onChange={(e) => setNombreTurno(e.target.value)}
                className="w-full bg-slate-950 text-white border border-slate-700 p-2.5 rounded-lg text-sm"
              />
              <button
                type="button"
                onClick={enviarPlanillaPorElTurno}
                className="w-full bg-slate-800 hover:bg-slate-700 text-white font-medium py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                Firmar como Turno
              </button>
            </div>

            <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-white">
                2. Ratificación del Árbitro (Sello SHA-256)
              </h3>
              <input
                type="password"
                placeholder="PIN Arbitral"
                value={firmaArbitro}
                onChange={(e) => setFirmaArbitro(e.target.value)}
                className="w-full bg-slate-950 text-white border border-slate-700 p-2.5 rounded-lg text-sm"
              />
              <button
                type="button"
                onClick={ratificarPorArbitroYSellar}
                className="w-full bg-blue-700 hover:bg-blue-600 text-white font-medium py-2.5 rounded-lg text-sm flex items-center justify-center gap-2 transition"
              >
                <Lock className="w-4 h-4" />
                Ratificar y Sellar Acta
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}