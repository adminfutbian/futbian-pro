import { describe, it, expect } from 'vitest';

// Simulación/importación de lógica de negocio Futbian.pro
function generarRoundRobin(clubes: string[]) {
  const equipos = clubes.length % 2 === 0 ? [...clubes] : [...clubes, 'LIBRE'];
  const n = equipos.length;
  const fechas = [];

  for (let r = 0; r < n - 1; r++) {
    const partidos = [];
    for (let i = 0; i < n / 2; i++) {
      const local = equipos[i];
      const visita = equipos[n - 1 - i];
      if (local !== 'LIBRE' && visita !== 'LIBRE') {
        partidos.push({ local, visita, recinto: `Cancha-${i + 1}` });
      }
    }
    fechas.push(partidos);
    equipos.splice(1, 0, equipos.pop()!);
  }
  return fechas;
}

function evaluarHabilitacionClub(saldoVencidoCLP: number) {
  return saldoVencidoCLP > 0 ? 'bloqueado_morosidad' : 'habilitado';
}

describe('Futbian.pro - Lógica Crítica de Negocio', () => {
  it('CP-09: Genera fixture Round-Robin para 11 clubes sin colisiones de recinto', () => {
    const clubes = Array.from({ length: 11 }, (_, i) => `Club_${i + 1}`);
    const fixture = generarRoundRobin(clubes);

    expect(fixture).toHaveLength(11); // 11 fechas (1 libre por club)
    fixture.forEach((jornada) => {
      expect(jornada).toHaveLength(5); // 5 partidos por fecha
      const recintos = jornada.map((p) => p.recinto);
      expect(new Set(recintos).size).toBe(recintos.length); // 0 colisiones
    });
  });

  it('CP-07/CP-08: Bloquea club con deuda vencida y libera al quedar en $0', () => {
    expect(evaluarHabilitacionClub(20000)).toBe('bloqueado_morosidad');
    expect(evaluarHabilitacionClub(0)).toBe('habilitado');
  });
});