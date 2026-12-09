import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { resetTestEnvironment, stubDialogElement } from '@testing/helpers';
import { TechnicianEvidence } from '../technician-data';
import { TechnicianEvidencePanel } from './technician-evidence';

describe('TechnicianEvidence', () => {
  it('mostra a rejeição de um PDF e não envia a evidência', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(TechnicianEvidencePanel);
    fixture.componentRef.setInput('ticketId', 't1');
    fixture.componentRef.setInput('items', []);
    fixture.componentRef.setInput('editable', true);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const input = element.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(['conteúdo inválido'], 'laudo.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(element.textContent).toContain('laudo.pdf');
    expect(element.textContent).toMatch(/JPG|JPEG/);
    const http = TestBed.inject(HttpTestingController);
    http.expectNone((request) => request.method === 'POST');
    http.verify();
  });
});

describe('Envio e prévia de evidências', () => {
  let http: HttpTestingController;

  function render(items: readonly TechnicianEvidence[] = [], editable = true) {
    const fixture = TestBed.createComponent(TechnicianEvidencePanel);
    fixture.componentRef.setInput('ticketId', 't1');
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('editable', editable);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  function dropFiles(zone: HTMLElement, files: File[]) {
    const event = Object.assign(new Event('drop', { cancelable: true }), {
      dataTransfer: { files },
    });
    zone.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  }

  beforeEach(() => {
    stubDialogElement();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    resetTestEnvironment();
  });

  it('ignora novos arquivos durante o envio e continua o lote quando uma imagem falha', () => {
    const { fixture, element } = render();
    const changed = vi.fn();
    fixture.componentInstance.changed.subscribe(changed);
    const zone = element.querySelector<HTMLElement>('[aria-label^="Área para arrastar"]')!;
    const first = new File(['a'], 'frente.jpg', { type: 'image/jpeg' });
    const second = new File(['b'], 'lado.png', { type: 'image/png' });
    const third = new File(['c'], 'traseira.webp', { type: 'image/webp' });
    const invalid = new File(['d'], 'laudo.pdf', { type: 'application/pdf' });

    const drag = Object.assign(new Event('dragover', { cancelable: true }), {
      dataTransfer: { dropEffect: 'none' },
    });
    zone.dispatchEvent(drag);
    expect(drag.defaultPrevented).toBe(true);
    expect(drag.dataTransfer.dropEffect).toBe('copy');

    dropFiles(zone, [first, second, third, invalid]);
    fixture.detectChanges();
    expect(element.textContent).toContain('Enviando 3 imagens');
    expect(element.querySelector<HTMLButtonElement>('button[disabled]')).not.toBeNull();
    const uploads = http.match(
      (req) => req.method === 'POST' && req.url.endsWith('/chamados/t1/evidencias'),
    );
    expect(uploads.map(({ request }) => request.body.get('arquivo'))).toEqual([first, second]);

    dropFiles(zone, [first]);
    http.expectNone((req) => req.method === 'POST');
    uploads[1].flush(
      { codigo: 'IMAGEM_INVALIDA' },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    const next = http.expectOne(
      (req) => req.method === 'POST' && req.url.endsWith('/chamados/t1/evidencias'),
    );
    expect(next.request.body.get('arquivo')).toEqual(third);
    expect(changed).not.toHaveBeenCalled();
    uploads[0].flush({ id: 'ea', estado: 'RECEBIDA' });
    next.flush({ id: 'ec', estado: 'RECEBIDA' });
    fixture.detectChanges();

    expect(changed).toHaveBeenCalledOnce();
    expect(element.querySelector('[role="status"]')?.textContent).toContain('2 imagens enviadas');
    const alert = element.querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain('laudo.pdf');
    expect(alert).toContain('lado.png: A imagem está corrompida.');
    expect(element.querySelector('button[disabled]')).toBeNull();
  });

  it.each([
    { ok: true, feedback: '1 imagem enviada' },
    { ok: false, feedback: 'Nenhuma imagem foi enviada.' },
  ])('informa o resultado de um único envio ($ok)', ({ ok, feedback }) => {
    const { fixture, element } = render();
    const zone = element.querySelector<HTMLElement>('[aria-label^="Área para arrastar"]')!;
    dropFiles(zone, []);
    http.expectNone((req) => req.method === 'POST');
    dropFiles(zone, [new File(['a'], 'foto.jpg', { type: 'image/jpeg' })]);
    fixture.detectChanges();
    expect(element.textContent).toContain('Enviando 1 imagem');
    const request = http.expectOne((req) => req.method === 'POST');
    if (ok) request.flush({ id: 'ev1', estado: 'RECEBIDA' });
    else request.flush({}, { status: 500, statusText: 'Internal Server Error' });
    fixture.detectChanges();
    expect(element.querySelector('[role="status"]')?.textContent).toContain(feedback);
  });

  it('abre o seletor pelo teclado e encaminha a ação de câmera ao campo correto', () => {
    const { element } = render();
    const camera = element.querySelector<HTMLInputElement>('input[capture]')!;
    const picker = element.querySelector<HTMLInputElement>('input[type="file"]:not([capture])')!;
    const cameraClick = vi.spyOn(camera, 'click').mockImplementation(() => undefined);
    const pickerClick = vi.spyOn(picker, 'click').mockImplementation(() => undefined);
    const zone = element.querySelector<HTMLElement>('[aria-label^="Área para arrastar"]')!;
    const cameraButton = [...zone.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Tirar foto'),
    )!;

    zone.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    cameraButton.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(pickerClick).not.toHaveBeenCalled();
    for (const key of ['Enter', ' ']) {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      zone.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    }
    expect(pickerClick).toHaveBeenCalledTimes(2);
    cameraButton.click();
    expect(cameraClick).toHaveBeenCalledOnce();
  });

  it('navega entre evidências em leitura e restaura o foco ao fechar a prévia', () => {
    const { fixture, element } = render(
      [
        {
          id: 'ev1',
          name: 'frente.jpg',
          sizeBytes: 200,
          state: 'RECEBIDA',
          recordedAt: '2026-12-01T12:00:00Z',
        },
        {
          id: 'ev2',
          name: 'lado.png',
          sizeBytes: 1_200_000,
          state: 'EXPURGADA',
          recordedAt: '2026-12-01T12:00:00Z',
        },
      ],
      false,
    );
    const trigger = element.querySelector<HTMLButtonElement>(
      'button[aria-label^="Ampliar frente.jpg"]',
    )!;
    const dialog = element.querySelector('dialog')!;
    expect(element.textContent).toContain('Somente leitura');
    expect(element.querySelector('input[type="file"]')).toBeNull();
    trigger.click();
    fixture.detectChanges();
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('1 KB');

    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();
    expect(dialog.querySelector('h3')?.textContent).toBe('lado.png');
    expect(dialog.textContent).toContain('1,2 MB');
    expect(dialog.textContent).toContain('Imagem expurgada');
    dialog.querySelector<HTMLButtonElement>('[aria-label="Próxima evidência"]')!.click();
    fixture.detectChanges();
    expect(dialog.querySelector('h3')?.textContent).toBe('frente.jpg');

    dialog.querySelector<HTMLButtonElement>('[aria-label="Fechar prévia"]')!.click();
    expect(dialog.open).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
});
