import { readFile } from 'node:fs/promises';
import type { Page, Response } from '@playwright/test';
import type {
  ChamadoGestor,
  Contrato,
  Pagina,
  Politica,
  RelatorioSla,
  UsuarioResumo,
} from '../../src/app/core/api/modelos';
import type { PaginaNotificacoes } from '../../src/app/core/api/notificacoes.api';
import { environment } from '../../src/environments/environment';
import { gotoAndWaitForHydration } from '../helpers/hydration';
import { companyAddress, evidence, expect, login, test, unique, validity } from './fixtures';

const critical = { tag: '@critico' };

async function responseTo(page: Page, path: string, method: string, status: number) {
  const response = await page.waitForResponse(
    (r) => new URL(r.url()).pathname === path && r.request().method() === method,
  );
  expect(response.status(), `${method} ${path}`).toBe(status);
  return response;
}

function createdResourceId(response: Response, collectionPath: string) {
  const location = response.headers()['location'] ?? '';
  expect(location).toMatch(new RegExp(`^${collectionPath}/[0-9a-f-]+$`));
  return location.slice(collectionPath.length + 1);
}

async function triage(page: Page, ticketId: string, position: string) {
  await gotoAndWaitForHydration(page, `/app/gestor/chamados/${ticketId}`);
  await page
    .getByRole('group', { name: 'Prioridade definitiva' })
    .getByText('Alta', { exact: true })
    .click();
  await page.getByLabel(/Primeiro posicionamento/).fill(position);
  await page.getByRole('button', { name: 'Confirmar triagem' }).click();
  const saved = responseTo(page, `/api/chamados/${ticketId}/posicionamento`, 'POST', 200);
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar e enviar' }).click();
  await saved;
  await expect(
    page.getByRole('heading', { name: 'Primeiro posicionamento', exact: true, level: 2 }),
  ).toBeVisible();
}

async function assign(page: Page, ticketId: string, technician: { id: string }) {
  await page.getByRole('button', { name: 'Atribuir técnico' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Técnico responsável').selectOption(technician.id);
  const saved = responseTo(page, `/api/chamados/${ticketId}/atribuicao`, 'POST', 200);
  await dialog.getByRole('button', { name: 'Confirmar atribuição' }).click();
  await saved;
}

test('Acesso pelo Keycloak e saída do portal do gestor', critical, async ({ page, fixtures }) => {
  await login(page, fixtures.manager, 'gestor');
  const menu = page.getByRole('button', { name: 'Menu de Gestor Inicial' });
  await expect(menu).toBeVisible();
  await menu.click();
  await page.getByRole('menuitem', { name: 'Sair' }).click();
  await expect(page).toHaveURL(/\/login\?estado=saida$/);
  await page.goto('/app/gestor');
  await expect(page).toHaveURL(/localhost:8081\/realms\/flowsla\/.*auth/);
  await expect(page.locator('#username')).toBeVisible();
});

test('Cadastros de empresa, política e contrato persistem com vínculo', async ({
  page,
  fixtures,
}) => {
  const company = unique('Empresa cadastrada E2E');
  const policy = unique('Política cadastrada E2E');
  const contract = unique('CT-E2E');
  await login(page, fixtures.manager, 'gestor');
  await gotoAndWaitForHydration(page, '/app/gestor/empresas/nova');
  await page.getByLabel('Razão social').fill(company);
  await page.getByLabel('E-mail de contato').fill('cadastro@e2e.flowsla.local');
  await page.getByLabel('Rua ou avenida').fill(companyAddress.logradouro);
  await page.getByLabel('Número', { exact: true }).fill(companyAddress.numero);
  await page.getByLabel('Bairro').fill(companyAddress.bairro);
  await page.getByLabel('Cidade').fill(companyAddress.cidade);
  await page.getByLabel('UF', { exact: true }).fill(companyAddress.uf);
  await page.getByLabel('CEP', { exact: true }).fill(companyAddress.cep);
  await page.getByRole('button', { name: 'Concluir cadastro' }).click();
  await expect(page.getByRole('heading', { name: 'Empresa cadastrada' })).toBeVisible();

  await gotoAndWaitForHydration(page, '/app/gestor/politicas/editar');
  await page.getByLabel('Política', { exact: true }).selectOption({ label: '+ Nova política' });
  await page.getByLabel('Nome da política').fill(policy);
  await page.getByRole('button', { name: 'Revisar e salvar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Criar política' }).click();
  await expect(page.getByRole('status').filter({ hasText: policy })).toBeVisible();

  await gotoAndWaitForHydration(page, '/app/gestor/contratos/nova');
  await page.getByLabel('Código do contrato').fill(contract);
  await page.getByLabel('Empresa', { exact: true }).selectOption({ label: company });
  await page.getByLabel('Data de início').fill(validity.inicioVigencia);
  await page.getByLabel('Data de fim').fill(validity.fimVigencia);
  await page.getByLabel('Política vinculada').selectOption({ label: `${policy} · v1` });
  await page.getByRole('button', { name: 'Revisar cadastro' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar cadastro' }).click();
  await expect(page.getByRole('heading', { name: 'Contrato cadastrado' })).toBeVisible();
  await page.getByRole('link', { name: 'Ver contratos' }).click();
  await page.getByLabel('Buscar contrato').fill(contract);
  const row = page.getByRole('row').filter({ hasText: contract });
  await expect(row).toContainText(company);
  await expect(row).toContainText(policy);
  const policies = await fixtures.api<Pagina<Politica>>('/politicas?size=100');
  const contracts = await fixtures.api<Pagina<Contrato>>('/contratos?size=100');
  expect(contracts.content.find((item) => item.codigo === contract)?.politicaId).toBe(
    policies.content.find((item) => item.nome === policy)!.id,
  );
});

test('Gestor cadastra e inativa um técnico', async ({ page, fixtures }) => {
  const name = unique('Novo técnico E2E');
  const email = `${name.split(' ').at(-1)}@e2e.flowsla.local`;
  await login(page, fixtures.manager, 'gestor');
  await gotoAndWaitForHydration(page, '/app/gestor/usuarios/novo');
  await page.getByLabel('Nome completo').fill(name);
  await page.getByLabel('E-mail', { exact: true }).fill(email);
  await page.getByLabel('Perfil de acesso').selectOption({ label: 'Técnico' });
  const created = responseTo(page, '/api/usuarios', 'POST', 201);
  await page.getByRole('button', { name: 'Cadastrar usuário' }).click();
  const userId = createdResourceId(await created, '/api/usuarios');

  await gotoAndWaitForHydration(page, '/app/gestor/usuarios');
  await page.getByLabel('Buscar usuário').fill(email);
  await page.getByRole('button', { name: 'Inativar ' + name, exact: true }).click();
  const disabled = responseTo(page, `/api/usuarios/${userId}/inativacao`, 'POST', 204);
  await page.getByRole('dialog').getByRole('button', { name: 'Inativar', exact: true }).click();
  await disabled;
  await page.reload();
  await page.getByLabel('Buscar usuário').fill(email);
  await expect(page.getByRole('row').filter({ hasText: email })).toContainText('Inativo');
  const users = await fixtures.api<Pagina<UsuarioResumo>>('/usuarios?size=100');
  expect(users.content).toContainEqual(expect.objectContaining({ id: userId, ativo: false }));
});

test(
  'Chamado percorre abertura, triagem, atendimento com evidência e validação',
  critical,
  async ({ page, browser, fixtures }) => {
    const { contract, client } = await fixtures.company();
    const technician = await fixtures.account('TECNICO');
    const clientPage = await browser.newPage({
      baseURL: process.env['PLAYWRIGHT_TEST_BASE_URL'] ?? 'http://localhost:4200',
    });
    const technicianPage = await browser.newPage({
      baseURL: process.env['PLAYWRIGHT_TEST_BASE_URL'] ?? 'http://localhost:4200',
    });
    try {
      await login(clientPage, client, 'cliente');
      await gotoAndWaitForHydration(clientPage, '/app/cliente/novo-chamado');
      const title = unique('Impressora E2E');
      await clientPage.getByLabel('Contrato', { exact: true }).selectOption(contract.id);
      await clientPage.getByLabel('Título do chamado').fill(title);
      await clientPage
        .getByLabel('Descrição do problema')
        .fill('A impressora não liga desde a abertura da recepção.');
      await clientPage.getByLabel('Local do atendimento').fill('Recepção');
      const opened = responseTo(clientPage, '/api/chamados', 'POST', 201);
      await clientPage.getByRole('button', { name: 'Enviar solicitação' }).click();
      const ticketId = createdResourceId(await opened, '/api/chamados');
      await login(page, fixtures.manager, 'gestor');
      const position = 'O técnico vai verificar a alimentação da impressora.';
      await triage(page, ticketId, position);
      await assign(page, ticketId, technician);
      const path = `/chamados/${ticketId}`;
      expect(await fixtures.api(path)).toMatchObject({
        titulo: title,
        estado: 'ATRIBUIDO',
        prioridade: 'ALTA',
        posicionamento: position,
        tecnicoSub: technician.sub,
      });

      await login(technicianPage, technician, 'tecnico');
      await gotoAndWaitForHydration(technicianPage, '/app/tecnico' + path);
      await technicianPage.getByRole('button', { name: 'Iniciar atendimento' }).click();
      const description = 'Cabo de energia substituído e impressão de teste concluída.';
      await technicianPage.getByLabel('Descrição técnica do atendimento').fill(description);
      const saved = responseTo(
        technicianPage,
        '/api' + path + '/atendimento/descricao',
        'PUT',
        200,
      );
      await technicianPage.getByRole('button', { name: 'Salvar descrição' }).click();
      await saved;
      const uploaded = responseTo(technicianPage, '/api' + path + '/evidencias', 'POST', 202);
      await technicianPage.locator('input[type="file"]').last().setInputFiles(evidence);
      await uploaded;
      await fixtures.waitForEvidence(ticketId);
      await technicianPage.getByRole('button', { name: 'Concluir atendimento' }).click();
      const finished = responseTo(
        technicianPage,
        '/api' + path + '/atendimento/conclusao',
        'POST',
        200,
      );
      await technicianPage
        .getByRole('dialog')
        .getByRole('button', { name: 'Confirmar conclusão' })
        .click();
      await finished;

      await gotoAndWaitForHydration(clientPage, '/app/cliente' + path);
      await expect(clientPage.getByText(description, { exact: true }).first()).toBeVisible();
      await expect(
        clientPage.getByRole('img', { name: 'Evidência ' + evidence.name }),
      ).toBeVisible();
      await clientPage.getByRole('button', { name: 'Confirmar resolução' }).click();
      await clientPage
        .getByRole('dialog')
        .getByRole('button', { name: 'Confirmar resolução' })
        .click();
      await expect
        .poll(() => fixtures.api<ChamadoGestor>(path))
        .toMatchObject({ estado: 'ENCERRADO' });
    } finally {
      await clientPage.close();
      await technicianPage.close();
    }
  },
);

test(
  'Posicionamento entrega e-mail e atribuição gera notificação lida ao abrir',
  critical,
  async ({ page, browser, fixtures }) => {
    const { company, contract, client } = await fixtures.company();
    const technician = await fixtures.account('TECNICO');
    const ticket = await fixtures.open(contract, await fixtures.token(client));
    await login(page, fixtures.manager, 'gestor');
    const position = unique('A equipe verificará a impressora na recepção');
    await triage(page, ticket.id, position);

    await expect
      .poll(
        async () => {
          const response = await fixtures.request.get('http://localhost:8025/api/v1/search', {
            params: { query: 'to:' + company.emailContato },
          });
          expect(response.ok()).toBe(true);
          const { messages } = (await response.json()) as {
            messages?: { ID: string; Subject: string }[];
          };
          const message = messages?.find((item) =>
            item.Subject.includes('Primeiro posicionamento'),
          );
          if (!message) return '';
          const detail = await fixtures.request.get(
            `http://localhost:8025/api/v1/message/${message.ID}`,
          );
          expect(detail.ok()).toBe(true);
          return (await detail.json()).Text;
        },
        { timeout: 25_000 },
      )
      .toContain(position);

    await assign(page, ticket.id, technician);
    const bearer = await fixtures.token(technician);
    await expect
      .poll(
        async () => {
          const response = await fixtures.request.get(
            `${environment.notificacoesUrl}/notificacoes`,
            {
              headers: { Authorization: `Bearer ${bearer}` },
            },
          );
          expect(response.ok()).toBe(true);
          const { itens } = (await response.json()) as PaginaNotificacoes;
          return itens.some(
            (item) => item.chamadoId === ticket.id && item.tipo === 'ATRIBUICAO' && !item.lidaEm,
          );
        },
        { timeout: 25_000, message: 'O MS deve entregar a atribuição ao técnico' },
      )
      .toBe(true);
    const technicianPage = await browser.newPage({
      baseURL: process.env['PLAYWRIGHT_TEST_BASE_URL'] ?? 'http://localhost:4200',
    });
    try {
      await login(technicianPage, technician, 'tecnico');
      const bell = technicianPage.getByRole('button', { name: /^Notificações,/ });
      const panel = technicianPage.getByRole('region', { name: 'Notificações', exact: true });
      await expect(bell).toHaveAccessibleName('Notificações, 1 não lida');
      await bell.click();
      const link = panel.getByRole('link', {
        name: new RegExp(`Abrir chamado #${ticket.numero}: .*\\. Não lida$`),
      });
      await expect(link).toBeVisible();
      const markedRead = technicianPage.waitForResponse(
        (r) => new URL(r.url()).pathname.endsWith('/lida') && r.request().method() === 'PATCH',
      );
      await link.click();
      expect((await markedRead).status()).toBe(204);
      await expect(technicianPage).toHaveURL(
        new RegExp('/app/tecnico/chamados/' + ticket.id + '$'),
      );
      await expect(bell).toHaveAccessibleName('Notificações, nenhuma não lida');
      await technicianPage.reload();
      await expect(bell).toHaveAccessibleName('Notificações, nenhuma não lida');
      await bell.click();
      await expect(
        panel.getByRole('link', {
          name: new RegExp(`Abrir chamado #${ticket.numero}: .*\\. Lida$`),
        }),
      ).toBeVisible();
    } finally {
      await technicianPage.close();
    }
  },
);

test('Cliente reabre chamado resolvido e consulta a justificativa no histórico', async ({
  page,
  fixtures,
}) => {
  const { contract, client } = await fixtures.company();
  const technician = await fixtures.account('TECNICO');
  const ticket = await fixtures.open(contract, await fixtures.token(client));
  await fixtures.resolve(ticket, technician);
  const path = `/chamados/${ticket.id}`;
  await login(page, client, 'cliente');
  await gotoAndWaitForHydration(page, '/app/cliente' + path);
  await page.getByRole('button', { name: 'Solicitar reabertura' }).click();
  const dialog = page.getByRole('dialog');
  const reason = 'A impressora voltou a parar após a primeira impressão.';
  await dialog.getByLabel('Justificativa da reabertura').fill(reason);
  const reopened = responseTo(page, '/api' + path + '/reabertura', 'POST', 200);
  await dialog.getByRole('button', { name: 'Enviar justificativa' }).click();
  await reopened;
  await page.reload();
  await expect(page.getByText('Chamado reaberto', { exact: true })).toBeVisible();
  await expect(page.getByText(reason, { exact: true })).toBeVisible();
  expect(await fixtures.api(path)).toMatchObject({
    estado: 'ATRIBUIDO',
    tecnicoSub: technician.sub,
  });
});

test('Gestor cancela chamado elegível e o estado persiste', async ({ page, fixtures }) => {
  const { contract, client } = await fixtures.company();
  const ticket = await fixtures.open(contract, await fixtures.token(client));
  const path = `/chamados/${ticket.id}`;
  await login(page, fixtures.manager, 'gestor');
  await gotoAndWaitForHydration(page, '/app/gestor' + path);
  await page.getByRole('button', { name: 'Cancelar chamado' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/Motivo/).fill('Chamado duplicado para a mesma impressora.');
  const cancelled = responseTo(page, '/api' + path + '/cancelamento', 'POST', 200);
  await dialog.getByRole('button', { name: 'Confirmar cancelamento' }).click();
  await cancelled;
  await page.reload();
  await expect(page.getByText('Cancelado', { exact: true }).first()).toBeVisible();
  expect(await fixtures.api(path)).toMatchObject({ estado: 'CANCELADO' });
});

test('Relatório de SLA filtra apurações reais e baixa CSV correspondente', async ({
  page,
  fixtures,
}, info) => {
  const first = await fixtures.company('Empresa Alfa E2E');
  const second = await fixtures.company('Empresa Beta E2E');
  const technician = await fixtures.account('TECNICO');
  for (const { contract, client } of [first, second]) {
    const bearer = await fixtures.token(client);
    const ticket = await fixtures.open(contract, bearer);
    const resolved = await fixtures.resolve(ticket, technician);
    const current = await fixtures.api<ChamadoGestor>(
      `/chamados/${resolved.id}`,
      'GET',
      undefined,
      bearer,
    );
    await fixtures.api(
      `/chamados/${resolved.id}/validacao`,
      'POST',
      { version: current.version },
      bearer,
    );
  }

  await login(page, fixtures.manager, 'gestor');
  await gotoAndWaitForHydration(page, '/app/gestor/relatorios');
  const period = page.getByLabel('Período');
  const currentMonth = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Fortaleza',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
  const [year, month] = currentMonth.split('-').map(Number);
  const previousMonth = new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 7);
  await expect(period).toHaveValue(currentMonth);
  await period.selectOption(previousMonth);
  const clientFilter = page.getByLabel('Cliente', { exact: true });
  await clientFilter.selectOption(first.company.id);
  await expect(page.getByText(/Nenhum chamado encontrado/)).toBeVisible();
  await clientFilter.selectOption('');
  await period.selectOption(currentMonth);
  const clients = page.getByRole('region', { name: 'Por cliente', exact: true });
  await expect(clients.getByRole('rowheader', { name: first.company.razaoSocial })).toBeVisible();
  await expect(clients.getByRole('rowheader', { name: second.company.razaoSocial })).toBeVisible();

  const filtered = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      response.request().method() === 'GET' &&
      url.pathname === '/api/relatorios/sla' &&
      url.searchParams.get('clienteId') === first.company.id
    );
  });
  await clientFilter.selectOption(first.company.id);
  const response = await filtered;
  expect(response.status()).toBe(200);
  const filters = new URL(response.url());
  expect(filters.searchParams.get('inicio')).toMatch(new RegExp(`^${currentMonth}-01T`));
  const report = await fixtures.api<RelatorioSla>(`/relatorios/sla${filters.search}`);
  expect(report.porCliente.map((group) => group.clienteId)).toEqual([first.company.id]);
  const indicators = page.getByRole('region', { name: 'Indicadores do relatório' });
  const assessed = indicators.locator('dl').filter({ hasText: 'Chamados apurados' });
  await expect(assessed.locator('dd').getByText('1', { exact: true })).toBeVisible();
  await expect(clients.getByRole('rowheader', { name: second.company.razaoSocial })).toHaveCount(0);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar CSV' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const file = info.outputPath(download.suggestedFilename());
  await download.saveAs(file);
  const csv = await readFile(file, 'utf8');
  const rows = csv.split(/\r?\n/).filter((row) => row.startsWith('cliente;'));
  expect(rows).toEqual(
    report.porCliente[0].relogios.map(
      ({ tipo, metricas }) =>
        `cliente;${first.company.razaoSocial};${first.company.id};;;${tipo};${metricas.cumpridos};${metricas.violados};${metricas.percentual.toFixed(2).replace('.', ',')}`,
    ),
  );
  expect(csv).not.toContain(second.company.id);
});
