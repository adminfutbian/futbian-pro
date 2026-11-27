// src/app/api/ia-deportiva/route.ts
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { modo, preguntaUsuario, contextoLiga } = body;

    const apiKey =
      process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY;

    const promptSistema = `
Eres "Futbian IA", el periodista deportivo y analista estadístico oficial de la Asociación de Fútbol de San Fabián (Chile).
Hablas con tono apasionado de relator/periodista deportivo chileno, claro, profesional y directo.
Usa ÚNICAMENTE los datos reales actuales de la liga que te entrego a continuación:
${JSON.stringify(contextoLiga, null, 2)}

Instrucción solicitada (${modo}):
${
  modo === "NOTICIAS_JORNADA"
    ? "Redacta un Boletín de Noticias Deportivas de la fecha con: 1) Titular principal vibrante sobre el líder y la lucha por la cima, 2) Análisis de los clubes más goleadores y su diferencia de gol, 3) Nota sobre los artilleros del torneo y 4) Mención al ambiente en las canchas de San Fabián (Estadio Paso Ancho, Estadio Municipal, La Ribera, etc.)."
    : modo === "ANALISIS_ESTADISTICO"
    ? "Realiza un Informe Estadístico Ejecutivo: 1) Promedio goleador y equipo más sólido en defensa, 2) Probabilidades de clasificación a la Liguilla Top 4 según los puntos actuales, 3) Impacto disciplinario/financiero (clubes con bloqueo deportivo o sin deudas) y 4) Pronóstico táctico para la próxima jornada."
    : `Responde como analista deportivo oficial a esta consulta del usuario: "${preguntaUsuario}"`
}
`;

    // Si existe API Key de Gemini configurada, consulta a Gemini 2.5 Flash en vivo
    if (apiKey) {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptSistema }] }],
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 900,
            },
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        const textoIA =
          data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
        if (textoIA) {
          return NextResponse.json({
            respuesta: textoIA,
            motor: "Google Gemini 2.5 Flash (Tiempo Real)",
          });
        }
      }
    }

    // Motor Algorítmico Local de Respaldo (Funciona inmediato con los datos reales de Firestore aunque no haya API Key)
    const clubes = contextoLiga?.clubes || [];
    const goleadores = contextoLiga?.goleadores || [];
    const lider = clubes[0] || {
      nombre: "Paso Ancho",
      puntos: 0,
      goles_favor: 0,
      goles_contra: 0,
      canchaLocal: "Estadio Paso Ancho",
    };
    const escolta = clubes[1] || {
      nombre: "La Ribera",
      puntos: 0,
      goles_favor: 0,
    };
    const maxGoleador = goleadores[0] || {
      nombre: "Artillero Oficial",
      club: lider.nombre,
      goles: 0,
      serie: "Honor",
    };
    const totalGolesLiga = clubes.reduce(
      (acc: number, c: any) => acc + Number(c.goles_favor || 0),
      0
    );

    if (modo === "NOTICIAS_JORNADA") {
      const cronica = `📰 **TITULAR DE LA FECHA: ¡${lider.nombre.toUpperCase()} MARCA EL PASO EN LA ASOCIACIÓN DE FÚTBOL SAN FABIÁN!**

🔥 **Lucha al rojo vivo en la tabla:**
El conjunto de **${lider.nombre}** (local en *${lider.canchaLocal}*) se consolida en lo más alto de la clasificación acumulando **${lider.puntos} puntos** y una cuota ofensiva de **${lider.goles_favor} goles a favor**. Muy de cerca lo sigue **${escolta.nombre}** con **${escolta.puntos} unidades**, prometiendo una definición electrizante por los boletos a la Liguilla.

⚽ **Poder de fuego y artilleros:**
En lo que va de competencia ya se han gritado **${totalGolesLiga} goles** en los recintos comunales. En la tabla individual destaca **${maxGoleador.nombre}** (*${maxGoleador.club}* • Serie ${maxGoleador.serie}) liderando con **${maxGoleador.goles} tantos convertidos**.

🏟️ **Ambiente en los recintos de San Fabián:**
Con un total de **${clubes.length} clubes federados** en competencia, la programación multicancha mantiene 0 colisiones de recinto, destacando la alta asistencia y el seguimiento a través de las transmisiones en vivo de **Futbian.pro**.`;

      return NextResponse.json({
        respuesta: cronica,
        motor: "Motor Analítico Futbian IA (Datos Reales Firestore)",
      });
    }

    if (modo === "ANALISIS_ESTADISTICO") {
      const mejorDefensa = [...clubes].sort(
        (a: any, b: any) => (a.goles_contra || 0) - (b.goles_contra || 0)
      )[0];
      const bloqueados = clubes.filter((c: any) => c.bloqueadoDeportivo).length;

      const informe = `📊 **INFORME ESTADÍSTICO DE RENDIMIENTO — FUTBIAN IA**

1. **Rendimiento Ofensivo y Defensivo:**
   • **Líder de Efectividad:** ${lider.nombre} (${lider.puntos} PTS | Diferencia de gol: ${
        (lider.goles_favor || 0) - (lider.goles_contra || 0)
      }).
   • **Muro Defensivo del Torneo:** ${
     mejorDefensa?.nombre || lider.nombre
   } registra solo **${
        mejorDefensa?.goles_contra ?? 0
      } goles en contra**, siendo la valla menos batida.
   • **Volumen Goleador:** ${totalGolesLiga} goles anotados entre los ${
        clubes.length
      } clubes registrados.

2. **Proyección de Clasificación a Liguilla (Top 4):**
   • Los 4 clubes con mejor proyección actual son: **${clubes
     .slice(0, 4)
     .map((c: any) => c.nombre)
     .join(", ")}**.

3. **Estado Disciplinario y Habilitación (CU-03):**
   • Actualmente existen **${bloqueados} club(es)** con restricción por morosidad en Tesorería y **${
        clubes.length - bloqueados
      } club(es)** 100% habilitados al día.`;

      return NextResponse.json({
        respuesta: informe,
        motor: "Motor Analítico Futbian IA (Datos Reales Firestore)",
      });
    }

    const respuestaChat = `🤖 **Análisis de Futbian IA sobre tu consulta ("${preguntaUsuario}"):**

Revisando los registros en tiempo real de la **Asociación de Fútbol San Fabián**:
• Actualmente compiten **${clubes.length} clubes oficiales**, liderados por **${lider.nombre}** (${lider.puntos} PTS, ${lider.goles_favor} GF) seguido de **${escolta.nombre}** (${escolta.puntos} PTS).
• En el ranking de goleadores sobresale **${maxGoleador.nombre}** (${maxGoleador.club}) con **${maxGoleador.goles} goles** en la serie ${maxGoleador.serie}.
• Se han anotado **${totalGolesLiga} goles** en total durante el campeonato.`;

    return NextResponse.json({
      respuesta: respuestaChat,
      motor: "Motor Analítico Futbian IA (Datos Reales Firestore)",
    });
  } catch (error) {
    console.error("Error en endpoint IA:", error);
    return NextResponse.json(
      { respuesta: "Error procesando el análisis deportivo.", motor: "Fallback" },
      { status: 500 }
    );
  }
}