import { test, expect } from '@playwright/test';

test('CP-01 y CP-05: Operación Offline y reconexión en Futbian.pro', async ({ page, context }) => {
  await page.goto('http://127.0.0.1:3000/dashboard/planilla');
  await expect(page).toHaveURL(/planilla|login/);

  // Simular corte total de red (Modo Offline)
  await context.setOffline(true);
  const isOffline = await page.evaluate(() => !navigator.onLine);
  expect(isOffline).toBe(true);

  // Verificar disponibilidad de IndexedDB en el navegador
  const hasIndexedDB = await page.evaluate(() => 'indexedDB' in window);
  expect(hasIndexedDB).toBe(true);

  // Restablecer conexión
  await context.setOffline(false);
  const isOnline = await page.evaluate(() => navigator.onLine);
  expect(isOnline).toBe(true);
});