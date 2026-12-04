import { expect, test } from '@playwright/test';
import { environment } from '../src/environments/environment';
import { gotoAndWaitForHydration } from './helpers/hydration';

const { issuer, clientId } = environment.keycloak;
const authorizationEndpoint = `${issuer}/protocol/openid-connect/auth`;

test.beforeEach(async ({ page }) => {
  await page.route(`${issuer}/.well-known/openid-configuration`, (route) =>
    route.fulfill({
      json: {
        issuer,
        authorization_endpoint: authorizationEndpoint,
        token_endpoint: `${issuer}/protocol/openid-connect/token`,
      },
    }),
  );
});

test('starts the Keycloak login when the user activates Entrar with the keyboard', async ({
  page,
}) => {
  await page.route(`${authorizationEndpoint}?*`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>Keycloak</title>' }),
  );
  await gotoAndWaitForHydration(page, '/login');

  await expect(page).toHaveTitle('Entrar | FLOWSLA');
  await expect(page.getByRole('link', { name: 'FLOWSLA, voltar ao site' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Entrar na FLOWSLA' })).toBeFocused();
  await expect(page.getByRole('textbox')).toHaveCount(0);

  const origin = new URL(page.url()).origin;
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeEnabled();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeFocused();
  const authorization = page.waitForRequest((request) =>
    request.url().startsWith(`${authorizationEndpoint}?`),
  );
  await page.keyboard.press('Enter');
  const { searchParams } = new URL((await authorization).url());
  expect(searchParams.get('client_id')).toBe(clientId);
  expect(searchParams.get('redirect_uri')).toBe(`${origin}/app`);
  expect(searchParams.get('code_challenge_method')).toBe('S256');
});

test('shows the exit, expired session and missing access notices', async ({ page }) => {
  for (const [state, notice] of [
    ['saida', 'Você saiu da sua conta.'],
    ['expirou', 'Sua sessão expirou. Entre novamente para continuar.'],
    ['sem-acesso', 'Não encontramos um cadastro ativo para esta conta.'],
  ]) {
    await gotoAndWaitForHydration(page, `/login?estado=${state}`);
    await expect(page.getByRole('status')).toContainText(notice);
  }

  await gotoAndWaitForHydration(page, '/sessao-expirada');
  await expect(page).toHaveTitle('Sessão expirada | FLOWSLA');
  await expect(page.getByRole('heading', { name: 'Sessão expirada' })).toBeFocused();
  await page.getByRole('link', { name: 'Entrar novamente' }).click();
  await expect(page).toHaveURL(/\/login\?estado=expirou$/);
});

test('keeps the access routes usable at narrow and desktop widths', async ({ page }) => {
  for (const [path, action] of [
    ['/login', page.getByRole('button', { name: 'Entrar', exact: true })],
    ['/sessao-expirada', page.getByRole('link', { name: 'Entrar novamente' })],
  ] as const) {
    await gotoAndWaitForHydration(page, path);
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [768, 1024],
      [1024, 600],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(page.getByRole('heading')).toBeInViewport();
      await expect(action).toBeInViewport();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  }
});

test('prerenders the login and shows the JavaScript notice without hydration', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Entrar na FLOWSLA' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeDisabled();
    await expect(page.getByText('Ative o JavaScript para entrar na plataforma.')).toBeVisible();
  } finally {
    await context.close();
  }
});
