import { test, expect, Page } from '@playwright/test';

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByPlaceholder('admin@local').fill(email);
  await page.getByPlaceholder('******').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/dashboard/, { timeout: 60_000 });
}

async function openFixtureSchedule(page: Page) {
  await page.goto('/escalas');
  await expect(page.getByText('E2E Fixture').first()).toBeVisible({ timeout: 60_000 });
}

test('login admin e acesso a usuarios', async ({ page }) => {
  await login(page, 'admin@local', 'admin123');
  await expect(page.getByText('Administrador Local')).toBeVisible();

  await page.getByRole('link', { name: 'Usuarios' }).click();
  await expect(page).toHaveURL(/usuarios/);
  await expect(page.getByRole('heading', { name: 'Usuarios e perfis' })).toBeVisible();
});

test('supervisora sem acesso a configuracoes', async ({ page }) => {
  await login(page, 'supervisora@local', 'super123');
  await page.goto('/configuracoes');
  await expect(page).toHaveURL(/dashboard\?error=forbidden/);
});

test('fluxo completo de escala com bloqueio de publicacao e comparacao de versoes', async ({ page }) => {
  await login(page, 'admin@local', 'admin123');
  await openFixtureSchedule(page);

  const supRow = page.locator('tr', { hasText: 'SUPERVISORA' }).first();
  const subRow = page.locator('tr', { hasText: 'SUBSTITUTA' }).first();

  await expect(supRow).toBeVisible();
  await expect(subRow).toBeVisible();

  await supRow.locator('select').first().selectOption('FOLGA');
  await subRow.locator('select').first().selectOption('FOLGA');

  await page.getByRole('button', { name: 'Publicar Escala' }).click();
  await expect(page.getByText('Publicacao bloqueada').first()).toBeVisible();

  const compareCard = page
    .locator('h4', { hasText: 'Comparacao visual de versoes' })
    .locator('xpath=../..');
  await expect(compareCard).toBeVisible();
  const versionSelects = compareCard.locator('select');
  await expect(versionSelects.nth(0)).toHaveValue('2');
  await expect(versionSelects.nth(1)).toHaveValue('1');
});

test('exportacoes CSV PDF XLSX em relatorios', async ({ page }) => {
  await login(page, 'admin@local', 'admin123');

  await page.goto('/relatorios');
  await expect(page.getByRole('heading', { name: 'Relatorio consolidado' })).toBeVisible();

  const csvResponse = await page.request.get('/api/reports/monthly');
  expect(csvResponse.status()).toBe(200);
  expect(csvResponse.headers()['content-type']).toContain('text/csv');

  const xlsxResponse = await page.request.get('/api/reports/monthly.xlsx');
  expect(xlsxResponse.status()).toBe(200);
  expect(xlsxResponse.headers()['content-type']).toContain('spreadsheetml.sheet');

  const pdfResponse = await page.request.get('/api/reports/monthly.pdf');
  expect(pdfResponse.status()).toBe(200);
  expect(pdfResponse.headers()['content-type']).toContain('application/pdf');
});
