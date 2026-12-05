import { randomUUID } from 'node:crypto';
import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test';
import type {
  ChamadoGestor,
  Cliente,
  Contrato,
  DadosCliente,
  EvidenciasDoAtendimento,
  Politica,
  UsuarioCadastrado,
} from '../../src/app/core/api/modelos';
import { gotoAndWaitForHydration } from '../helpers/hydration';

const keycloak = 'http://localhost:8081';
const realm = keycloak + '/realms/flowsla';
const api = 'http://localhost:8080/api';
const admin = keycloak + '/admin/realms/flowsla';
const seedClient = 'flowsla-e2e-fixtures';
const fixturePassword = 'Flowsla-as-contas-de-teste-2026';

type Account = { username: string; password: string; sub?: string };
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH';

export function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Variável E2E ausente: ${name}`);
  return value;
}

export const companyAddress = {
  logradouro: 'Rua dos Testes',
  numero: '120',
  bairro: 'Centro',
  cidade: 'Fortaleza',
  uf: 'CE',
  cep: '60000000',
};

export const evidence = {
  name: 'evidencia-e2e.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR4nGNQSFhAU8QwasGoBaMWjFowasGoBaMWjFowasGoBaMWDBULAKVJgD1zyg4fAAAAAElFTkSuQmCC',
    'base64',
  ),
};

export const validity = (() => {
  const year = new Date().getUTCFullYear();
  return { inicioVigencia: `${year - 1}-01-01`, fimVigencia: `${year + 1}-12-31` };
})();

export function unique(label: string): string {
  return `${label} ${randomUUID().slice(0, 12)}`;
}

export async function login(page: Page, account: Account, role: 'gestor' | 'cliente' | 'tecnico') {
  await gotoAndWaitForHydration(page, '/login');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(new RegExp('localhost:8081/realms/flowsla/'));
  await page.locator('#username').fill(account.username);
  await page.locator('#password').fill(account.password);
  await page.locator('#kc-login').click();
  await expect(page).toHaveURL(new RegExp(`/app/${role}$`), { timeout: 30_000 });
}

export async function token(
  request: APIRequestContext,
  endpoint: string,
  client: string,
  account: Account,
): Promise<string> {
  const response = await request.post(endpoint + '/protocol/openid-connect/token', {
    form: {
      grant_type: 'password',
      client_id: client,
      username: account.username,
      password: account.password,
    },
  });
  expect(response.status(), 'obter token para preparar massa').toBe(200);
  return (await response.json()).access_token;
}

async function call<T>(
  request: APIRequestContext,
  baseUrl: string,
  path: string,
  bearer: string,
  method: Method = 'GET',
  data?: unknown,
): Promise<T> {
  const response = await request.fetch(baseUrl + path, {
    method,
    headers: { Authorization: `Bearer ${bearer}` },
    data,
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.body()).length ? response.json() : (undefined as T);
}

export class Fixtures {
  readonly manager = { username: 'gestor', password: required('KEYCLOAK_GESTOR_PASSWORD') };

  constructor(
    readonly request: APIRequestContext,
    readonly managerToken: string,
    private readonly adminToken: string,
  ) {}

  api<T>(path: string, method: Method = 'GET', data?: unknown, bearer = this.managerToken) {
    return call<T>(this.request, api, path, bearer, method, data);
  }

  token(account: Account) {
    return token(this.request, realm, seedClient, account);
  }

  async account(perfil: 'CLIENTE' | 'TECNICO', clienteId?: string) {
    const nome = unique(perfil === 'CLIENTE' ? 'Cliente E2E' : 'Técnico E2E');
    const username = `${randomUUID()}@e2e.flowsla.local`;
    const user = await this.api<UsuarioCadastrado>('/usuarios', 'POST', {
      nome,
      email: username,
      perfil,
      clienteId,
    });
    await call(this.request, admin, `/users/${user.sub}/reset-password`, this.adminToken, 'PUT', {
      type: 'password',
      value: fixturePassword,
      temporary: false,
    });
    await call(this.request, admin, `/users/${user.sub}`, this.adminToken, 'PUT', {
      requiredActions: [],
      emailVerified: true,
    });
    return { ...user, username, password: fixturePassword };
  }

  async company(label = 'Empresa E2E') {
    const company = await this.api<Cliente>('/clientes', 'POST', {
      razaoSocial: unique(label),
      emailContato: `${randomUUID()}@example.com`,
      endereco: companyAddress,
    } satisfies DadosCliente);
    const policy = await this.api<Politica>('/politicas', 'POST', {
      nome: unique('Política E2E'),
      prioridadePadrao: 'NORMAL',
      prazos: {
        alta: { resposta: 120, campo: 240, resolucao: 480 },
        normal: { resposta: 240, campo: 480, resolucao: 960 },
      },
    });
    const contract = await this.api<Contrato>('/contratos', 'POST', {
      clienteId: company.id,
      codigo: unique('CT-E2E'),
      ...validity,
    });
    await this.api(`/contratos/${contract.id}/politica`, 'PUT', { politicaId: policy.id });
    return { company, contract, client: await this.account('CLIENTE', company.id) };
  }

  open(contract: Contrato, bearer: string) {
    return this.api<ChamadoGestor>(
      '/chamados',
      'POST',
      {
        contratoId: contract.id,
        titulo: unique('Impressora E2E'),
        descricao: 'A impressora parou durante o atendimento.',
        local: 'Recepção',
      },
      bearer,
    );
  }

  async resolve(ticket: ChamadoGestor, technician: Account & { sub: string }) {
    const path = `/chamados/${ticket.id}`;
    await this.api(path + '/prioridade', 'PUT', { prioridade: 'ALTA' });
    const positioned = await this.api<ChamadoGestor>(path + '/posicionamento', 'POST', {
      texto: 'Vamos verificar o equipamento na recepção.',
    });
    await this.api(path + '/atribuicao', 'POST', {
      tecnicoSub: technician.sub,
      version: positioned.version,
    });
    const bearer = await this.token(technician);
    await this.api(path + '/atendimento/inicio', 'POST', undefined, bearer);
    await this.api(
      path + '/atendimento/descricao',
      'PUT',
      {
        descricao: 'Impressora revisada e teste de impressão executado.',
      },
      bearer,
    );
    const upload = await this.request.post(api + path + '/evidencias', {
      headers: { Authorization: `Bearer ${bearer}` },
      multipart: { arquivo: evidence },
    });
    expect(upload.status(), await upload.text()).toBe(202);
    await this.waitForEvidence(ticket.id);
    return this.api<ChamadoGestor>(path + '/atendimento/conclusao', 'POST', undefined, bearer);
  }

  async waitForEvidence(id: string) {
    await expect
      .poll(
        async () => {
          const groups = await this.api<EvidenciasDoAtendimento[]>(`/chamados/${id}/evidencias`);
          return groups.flatMap((group) => group.evidencias.map((item) => item.estado));
        },
        { timeout: 25_000 },
      )
      .toContain('DISPONIVEL');
  }
}

export const test = base.extend<{ fixtures: Fixtures }>({
  fixtures: async ({ request }, use) => {
    const adminToken = await token(request, keycloak + '/realms/master', 'admin-cli', {
      username: required('KEYCLOAK_ADMIN_USER'),
      password: required('KEYCLOAK_ADMIN_PASSWORD'),
    });
    type ClientRepresentation = {
      clientId: string;
      protocolMappers: {
        name: string;
        protocol: string;
        protocolMapper: string;
        config: Record<string, string>;
      }[];
    };
    const existing = await call<ClientRepresentation[]>(
      request,
      admin,
      `/clients?clientId=${seedClient}`,
      adminToken,
    );
    // Um worker usa a mesma credencial de preparação. As entidades de negócio são únicas por teste.
    if (!existing.length) {
      const [frontend] = await call<ClientRepresentation[]>(
        request,
        admin,
        '/clients?clientId=flowsla-frontend',
        adminToken,
      );
      await call(request, admin, '/clients', adminToken, 'POST', {
        clientId: seedClient,
        protocol: 'openid-connect',
        publicClient: true,
        enabled: true,
        standardFlowEnabled: false,
        directAccessGrantsEnabled: true,
        protocolMappers: frontend.protocolMappers.map(
          ({ name, protocol, protocolMapper, config }) => ({
            name,
            protocol,
            protocolMapper,
            config,
          }),
        ),
      });
    }
    const managerToken = await token(request, realm, seedClient, {
      username: 'gestor',
      password: required('KEYCLOAK_GESTOR_PASSWORD'),
    });
    await use(new Fixtures(request, managerToken, adminToken));
  },
});

export { expect };
