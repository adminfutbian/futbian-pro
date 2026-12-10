// src/app/demo-control/page.tsx
"use client";

import React, { useState, useEffect } from "react";
import { auth, db } from "@/lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  addDoc,
  writeBatch,
} from "firebase/firestore";
import {
  EncuentroFixture,
  SERIES_OFICIALES,
  SerieOficial,
} from "@/types";
import {
  Lock,
  Database,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  UserCheck,
} from "lucide-react";

const CLAVE_SECRETA = "FUTBIAN-2026";
const JUGADORES_POR_SERIE = 15;

const COLECCIONES_OPERATIVAS_A_LIMPIAR = [
  "jugadores",
  "fixture_oficial",
  "actas",
  "sanciones",
  "cargos_financieros",
  "boletos_vendidos",
  "transmisiones_vivo",
  "auditoria_acciones",
  "torneos",
];

const ESTADIOS_AUXILIARES = [
  "Estadio Paso Ancho",
  "Estadio Municipal",
  "Cancha Rural La Punilla",
  "Recinto Las Guardias",
  "Cancha El Caracol",
];

const NOMBRES_MASCULINOS = [
  "Matías", "Cristóbal", "Diego", "Sebastián", "Felipe",
  "Nicolás", "Javier", "Ignacio", "Bastián", "Tomás",
  "Lucas", "Benjamín", "Rodrigo", "Patricio", "Claudio",
  "Fabián", "Esteban", "Mauricio", "Gonzalo", "Andrés",
  "Vicente", "Joaquín", "Martín", "Agustín", "Gabriel",
  "Eduardo", "Alejandro", "Marcelo", "Daniel", "Camilo",
];

const NOMBRES_FEMENINOS = [
  "Camila", "Valentina", "Constanza", "Francisca", "Javiera",
  "Fernanda", "Catalina", "Sofía", "Martina", "Antonia",
  "Isidora", "Florencia", "Josefa", "Emilia", "Maite",
  "Amanda", "Trinidad", "Renata", "Agustina", "Belén",
  "Daniela", "Carolina", "Paula", "Andrea", "Natalia",
  "Bárbara", "Rocío", "macarena".replace(/^m/, "M"), "Carla", "Paz",
];

const APELLIDOS_PATERNOS = [
  "Sepúlveda", "Muñoz", "Valdés", "Contreras", "Riquelme",
  "Fuentes", "Parra", "Lagos", "Morales", "Herrera",
  "Sandoval", "Ortiz", "Araya", "Vega", "Rojas",
  "González", "Silva", "Soto", "Castro", "Vargas",
  "Torres", "Espinoza", "Flores", "Gutiérrez", "Navarro",
  "Carrasco", "Bustos", "Poblete", "Salazar", "Villagra",
  "Mendoza", "Alarcón", "Figueroa", "Garrido", "Paredes",
];

const APELLIDOS_MATERNOS = [
  "Mellado", "Méndez", "Pino", "Cifuentes", "Jara",
  "Tapia", "Reyes", "Núñez", "Peña", "Cáceres",
  "Bravo", "Palma", "Zúñiga", "Yáñez", "Escobar",
  "San Martín", "Cortés", "Guerrero", "Campos", "Leiva",
  "Valenzuela", "Sáez", "Aguilera", "Medina", "Pizarro",
  "Orellana", "Acuña", "Becerra", "Ramos", "Toro",
  "Arias", "Vidal", "Aravena", "Miranda", "Vera",
];

const slugSerie = (s: string) => s.toLowerCase().replace(/\s+/g, "-");

// Calcula dígito verificador chileno real (Módulo 11) y formatea XX.XXX.XXX-Y
function generarRutUnico(indiceGlobal: number, serie: SerieOficial): string {
  // Ajusta rango base aproximado según serie para mayor realismo
  const basePorSerie: Record<SerieOficial, number> = {
    "Super Senior 40": 11500000,
    "Super Senior 35": 13500000,
    Honor: 16200000,
    Primera: 17500000,
    Segunda: 18400000,
    Damas: 19200000,
    Juvenil: 21100000,
  };

  // Paso primo (97) + desplazamiento único global para evitar cualquier colisión
  const cuerpo = (basePorSerie[serie] || 17000000) + indiceGlobal * 97;

  let suma = 0;
  let multiplicador = 2;
  let temp = cuerpo;

  while (temp > 0) {
    suma += (temp % 10) * multiplicador;
    temp = Math.floor(temp / 10);
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }

  const resto = 11 - (suma % 11);
  const dv = resto === 11 ? "0" : resto === 10 ? "K" : String(resto);
  const cuerpoFormateado = cuerpo
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");

  return `${cuerpoFormateado}-${dv}`;
}

// Genera nombre + apellido paterno + apellido materno sin colisiones
function generarNombreUnico(indiceGlobal: number, esDamas: boolean): string {
  const nombres = esDamas ? NOMBRES_FEMENINOS : NOMBRES_MASCULINOS;
  const nLen = nombres.length;
  const pLen = APELLIDOS_PATERNOS.length;
  const mLen = APELLIDOS_MATERNOS.length;

  const idxNombre = indiceGlobal % nLen;
  const idxPaterno = Math.floor(indiceGlobal / nLen) % pLen;
  const idxMaterno =
    (Math.floor(indiceGlobal / (nLen * pLen)) + indiceGlobal * 7) % mLen;

  return `${nombres[idxNombre]} ${APELLIDOS_PATERNOS[idxPaterno]} ${APELLIDOS_MATERNOS[idxMaterno]}`;
}

export default function DemoControlOcultoPage() {
  const [claveInput, setClaveInput] = useState("");
  const [autorizado, setAutorizado] = useState(false);
  const [errorClave, setErrorClave] = useState("");
  const [emailSesion, setEmailSesion] = useState<string>("");

  const [procesando, setProcesando] = useState(false);
  const [progreso, setProgreso] = useState<number>(0);
  const [pasoActual, setPasoActual] = useState<string>("");
  const [logEstado, setLogEstado] = useState<string>("");
  const [esError, setEsError] = useState<boolean>(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setEmailSesion(u?.email || "");
    });
    return () => unsub();
  }, []);

  const validarAcceso = (e: React.FormEvent) => {
    e.preventDefault();
    if (claveInput.trim() === CLAVE_SECRETA) {
      setAutorizado(true);
      setErrorClave("");
    } else {
      setErrorClave("Clave de acceso incorrecta.");
    }
  };

  // Helper para borrar documentos en lotes de 400 (evita límites de Firestore)
  const borrarColeccionEnLotes = async (colName: string): Promise<number> => {
    const snap = await getDocs(collection(db, colName));
    if (snap.empty) return 0;

    const docs = snap.docs;
    const CHUNK = 400;
    for (let i = 0; i < docs.length; i += CHUNK) {
      const batch = writeBatch(db);
      docs.slice(i, i + CHUNK).forEach((d) => {
        batch.delete(doc(db, colName, d.id));
      });
      await batch.commit();
    }
    return docs.length;
  };

  // 1. Limpia datos operativos y deja en 0 las estadísticas de tus clubes (sin borrarlos)
  const eliminarTodaLaInformacion = async () => {
    setProcesando(true);
    setEsError(false);
    setProgreso(5);
    setPasoActual("Iniciando limpieza de colecciones...");
    setLogEstado("");

    let totalEliminados = 0;
    const erroresParciales: string[] = [];
    const totalPasos = COLECCIONES_OPERATIVAS_A_LIMPIAR.length + 1;

    try {
      for (let idx = 0; idx < COLECCIONES_OPERATIVAS_A_LIMPIAR.length; idx++) {
        const colName = COLECCIONES_OPERATIVAS_A_LIMPIAR[idx];
        setPasoActual(`Limpiando colección: ${colName}...`);

        try {
          const borrados = await borrarColeccionEnLotes(colName);
          totalEliminados += borrados;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          erroresParciales.push(`${colName}: ${msg}`);
        }

        setProgreso(Math.round(((idx + 1) / totalPasos) * 100));
      }

      setPasoActual("Reiniciando estadísticas y deudas de tus clubes...");
      const equiposSnap = await getDocs(collection(db, "equipos"));
      const batchEquipos = writeBatch(db);
      equiposSnap.docs.forEach((eq) => {
        batchEquipos.update(doc(db, "equipos", eq.id), {
          puntos: 0,
          goles_favor: 0,
          goles_contra: 0,
          estadisticasPorSerie: {},
          saldoDeudor: 0,
          bloqueadoDeportivo: false,
        });
      });
      await batchEquipos.commit();

      setProgreso(100);
      setPasoActual("Proceso finalizado.");

      if (erroresParciales.length > 0) {
        setEsError(true);
        setLogEstado(
          `Limpieza parcial (${totalEliminados} borrados). Errores en: ${erroresParciales.join(" | ")}`
        );
      } else {
        setLogEstado(
          `Limpieza completada al 100%: ${totalEliminados} registros eliminados. Tus ${equiposSnap.size} clubes y los usuarios se mantuvieron intactos.`
        );
      }
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      setEsError(true);
      setPasoActual("Proceso interrumpido por error.");
      setLogEstado(`Error en Firebase: ${msg}`);
    } finally {
      setProcesando(false);
    }
  };

  // 2. Inyección Integral: Fixture + 7 Series + 15 Jugadores/Serie + Actas + Tribunal + Finanzas + Torneos + En Vivo
  const inyectarDatosConcordantes = async () => {
    setProcesando(true);
    setEsError(false);
    setProgreso(5);
    setPasoActual("Paso 1/7: Leyendo tus clubes registrados...");
    setLogEstado("");

    try {
      const equiposSnap = await getDocs(collection(db, "equipos"));
      const clubesReales = equiposSnap.docs.map((d) => ({
        id: d.id,
        nombre: d.data().nombre || d.id,
        canchaLocal: d.data().canchaLocal || "Estadio Municipal",
        prioridadCancha:
          d.data().prioridadCancha ||
          (d.data().nombre || "").toLowerCase().includes("paso ancho"),
      }));

      if (clubesReales.length < 2) {
        setEsError(true);
        setProgreso(0);
        setPasoActual("");
        setLogEstado(
          "Necesitas tener al menos 2 clubes creados en Configuración antes de inyectar datos."
        );
        setProcesando(false);
        return;
      }

      // ---------------------------------------------------------
      // PASO 1: GENERAR FIXTURE OFICIAL (ROUND-ROBIN ANTI-TOPE)
      // ---------------------------------------------------------
      setProgreso(12);
      setPasoActual("Paso 2/7: Generando Fixture Oficial sin topes de cancha...");

      const participantes: ((typeof clubesReales)[0] | null)[] = [...clubesReales];
      if (participantes.length % 2 !== 0) participantes.push(null);

      const n = participantes.length;
      const totalJornadas = n - 1;
      const mitad = n / 2;
      const fixtureGenerado: EncuentroFixture[] = [];

      const catalogoEstadios = Array.from(
        new Set([
          ...ESTADIOS_AUXILIARES,
          ...clubesReales.map((c) => c.canchaLocal),
        ])
      );

      for (let j = 0; j < totalJornadas; j++) {
        const ocupados = new Set<string>();
        const pares: {
          eq1: (typeof clubesReales)[0];
          eq2: (typeof clubesReales)[0];
        }[] = [];

        for (let i = 0; i < mitad; i++) {
          const a = participantes[i];
          const b = participantes[n - 1 - i];
          if (a && b) {
            pares.push(j % 2 === 0 ? { eq1: a, eq2: b } : { eq1: b, eq2: a });
          }
        }

        for (let idx = 0; idx < pares.length; idx++) {
          const { eq1, eq2 } = pares[idx];
          let localFinal = eq1;
          let visitaFinal = eq2;
          let canchaFinal = eq1.canchaLocal;
          let motivo: EncuentroFixture["motivoAsignacion"] = "TITULAR_LIBRE";

          if (eq1.canchaLocal === eq2.canchaLocal && !ocupados.has(eq1.canchaLocal)) {
            motivo = "DUELO_MISMO_RECINTO";
            ocupados.add(canchaFinal);
          } else if (eq1.prioridadCancha && !ocupados.has(eq1.canchaLocal)) {
            motivo = "PRIORIDAD_PASO_ANCHO";
            ocupados.add(canchaFinal);
          } else if (eq2.prioridadCancha && !ocupados.has(eq2.canchaLocal)) {
            localFinal = eq2;
            visitaFinal = eq1;
            canchaFinal = eq2.canchaLocal;
            motivo = "PRIORIDAD_PASO_ANCHO";
            ocupados.add(canchaFinal);
          } else if (!ocupados.has(eq1.canchaLocal)) {
            motivo = "TITULAR_LIBRE";
            ocupados.add(canchaFinal);
          } else if (!ocupados.has(eq2.canchaLocal)) {
            localFinal = eq2;
            visitaFinal = eq1;
            canchaFinal = eq2.canchaLocal;
            motivo = "LOCALIA_INVERTIDA_ANTITOPE";
            ocupados.add(canchaFinal);
          } else {
            canchaFinal =
              catalogoEstadios.find((est) => !ocupados.has(est)) ||
              `Estadio Auxiliar #${idx + 1}`;
            motivo = "REUBICADO_ESTADIO_LIBRE";
            ocupados.add(canchaFinal);
          }

          const idEncuentro = `f${j + 1}-${localFinal.id}-vs-${visitaFinal.id}`;
          fixtureGenerado.push({
            id: idEncuentro,
            jornada: j + 1,
            localId: localFinal.id,
            localNombre: localFinal.nombre,
            visitaId: visitaFinal.id,
            visitaNombre: visitaFinal.nombre,
            canchaAsignada: canchaFinal,
            motivoAsignacion: motivo,
          });
        }

        participantes.splice(1, 0, participantes.pop()!);
      }

      const batchFix = writeBatch(db);
      fixtureGenerado.forEach((enc) => {
        batchFix.set(doc(db, "fixture_oficial", enc.id), enc, { merge: true });
      });
      await batchFix.commit();

      // ---------------------------------------------------------
      // PASO 2: CREAR 15 JUGADORES ÚNICOS POR CLUB Y POR SERIE
      // ---------------------------------------------------------
      setProgreso(25);
      setPasoActual(
        `Paso 3/7: Generando ${JUGADORES_POR_SERIE} jugadores únicos por serie con RUT individual...`
      );

      interface JugadorMem {
        id: string;
        nombre: string;
        rut: string;
        clubId: string;
        club: string;
        serie: SerieOficial;
        goles: number;
        sancionado: boolean;
        fechasPendientes: number;
      }

      const mapaJugadores = new Map<string, JugadorMem[]>();
      const todosJugadores: JugadorMem[] = [];
      let indiceGlobalMasc = 0;
      let indiceGlobalFem = 0;
      let indiceGlobalRut = 1;

      clubesReales.forEach((club) => {
        SERIES_OFICIALES.forEach((serie) => {
          const esDamas = serie === "Damas";
          const plantelSerie: JugadorMem[] = [];

          for (let k = 0; k < JUGADORES_POR_SERIE; k++) {
            const nombreCompleto = esDamas
              ? generarNombreUnico(indiceGlobalFem++, true)
              : generarNombreUnico(indiceGlobalMasc++, false);

            const rutUnico = generarRutUnico(indiceGlobalRut++, serie);

            const jug: JugadorMem = {
              id: `demo-${club.id}-${slugSerie(serie)}-${k + 1}`,
              nombre: nombreCompleto,
              rut: rutUnico,
              clubId: club.id,
              club: club.nombre,
              serie,
              goles: 0,
              sancionado: false,
              fechasPendientes: 0,
            };

            plantelSerie.push(jug);
            todosJugadores.push(jug);
          }

          mapaJugadores.set(`${club.id}|${serie}`, plantelSerie);
        });
      });

      // ---------------------------------------------------------
      // PASO 3: SIMULAR FECHA 1 Y FECHA 2 EN LAS 7 SERIES
      // ---------------------------------------------------------
      setProgreso(40);
      setPasoActual("Paso 4/7: Simulando partidos reales (Fecha 1 y 2) en las 7 series...");

      const statsClubes: Record<
        string,
        {
          puntos: number;
          goles_favor: number;
          goles_contra: number;
          estadisticasPorSerie: Record<
            string,
            { puntos: number; goles_favor: number; goles_contra: number }
          >;
        }
      > = {};

      clubesReales.forEach((c) => {
        const porSerie: Record<
          string,
          { puntos: number; goles_favor: number; goles_contra: number }
        > = {};
        SERIES_OFICIALES.forEach((s) => {
          porSerie[s] = { puntos: 0, goles_favor: 0, goles_contra: 0 };
        });
        statsClubes[c.id] = {
          puntos: 0,
          goles_favor: 0,
          goles_contra: 0,
          estadisticasPorSerie: porSerie,
        };
      });

      const partidosASimular = fixtureGenerado.filter((p) => p.jornada <= 2);
      const actasAGuardar: { id: string; data: Record<string, unknown> }[] = [];

      partidosASimular.forEach((match, mIdx) => {
        SERIES_OFICIALES.forEach((serie, sIdx) => {
          const gLocal = (mIdx + sIdx + match.jornada) % 4; // 0..3 goles
          const gVisita = (mIdx * 2 + sIdx + 1) % 3; // 0..2 goles

          const ptsLocal = gLocal > gVisita ? 3 : gLocal === gVisita ? 1 : 0;
          const ptsVisita = gVisita > gLocal ? 3 : gLocal === gVisita ? 1 : 0;

          statsClubes[match.localId].estadisticasPorSerie[serie].puntos += ptsLocal;
          statsClubes[match.localId].estadisticasPorSerie[serie].goles_favor += gLocal;
          statsClubes[match.localId].estadisticasPorSerie[serie].goles_contra += gVisita;

          statsClubes[match.visitaId].estadisticasPorSerie[serie].puntos += ptsVisita;
          statsClubes[match.visitaId].estadisticasPorSerie[serie].goles_favor += gVisita;
          statsClubes[match.visitaId].estadisticasPorSerie[serie].goles_contra += gLocal;

          statsClubes[match.localId].puntos += ptsLocal;
          statsClubes[match.localId].goles_favor += gLocal;
          statsClubes[match.localId].goles_contra += gVisita;

          statsClubes[match.visitaId].puntos += ptsVisita;
          statsClubes[match.visitaId].goles_favor += gVisita;
          statsClubes[match.visitaId].goles_contra += gLocal;

          const incidencias: Record<string, unknown>[] = [];
          const jugLocales = mapaJugadores.get(`${match.localId}|${serie}`) || [];
          const jugVisitas = mapaJugadores.get(`${match.visitaId}|${serie}`) || [];

          // Reparte goles entre los delanteros/volantes del plantel (índices 0..5)
          for (let g = 0; g < gLocal; g++) {
            const anotador = jugLocales[(g + match.jornada) % Math.min(6, jugLocales.length)];
            if (anotador) {
              anotador.goles += 1;
              incidencias.push({
                minuto: 12 + g * 15,
                tiempoSegundo: `${12 + g * 15}:00`,
                tipo: "gol",
                jugadorId: anotador.id,
                jugadorNombre: anotador.nombre,
                equipoId: match.localId,
                equipoNombre: match.localNombre,
                serie,
                causalDetalle: "Gol Oficial",
                fechasCastigo: 0,
                multaAsociada: 0,
                registradoPor: "Turno Oficial",
              });
            }
          }

          for (let g = 0; g < gVisita; g++) {
            const anotador = jugVisitas[(g + match.jornada) % Math.min(6, jugVisitas.length)];
            if (anotador) {
              anotador.goles += 1;
              incidencias.push({
                minuto: 20 + g * 18,
                tiempoSegundo: `${20 + g * 18}:00`,
                tipo: "gol",
                jugadorId: anotador.id,
                jugadorNombre: anotador.nombre,
                equipoId: match.visitaId,
                equipoNombre: match.visitaNombre,
                serie,
                causalDetalle: "Gol Oficial",
                fechasCastigo: 0,
                multaAsociada: 0,
                registradoPor: "Turno Oficial",
              });
            }
          }

          const actaId = `${match.id}-${slugSerie(serie)}`;
          actasAGuardar.push({
            id: actaId,
            data: {
              id: actaId,
              fixtureMatchId: match.id,
              jornada: match.jornada,
              serie,
              cancha: match.canchaAsignada,
              duracionTiempoMinutos: serie === "Honor" ? 45 : 35,
              clubLocalId: match.localId,
              clubLocalNombre: match.localNombre,
              clubVisitaId: match.visitaId,
              clubVisitaNombre: match.visitaNombre,
              golesLocal: gLocal,
              golesVisita: gVisita,
              incidencias,
              nombreTurno: "Director de Turno Demo",
              ratificadoPorArbitro: true,
              estado: "cerrado_inmutable",
              selloInmutabilidad: `sha256-demo-${actaId}`,
              sincronizado: true,
            },
          });
        });
      });

      // Guardar actas en lotes de 400
      for (let i = 0; i < actasAGuardar.length; i += 400) {
        const batchActas = writeBatch(db);
        actasAGuardar.slice(i, i + 400).forEach((item) => {
          batchActas.set(doc(db, "actas", item.id), item.data);
        });
        await batchActas.commit();
      }

      // ---------------------------------------------------------
      // PASO 4: TRIBUNAL (SANCIONES) + FINANZAS CONCORDANTES
      // ---------------------------------------------------------
      setProgreso(55);
      setPasoActual("Paso 5/7: Registrando sanciones en Tribunal y cargos en Finanzas...");

      const clubDeudor1 = clubesReales[1];
      const clubDeudor2 = clubesReales[Math.min(3, clubesReales.length - 1)];

      const jugSancionado1 = (mapaJugadores.get(`${clubDeudor1.id}|Honor`) || [])[14];
      const jugSancionado2 = (mapaJugadores.get(`${clubDeudor2.id}|Primera`) || [])[14];

      if (jugSancionado1) {
        jugSancionado1.sancionado = true;
        jugSancionado1.fechasPendientes = 2;
      }
      if (jugSancionado2) {
        jugSancionado2.sancionado = true;
        jugSancionado2.fechasPendientes = 3;
      }

      await Promise.all([
        setDoc(doc(db, "sanciones", `sancion-demo-${clubDeudor1.id}`), {
          clubId: clubDeudor1.id,
          clubNombre: clubDeudor1.nombre,
          jugadorId: jugSancionado1?.id || "",
          jugador: jugSancionado1?.nombre || "Jugador Sancionado",
          serie: "Honor",
          fechasCastigo: 2,
          montoMulta: 15000,
          motivo: "Roja Directa - Juego Brusco Grave (Fecha 2)",
          fechaEmision: new Date().toISOString(),
        }),
        setDoc(doc(db, "cargos_financieros", `cargo-demo-${clubDeudor1.id}`), {
          clubId: clubDeudor1.id,
          clubNombre: clubDeudor1.nombre,
          tipo: "MULTA_TRIBUNAL_CANCHA",
          concepto: `Roja Directa - Juego Brusco (${jugSancionado1?.nombre || ""} - Honor)`,
          monto: 15000,
          fecha: new Date().toISOString(),
          estado: "PENDIENTE",
          emitidoPor: "Tribunal de Disciplina",
        }),
        setDoc(doc(db, "sanciones", `sancion-demo-${clubDeudor2.id}`), {
          clubId: clubDeudor2.id,
          clubNombre: clubDeudor2.nombre,
          jugadorId: jugSancionado2?.id || "",
          jugador: jugSancionado2?.nombre || "Jugador Sancionado",
          serie: "Primera",
          fechasCastigo: 3,
          montoMulta: 25000,
          motivo: "Roja Directa - Agresión Verbal al Árbitro (Fecha 2)",
          fechaEmision: new Date().toISOString(),
        }),
        setDoc(doc(db, "cargos_financieros", `cargo-demo-${clubDeudor2.id}`), {
          clubId: clubDeudor2.id,
          clubNombre: clubDeudor2.nombre,
          tipo: "MULTA_TRIBUNAL_CANCHA",
          concepto: `Roja Directa - Agresión Verbal (${jugSancionado2?.nombre || ""} - Primera)`,
          monto: 25000,
          fecha: new Date().toISOString(),
          estado: "PENDIENTE",
          emitidoPor: "Tribunal de Disciplina",
        }),
      ]);

      // ---------------------------------------------------------
      // PASO 5: GUARDAR TODOS LOS JUGADORES POR LOTES Y ACTUALIZAR CLUBES
      // ---------------------------------------------------------
      const CHUNK_JUG = 400;
      const totalLotesJug = Math.ceil(todosJugadores.length / CHUNK_JUG);

      for (let i = 0; i < todosJugadores.length; i += CHUNK_JUG) {
        const loteActual = Math.floor(i / CHUNK_JUG) + 1;
        setPasoActual(
          `Paso 6/7: Guardando ${todosJugadores.length} jugadores (lote ${loteActual}/${totalLotesJug})...`
        );
        const batchJug = writeBatch(db);
        todosJugadores.slice(i, i + CHUNK_JUG).forEach((j) => {
          batchJug.set(doc(db, "jugadores", j.id), j);
        });
        await batchJug.commit();
        setProgreso(55 + Math.round((loteActual / totalLotesJug) * 32));
      }

      const batchClubes = writeBatch(db);
      clubesReales.forEach((c) => {
        const st = statsClubes[c.id];
        const deuda =
          c.id === clubDeudor1.id
            ? 15000
            : c.id === clubDeudor2.id
            ? 25000
            : 0;
        batchClubes.update(doc(db, "equipos", c.id), {
          series: [...SERIES_OFICIALES],
          puntos: st.puntos,
          goles_favor: st.goles_favor,
          goles_contra: st.goles_contra,
          estadisticasPorSerie: st.estadisticasPorSerie,
          saldoDeudor: deuda,
          bloqueadoDeportivo: deuda > 0,
        });
      });
      await batchClubes.commit();

      // ---------------------------------------------------------
      // PASO 6: TORNEO, EN VIVO, BOLETOS Y AUDITORÍA
      // ---------------------------------------------------------
      setProgreso(94);
      setPasoActual("Paso 7/7: Configurando Torneo, En Vivo, Boletos y Bitácora...");

      const partidoDestacado =
        fixtureGenerado.find((f) => f.jornada === 3) || fixtureGenerado[0];

      await Promise.all([
        setDoc(doc(db, "torneos", "torneo-oficial-2026"), {
            id: "torneo-oficial-2026",
             nombre: "Campeonato Oficial San Fabián 2026",
                formato: "LIGA_TODOS_CONTRA_TODOS",
                cantidadEquipos: clubesReales.length,
                seriesHabilitadas: [...SERIES_OFICIALES],
                seriesActivas: [...SERIES_OFICIALES],
                clubesParticipantes: clubesReales.map((c) => c.id),
                estado: "EN_CURSO",
                 fechaCreacion: new Date().toISOString(),
        }),
        setDoc(doc(db, "transmisiones_vivo", "live-demo-1"), {
          id: "live-demo-1",
          enunciado: `Fecha ${partidoDestacado.jornada} — Partido Destacado`,
          jornada: partidoDestacado.jornada,
          serie: "Honor",
          localNombre: partidoDestacado.localNombre,
          visitaNombre: partidoDestacado.visitaNombre,
          cancha: partidoDestacado.canchaAsignada,
          precioBoleto: 2000,
          streamUrl: "https://www.youtube.com/embed/jfKfPfyJRdk",
          enVivo: true,
          marcadorVivo: "2 - 1 (68' ST)",
        }),
        addDoc(collection(db, "boletos_vendidos"), {
          codigoTicket: "TCK-DEMO01",
          partidoId: "live-demo-1",
          enunciadoPartido: `${partidoDestacado.localNombre} vs ${partidoDestacado.visitaNombre}`,
          serie: "Honor",
          montoPagado: 2000,
          metodoPago: "WEBPAY_TARJETA",
          compradorNombre: "Carlos Hincha",
          compradorEmail: "hincha@futbian.pro",
          fechaCompra: new Date().toISOString(),
        }),
        addDoc(collection(db, "boletos_vendidos"), {
          codigoTicket: "TCK-DEMO02",
          partidoId: "live-demo-1",
          enunciadoPartido: `${partidoDestacado.localNombre} vs ${partidoDestacado.visitaNombre}`,
          serie: "Honor",
          montoPagado: 2000,
          metodoPago: "CUENTA_RUT",
          compradorNombre: "María Fanática",
          compradorEmail: "maria@correo.cl",
          fechaCompra: new Date().toISOString(),
        }),
        addDoc(collection(db, "auditoria_acciones"), {
          fechaIso: new Date().toISOString(),
          usuarioEmail: emailSesion || "admin@futbian.pro",
          rol: "admingeneral",
          modulo: "DEMO_CONTROL",
          accion: "INYECCION_INTEGRAL_7_SERIES",
          detalle: `Fixture (${fixtureGenerado.length} duelos), ${actasAGuardar.length} actas y ${todosJugadores.length} jugadores únicos (${JUGADORES_POR_SERIE} por serie).`,
        }),
      ]);

      setProgreso(100);
      setPasoActual("Inyección integral completada.");
      setLogEstado(
        `Listo al 100%: Fixture generado (${fixtureGenerado.length} partidos), ${actasAGuardar.length} actas en las 7 series, ${todosJugadores.length} jugadores con nombre y RUT único (${JUGADORES_POR_SERIE} por serie), 2 sancionados en Tribunal/Finanzas, Torneo 2026 y En Vivo.`
      );
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      setEsError(true);
      setPasoActual("Error durante la inyección.");
      setLogEstado(
        `Error en Firebase: ${msg}. Verifica haber iniciado sesión como administrador (admin@futbian.pro).`
      );
    } finally {
      setProcesando(false);
    }
  };

  if (!autorizado) {
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 flex items-center justify-center p-4">
        <form
          onSubmit={validarAcceso}
          className="bg-[#0f172a] p-6 rounded-xl border border-slate-800 w-full max-w-sm space-y-4"
        >
          <div className="flex items-center gap-2 text-white">
            <Lock className="w-5 h-5 text-blue-400" />
            <h1 className="text-lg font-bold">Acceso Restringido</h1>
          </div>
          <p className="text-xs text-slate-400">
            Ingrese la clave de operador para acceder al control de datos de demostración.
          </p>
          <input
            type="password"
            placeholder="Clave de acceso"
            value={claveInput}
            onChange={(e) => setClaveInput(e.target.value)}
            className="w-full bg-slate-950 text-white border border-slate-700 px-3 py-2.5 rounded-lg text-sm"
            required
          />
          {errorClave && <p className="text-xs text-red-400">{errorClave}</p>}
          <button
            type="submit"
            className="w-full bg-blue-700 hover:bg-blue-600 text-white font-medium py-2.5 rounded-lg text-sm transition"
          >
            Desbloquear Panel
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-[#0f172a] p-6 rounded-xl border border-slate-800 flex flex-wrap justify-between items-start gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">
              Consola Oculta de Datos para Exposición
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Genera Fixture, {JUGADORES_POR_SERIE} jugadores únicos por serie con RUT individual y partidos reales manteniendo tus clubes y usuarios intactos.
            </p>
          </div>

          <div
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1.5 ${
              emailSesion
                ? "bg-emerald-950/60 text-emerald-300 border-emerald-800"
                : "bg-red-950/60 text-red-300 border-red-800"
            }`}
          >
            <UserCheck className="w-4 h-4" />
            {emailSesion ? `Sesión: ${emailSesion}` : "Sin sesión activa en Firebase"}
          </div>
        </div>

        {/* Barra de Progreso */}
        {(procesando || progreso > 0) && (
          <div className="bg-[#0f172a] p-5 rounded-xl border border-slate-800 space-y-2.5">
            <div className="flex justify-between items-center text-xs font-medium">
              <span className="text-slate-300">{pasoActual}</span>
              <span className="text-blue-400 font-bold">{progreso}%</span>
            </div>
            <div className="w-full h-3 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  esError ? "bg-red-600" : progreso === 100 ? "bg-emerald-500" : "bg-blue-600"
                }`}
                style={{ width: `${progreso}%` }}
              />
            </div>
          </div>
        )}

        {/* Resultado o Error */}
        {logEstado && (
          <div
            className={`p-4 rounded-xl text-sm flex items-start gap-2.5 border ${
              esError
                ? "bg-red-950/60 border-red-800 text-red-200"
                : "bg-blue-950/60 border-blue-800 text-blue-200"
            }`}
          >
            {esError ? (
              <AlertTriangle className="w-5 h-5 shrink-0 text-red-400 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-blue-400 mt-0.5" />
            )}
            <span>{logEstado}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Inyección Integral */}
          <div className="bg-[#0f172a] p-6 rounded-xl border border-slate-800 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-blue-400">
                <Database className="w-5 h-5" />
                <h2 className="text-base font-bold text-white">
                  Inyectar Datos ({JUGADORES_POR_SERIE} Jugadores/Serie)
                </h2>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Genera el Fixture Oficial, {JUGADORES_POR_SERIE} jugadores con nombre y RUT único por serie, simula Fecha 1 y 2 en las 7 series, y pobla Tribunal, Finanzas, Torneo, En Vivo y Auditoría.
              </p>
            </div>
            <button
              type="button"
              disabled={procesando}
              onClick={inyectarDatosConcordantes}
              className="w-full bg-blue-700 hover:bg-blue-600 disabled:opacity-50 text-white font-medium py-3 rounded-lg text-sm transition"
            >
              {procesando ? `Inyectando (${progreso}%)...` : "Inyectar Todo sobre mis Clubes"}
            </button>
          </div>

          {/* Limpieza manteniendo clubes */}
          <div className="bg-[#0f172a] p-6 rounded-xl border border-red-900/60 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-red-400">
                <AlertTriangle className="w-5 h-5" />
                <h2 className="text-base font-bold text-white">
                  Limpiar Datos (Mantener Clubes)
                </h2>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Borra fixture, actas, jugadores, sanciones, cobros, boletos, torneos y auditoría en lotes rápidos, dejando en 0 las estadísticas de tus clubes sin eliminarlos.
              </p>
            </div>
            <button
              type="button"
              disabled={procesando}
              onClick={eliminarTodaLaInformacion}
              className="w-full bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white font-medium py-3 rounded-lg text-sm flex items-center justify-center gap-2 transition"
            >
              <Trash2 className="w-4 h-4" />
              {procesando
                ? `Limpiando (${progreso}%)...`
                : "Reiniciar App (Conservar Clubes)"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}