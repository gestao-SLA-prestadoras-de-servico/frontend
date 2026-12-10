import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuditoriaApi } from '@app/core/api/auditoria.api';
import { Pagina, RegistroAuditoria } from '@app/core/api/modelos';
import { UsuariosApi } from '@app/core/api/usuarios.api';
import { renderComponent } from '@testing/helpers';
import { ManagerAudit } from './manager-audit';
import { ManagerEvidenceMetadata } from './manager-evidence-metadata';

const registro = (n: number): RegistroAuditoria => ({
  id: `r${n}`,
  ocorridoEm: '2026-11-05T18:31:00Z',
  ator: { tipo: 'USUARIO', sub: 'sub-bruno', nome: 'Bruno Gestor', perfil: 'GESTOR' },
  operacao: 'REABERTURA',
  entidade: { tipo: 'CHAMADO', id: `c${n}`, rotulo: `#${1000 + n}` },
  chamado: { id: `c${n}`, numero: 1000 + n, titulo: 'Falha na climatização' },
  dados: { justificativa: 'Voltou a falhar', de: 'RESOLVIDO', para: 'ATRIBUIDO' },
});

const pagina = (
  n: number,
  total: number,
  number = 0,
  totalPages = 2,
): Pagina<RegistroAuditoria> => ({
  content: Array.from({ length: n }, (_, i) => registro(i + 1)),
  page: { size: 6, number, totalElements: total, totalPages },
});

async function setup(consultar: ReturnType<typeof vi.fn>) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: AuditoriaApi, useValue: { consultar } },
      {
        provide: UsuariosApi,
        useValue: {
          listar: () =>
            of([
              {
                id: 'u1',
                sub: 'sub-bruno',
                nome: 'Bruno Gestor',
                email: 'b@x.com',
                perfil: 'GESTOR',
                clienteId: null,
                ativo: true,
              },
            ]),
        },
      },
    ],
  });
  const rendered = await renderComponent(ManagerAudit);
  const settle = async () => {
    await rendered.fixture.whenStable();
    rendered.fixture.detectChanges();
    await rendered.fixture.whenStable();
  };
  await settle();
  return { ...rendered, settle };
}

function change(element: HTMLElement, selector: string, value: string) {
  const select = element.querySelector<HTMLSelectElement>(selector)!;
  select.value = value;
  select.dispatchEvent(new Event('change'));
}

describe('Trilha de auditoria', () => {
  it('mostra os registros da API, sem texto de demonstração', async () => {
    const consultar = vi.fn(() => of(pagina(2, 8)));
    const { element } = await setup(consultar);

    expect(element.querySelector('h1')?.textContent).toContain('Trilha de auditoria');
    expect(element.textContent).toContain('Registros somente para consulta');
    expect(element.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(element.querySelector('tbody')?.textContent).toContain('Bruno Gestor');
    expect(element.querySelector('tbody')?.textContent).toContain('#1001');
    expect(element.querySelector('[role=status]')?.textContent).toContain('1–6 de 8');
    expect(element.textContent?.toLowerCase()).not.toContain('demonstra');
    expect(element.textContent?.toLowerCase()).not.toContain('fictíc');
    // Últimos 30 dias por padrão, página 0 de 6 itens.
    expect(consultar).toHaveBeenCalledWith({ de: expect.any(String), entidade: undefined }, 0, 6);
  });

  it('filtra no servidor e volta para a primeira página', async () => {
    const consultar = vi.fn(() => of(pagina(2, 8)));
    const { element, settle } = await setup(consultar);

    change(element, '#audit-entity', 'EVIDENCIA');
    await settle();
    expect(consultar).toHaveBeenLastCalledWith(
      { de: expect.any(String), entidade: 'EVIDENCIA' },
      0,
      6,
    );

    change(element, '#audit-actor', 'SISTEMA');
    change(element, '#audit-period', 'all');
    await settle();
    expect(consultar).toHaveBeenLastCalledWith(
      { de: undefined, entidade: 'EVIDENCIA', atorTipo: 'SISTEMA' },
      0,
      6,
    );

    change(element, '#audit-actor', 'sub-bruno');
    await settle();
    expect(consultar).toHaveBeenLastCalledWith(
      { de: undefined, entidade: 'EVIDENCIA', ator: 'sub-bruno' },
      0,
      6,
    );
  });

  it('pede a próxima página ao servidor', async () => {
    const consultar = vi.fn((_f: unknown, page: number) => of(pagina(2, 8, page)));
    const { element, settle } = await setup(consultar);

    element.querySelector<HTMLButtonElement>('#audit-next')!.click();
    await settle();

    expect(consultar).toHaveBeenLastCalledWith(expect.anything(), 1, 6);
    expect(element.querySelector('[role=status]')?.textContent).toContain('7–8 de 8');
    expect(element.querySelector<HTMLButtonElement>('#audit-next')!.disabled).toBe(true);
  });

  it('mostra o estado vazio quando nada corresponde aos filtros', async () => {
    const { element } = await setup(vi.fn(() => of(pagina(0, 0, 0, 0))));
    expect(element.textContent).toContain('Nenhum registro encontrado');
    expect(element.querySelector('tbody')).toBeNull();
  });

  it('mostra o erro e consulta de novo ao tentar novamente', async () => {
    const consultar = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })))
      .mockReturnValue(of(pagina(1, 1, 0, 1)));
    const { element, settle } = await setup(consultar);

    expect(element.querySelector('[role=alert]')?.textContent).toContain(
      'Não foi possível carregar a trilha de auditoria',
    );
    element.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
    await settle();

    expect(element.querySelector('[role=alert]')).toBeNull();
    expect(element.querySelectorAll('tbody tr')).toHaveLength(1);
  });
});

describe('Metadados da evidência expurgada', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('mantém o identificador e os horários da evidência expurgada visíveis', async () => {
    const { element } = await renderComponent(ManagerEvidenceMetadata);
    expect(element.textContent).toContain('EV-4310');
    expect(element.textContent).toContain('EXPIRACAO_RETENCAO');
    expect(element.querySelector('time[datetime="2026-10-30T02:00:00-03:00"]')).not.toBeNull();
    expect(element.querySelector('img, a[download]')).toBeNull();
  });
});
