import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { renderComponent } from '@testing/helpers';
import { ManagerAudit } from './manager-audit';
import { ManagerEvidenceMetadata } from './manager-evidence-metadata';

describe('Auditoria demonstrativa', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('renderiza a trilha fictícia como consulta e permite filtrar as entidades', async () => {
    const { fixture, element } = await renderComponent(ManagerAudit);
    expect(element.querySelector('h1')?.textContent).toContain('Trilha de auditoria');
    expect(element.textContent).toContain('Registros somente para consulta');
    const filter = element.querySelector<HTMLSelectElement>('#audit-entity')!;
    const before = element.querySelector('tbody')?.textContent;
    filter.selectedIndex = 1;
    filter.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(element.querySelector('tbody')?.textContent).not.toEqual(before);
  });

  it('mantém o identificador e os horários da evidência expurgada visíveis', async () => {
    const { element } = await renderComponent(ManagerEvidenceMetadata);
    expect(element.textContent).toContain('EV-4310');
    expect(element.textContent).toContain('EXPIRACAO_RETENCAO');
    expect(element.querySelector('time[datetime="2026-10-30T02:00:00-03:00"]')).not.toBeNull();
    expect(element.querySelector('img, a[download]')).toBeNull();
  });
});
