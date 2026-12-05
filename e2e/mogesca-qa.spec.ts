import { test, expect, Page } from '@playwright/test';

async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByPlaceholder('admin@local').fill(email);
  await page.getByPlaceholder('******').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/dashboard/, { timeout: 60_000 });
}

test('home publica, SEO e PWA manifest/sw acessiveis', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Escalas inteligentes');

  const manifestRes = await page.request.get('/manifest.webmanifest');
  expect(manifestRes.status()).toBe(200);
  const manifestJson = await manifestRes.json();
  expect(manifestJson.short_name).toBe('Mogesca');
  expect(manifestJson.display).toBe('standalone');

  const swRes = await page.request.get('/sw.js');
  expect(swRes.status()).toBe(200);

  const robotsRes = await page.request.get('/robots.txt');
  expect(robotsRes.status()).toBe(200);

  const sitemapRes = await page.request.get('/sitemap.xml');
  expect(sitemapRes.status()).toBe(200);
});

test('seguranca de APIs sem autenticacao e webhook Asaas invalido', async ({ request }) => {
  const backupRes = await request.get('/api/backups/inexistente');
  expect(backupRes.status()).toBe(401);

  const reportRes = await request.get('/api/reports/monthly');
  expect(reportRes.status()).toBe(401);

  const assistantRes = await request.post('/api/assistant', {
    data: { question: 'Quem trabalha hoje?' },
  });
  expect(assistantRes.status()).toBe(401);

  const webhookRes = await request.post('/api/webhooks/asaas', {
    headers: { 'asaas-access-token': 'token-invalido' },
    data: { event: 'PAYMENT_CONFIRMED' },
  });
  expect(webhookRes.status()).toBe(401);
});

test('RBAC: supervisora bloqueada do backoffice, admin autorizado', async ({ page }) => {
  await login(page, 'supervisora@local', 'super123');
  await page.goto('/backoffice');
  await expect(page).toHaveURL(/dashboard\?error=forbidden/);

  // Supervisora acessa portal do colaborador e cenarios
  await page.goto('/minha-escala');
  await expect(page.getByRole('heading', { name: 'Portal do colaborador' })).toBeVisible();

  await page.goto('/cenarios');
  await expect(page.getByRole('heading', { name: 'Simulador de cenários' })).toBeVisible();
});

test('admin acessa backoffice SaaS e visoes responsivas sem overflow horizontal', async ({ page }) => {
  await login(page, 'admin@local', 'admin123');
  await page.goto('/backoffice');
  await expect(page.getByRole('heading', { name: 'Backoffice SaaS Mogesca' })).toBeVisible();

  for (const vp of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(vp);
    await page.goto('/dashboard');
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(hasOverflow, `Overflow horizontal detectado em ${vp.width}x${vp.height}`).toBe(false);
  }
});

test('todas as paginas autenticadas carregam com HTTP 200 e sem erro de runtime', async ({ page }) => {
  await login(page, 'admin@local', 'admin123');
  const routes = [
    '/dashboard',
    '/unidades',
    '/funcionarias',
    '/funcionamento',
    '/regras',
    '/cobertura',
    '/disponibilidade',
    '/jornadas',
    '/escalas',
    '/escalas/gerar',
    '/cenarios',
    '/equilibrio',
    '/trocas',
    '/assistente',
    '/assinatura',
    '/minha-escala',
    '/relatorios',
    '/historico',
    '/configuracoes',
    '/usuarios',
    '/backoffice',
  ];

  for (const route of routes) {
    const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
    if (res) {
      expect(res.status(), `Rota ${route} retornou status inesperado`).toBe(200);
    }
    await expect(page.locator('#main-content')).toBeVisible();
    await expect(page.getByText('Application error')).toHaveCount(0);
    await expect(page.getByText('Não foi possível concluir esta ação')).toHaveCount(0);
  }
});

test('cadastro exige confirmacao de e-mail antes de liberar login', async ({ page }) => {
  const uniqueEmail = `qa.${Date.now()}@mogesca.test`;
  await page.goto('/cadastro');
  await page.fill('input[name="companyName"]', 'Sorveteria QA Email');
  await page.fill('input[name="name"]', 'Maria QA');
  await page.fill('input[name="email"]', uniqueEmail);
  await page.fill('input[name="password"]', 'senha123');
  await page.locator('form button[type="submit"]').click();

  await expect(page).toHaveURL(/\/cadastro\?pending=1/);
  await expect(page.getByText('Confirme seu e-mail para ativar a conta')).toBeVisible();

  // Tentar logar antes de confirmar deve bloquear
  await page.goto('/login');
  await page.fill('input[name="email"]', uniqueEmail);
  await page.fill('input[name="password"]', 'senha123');
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/error=unverified/);
  await expect(page.getByText('Confirme seu e-mail antes de entrar')).toBeVisible();

  // Reenviar e confirmar pelo link
  await page.getByRole('button', { name: /Reenviar link/i }).click();
  await expect(page).toHaveURL(/\/cadastro\?pending=1/);
  await page.getByRole('button', { name: /Confirmar meu e-mail agora/i }).click();
  await expect(page).toHaveURL(/\/confirmar-email\?token=/);
  await expect(page.getByText('E-mail confirmado com sucesso!')).toBeVisible();

  // Agora login funciona normalmente
  await login(page, uniqueEmail, 'senha123');
  await expect(page).toHaveURL(/\/dashboard/);
});

test('home publica e responsiva sem overflow horizontal em mobile, tablet e desktop', async ({ page }) => {
  const viewports = [
    { width: 320, height: 568 },
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
    { width: 1440, height: 900 },
  ];

  for (const vp of viewports) {
    await page.setViewportSize(vp);
    await page.goto('/');
    await expect(page.getByText('Exemplo de Escala • Unidade Modelo')).toBeVisible();
    await expect(page.getByRole('link', { name: /Começar teste grátis/i })).toBeVisible();

    const overflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > document.documentElement.clientWidth;
    });
    expect(overflow, `Overflow horizontal detectado em ${vp.width}x${vp.height}`).toBe(false);
  }
});
