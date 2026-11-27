// src/app/ia-deportiva/page.tsx
"use client";

import React, { useState, useEffect } from "react";
import { db } from "@/lib/firebase";
import { collection, onSnapshot, doc, getDoc, setDoc } from "firebase/firestore";
import { Club, EncuentroFixture, Jugador } from "@/types";
import { registrarAccionAuditoria } from "@/lib/auditLogger";

export default function IADeportivaGeminiPage() {
  const [clubes, setClubes] = useState<Club[]>([]);
  const [goleadores, setGoleadores] = useState<Jugador[]>([]);
  const [fixture, setFixture] = useState<EncuentroFixture[]>([]);

  const [pregunta, setPregunta] = useState("");
  const [respuestaIA, setRespuestaIA] = useState<string>("");
  const [motorActivo, setMotorActivo] = useState<string>(
    "Google Gemini 2.5 Flash"
  );
  const [cargandoIA, setCargandoIA] = useState(false);
  const [mensajePublicacion, setMensajePublicacion] = useState("");

  useEffect(() => {
    const unsubClubes = onSnapshot(collection(db, "equipos"), (snap) => {
      const lista: Club[] = snap.docs.map((d) => ({
        id: d.id,
        nombre: d.data().nombre || d.id,
        canchaLocal: d.data().canchaLocal || "Estadio Municipal",
        series: d.data().series || ["Honor"],
        puntos: Number(d.data().puntos || 0),
        goles_favor: Number(d.data().goles_favor || 0),
        goles_contra: Number(d.data().goles_contra || 0),
        saldoDeudor: Number(d.data().saldoDeudor || 0),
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
        .filter((j) => j.goles > 0)
        .sort((a, b) => b.goles - a.goles);
      setGoleadores(lista);
    });

    const unsubFix = onSnapshot(collection(db, "fixture_oficial"), (snap) => {
      const lista: EncuentroFixture[] = snap.docs.map(
        (d) => d.data() as EncuentroFixture
      );
      setFixture(lista);
    });

    return () => {
      unsubClubes();
      unsubJug();
      unsubFix();
    };
  }, []);

  const consultarGeminiIA = async (
    modo: "NOTICIAS_JORNADA" | "ANALISIS_ESTADISTICO" | "PREGUNTA_LIBRE"
  ) => {
    setCargandoIA(true);
    setMensajePublicacion("");

    try {
      const res = await fetch("/api/ia-deportiva", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modo,
          preguntaUsuario: pregunta,
          contextoLiga: {
            fechaConsulta: new Date().toLocaleDateString("es-CL"),
            clubes,
            goleadores: goleadores.slice(0, 10),
            proximosPartidos: fixture.slice(0, 8),
          },
        }),
      });

      const data = await res.json();
      setRespuestaIA(data.respuesta || "Sin respuesta del modelo.");
      setMotorActivo(data.motor || "Gemini IA");

      await registrarAccionAuditoria(
        "GEMINI_IA",
        `GENERAR_${modo}`,
        `Reporte generado con IA (${modo})`
      );
    } catch (error) {
      console.error(error);
      setRespuestaIA("Error al conectar con el motor de IA.");
    } finally {
      setCargandoIA(false);
    }
  };

  // Permite publicar la noticia redactada por Gemini directamente en la portada de Inicio
  const publicarNoticiaIAEnPortada = async () => {
    if (!respuestaIA) return;
    try {
      const ref = doc(db, "configuracion", "identidad_asociacion");
      const snap = await getDoc(ref);
      const anunciosActuales = snap.exists() ? snap.data().anuncios || [] : [];

      const nuevoBoletinIA = {
        id: Date.now().toString(),
        titulo: "🤖 Crónica Oficial de la Fecha (Generada por Gemini IA)",
        descripcion: respuestaIA.replace(/\*\*/g, "").slice(0, 320) + "...",
        etiqueta: "NOTICIA GEMINI IA",
        enlaceUrl: "",
      };

      await setDoc(
        ref,
        { anuncios: [nuevoBoletinIA, ...anunciosActuales] },
        { merge: true }
      );

      setMensajePublicacion(
        "✓ ¡Noticia publicada con éxito en la Cartelera de la Página de Inicio!"
      );
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="p-3 sm:p-6 max-w-6xl mx-auto space-y-6">
      {/* Cabecera Gemini IA */}
      <div className="bg-slate-900 p-5 sm:p-7 rounded-2xl border-2 border-purple-500/70 shadow-2xl flex flex-wrap justify-between items-center gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="bg-gradient-to-r from-blue-600 to-purple-600 text-white text-xs font-black px-3 py-1 rounded-lg uppercase tracking-wider border border-white/30">
              ✨ GOOGLE GEMINI AI • SALA DE PRENSA Y BIG DATA
            </span>
            <span className="bg-slate-950 text-emerald-400 border border-emerald-500/40 text-xs font-black px-3 py-1 rounded-lg uppercase">
              Conectado a Firestore ({clubes.length} Clubes | {goleadores.length} Goleadores)
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            Analista Deportivo y Redactor de Noticias con Gemini IA
          </h1>
          <p className="text-xs sm:text-sm font-bold text-slate-400 max-w-3xl">
            El modelo analiza en tiempo real la tabla de posiciones, los goleadores y el fixture de San Fabián para redactar boletines de prensa, estadísticas de partidos y responder consultas.
          </p>
        </div>
      </div>

      {/* Botones de Generación Instantánea con 1 Clic */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <button
          type="button"
          disabled={cargandoIA}
          onClick={() => consultarGeminiIA("NOTICIAS_JORNADA")}
          className="bg-slate-900 hover:bg-slate-800 border-2 border-yellow-400 p-5 rounded-2xl text-left transition flex items-center justify-between gap-4 shadow-lg group"
        >
          <div>
            <span className="bg-yellow-400 text-black text-[10px] font-black px-2.5 py-0.5 rounded uppercase">
              PERIODISMO AUTOMATIZADO
            </span>
            <h2 className="text-lg font-black text-white mt-1.5 group-hover:text-yellow-400 transition">
              📰 Redactar Noticias y Crónica de la Fecha
            </h2>
            <p className="text-xs font-bold text-slate-400 mt-1">
              Genera un artículo periodístico con el puntero actual, resumen de goles y ambiente en las canchas.
            </p>
          </div>
          <span className="text-3xl shrink-0">✨</span>
        </button>

        <button
          type="button"
          disabled={cargandoIA}
          onClick={() => consultarGeminiIA("ANALISIS_ESTADISTICO")}
          className="bg-slate-900 hover:bg-slate-800 border-2 border-blue-500 p-5 rounded-2xl text-left transition flex items-center justify-between gap-4 shadow-lg group"
        >
          <div>
            <span className="bg-blue-600 text-white text-[10px] font-black px-2.5 py-0.5 rounded uppercase">
              MÉTRICAS Y PRONÓSTICOS
            </span>
            <h2 className="text-lg font-black text-white mt-1.5 group-hover:text-blue-400 transition">
              📊 Generar Informe Estadístico de Partidos y Liguilla
            </h2>
            <p className="text-xs font-bold text-slate-400 mt-1">
              Evalúa mejor defensa, poder goleador, proyecciones de clasificación Top 4 y estado financiero.
            </p>
          </div>
          <span className="text-3xl shrink-0">📈</span>
        </button>
      </div>

      {/* Chat / Consultor Libre a Gemini sobre la Liga */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (pregunta.trim()) consultarGeminiIA("PREGUNTA_LIBRE");
        }}
        className="bg-slate-900 p-4 sm:p-5 rounded-2xl border-2 border-slate-800 flex flex-col sm:flex-row gap-3"
      >
        <input
          type="text"
          placeholder="Pregúntale a Gemini IA sobre la liga (Ej: ¿Qué equipo tiene mejor ataque o quién lidera la tabla?)..."
          value={pregunta}
          onChange={(e) => setPregunta(e.target.value)}
          className="flex-1 bg-slate-950 text-white border-2 border-slate-700 px-4 py-3 rounded-xl text-xs sm:text-sm font-bold"
        />
        <button
          type="submit"
          disabled={cargandoIA}
          className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-black uppercase px-6 py-3 rounded-xl border-2 border-white text-xs sm:text-sm shrink-0 shadow-lg"
        >
          {cargandoIA ? "Analizando con IA..." : "🤖 Consultar a Gemini"}
        </button>
      </form>

      {/* Pantalla de Resultados Generados por la IA */}
      <div className="bg-slate-900 p-5 sm:p-7 rounded-2xl border-2 border-slate-800 space-y-4 shadow-2xl">
        <div className="flex flex-wrap justify-between items-center gap-3 border-b-2 border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-purple-400 animate-pulse" />
            <h3 className="text-sm font-black uppercase text-white">
              Resultado del Análisis — {motorActivo}
            </h3>
          </div>

          {respuestaIA && (
            <button
              type="button"
              onClick={publicarNoticiaIAEnPortada}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black uppercase px-4 py-2 rounded-xl border border-white shadow transition"
            >
              📌 Publicar esta Crónica en la Portada de Inicio
            </button>
          )}
        </div>

        {mensajePublicacion && (
          <div className="bg-emerald-950 border border-emerald-500 text-emerald-300 p-3 rounded-xl text-xs font-black">
            {mensajePublicacion}
          </div>
        )}

        {cargandoIA ? (
          <div className="py-12 text-center space-y-3">
            <div className="w-10 h-10 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs sm:text-sm font-black text-purple-300 uppercase">
              Gemini IA está procesando las estadísticas de los clubes y partidos de San Fabián...
            </p>
          </div>
        ) : respuestaIA ? (
          <div className="bg-slate-950 p-5 rounded-xl border-2 border-slate-800 text-xs sm:text-sm font-medium text-slate-200 whitespace-pre-line leading-relaxed">
            {respuestaIA}
          </div>
        ) : (
          <div className="bg-slate-950 p-8 rounded-xl border-2 border-dashed border-slate-800 text-center space-y-2">
            <p className="text-sm font-black text-white">
              Listo para generar noticias y estadísticas con Inteligencia Artificial
            </p>
            <p className="text-xs font-bold text-slate-400">
              Presione cualquiera de las tarjetas superiores (&ldquo;Redactar Noticias&rdquo; o &ldquo;Generar Informe Estadístico&rdquo;) para ver el reporte en vivo.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}