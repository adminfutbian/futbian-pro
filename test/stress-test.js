import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '30s', target: 100 }, // Subida progresiva
    { duration: '1m', target: 250 },  // Pico dominical (11 clubes + árbitros)
    { duration: '30s', target: 0 },   // Bajada
  ],
  thresholds: {
    http_req_duration: ['p(95)<3000'], // RNF05: P95 menor a 3 segundos
    http_req_failed: ['rate<0.01'],    // Tasa de error menor al 1%
  },
};

export default function () {
  const res = http.get('http://127.0.0.1:3000/fixture'); // O tu URL local/staging
  check(res, {
    'status es 200': (r) => r.status === 200,
    'respuesta < 3s': (r) => r.timings.duration < 3000,
  });
  sleep(1);
}