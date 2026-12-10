import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { EvidenceDownload, EvidenceImage } from './evidence-image';

const evidenceUrl = (id: string, variant: string) =>
  `${environment.apiUrl}/evidencias/${id}/conteudo?variante=${variant}`;

describe('Imagens de evidência', () => {
  let http: HttpTestingController;
  let createUrl: ReturnType<typeof vi.fn<typeof URL.createObjectURL>>;
  let revokeUrl: ReturnType<typeof vi.fn<typeof URL.revokeObjectURL>>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    createUrl = vi.fn<typeof URL.createObjectURL>();
    revokeUrl = vi.fn<typeof URL.revokeObjectURL>();
    vi.stubGlobal(
      'URL',
      class extends URL {
        static override createObjectURL = createUrl;
        static override revokeObjectURL = revokeUrl;
      },
    );
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('carrega a variante solicitada e revoga as URLs ao trocar e desmontar a imagem', async () => {
    createUrl.mockReturnValueOnce('blob:primeira').mockReturnValueOnce('blob:segunda');
    const fixture = TestBed.createComponent(EvidenceImage);
    const element: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('evidenceId', 'ev1');
    fixture.componentRef.setInput('alt', 'Foto da bomba');
    fixture.detectChanges();

    expect(element.querySelector('[aria-hidden="true"]')).not.toBeNull();
    const first = new Blob(['primeira imagem'], { type: 'image/webp' });
    http.expectOne({ method: 'GET', url: evidenceUrl('ev1', 'visualizacao') }).flush(first);
    await fixture.whenStable();
    expect(createUrl).toHaveBeenCalledWith(first);
    expect(element.querySelector('img')?.getAttribute('src')).toBe('blob:primeira');
    expect(element.querySelector('img')?.alt).toBe('Foto da bomba');

    fixture.componentRef.setInput('evidenceId', 'ev2');
    fixture.componentRef.setInput('variant', 'miniatura');
    fixture.detectChanges();
    const second = new Blob(['miniatura'], { type: 'image/png' });
    http.expectOne({ method: 'GET', url: evidenceUrl('ev2', 'miniatura') }).flush(second);
    await fixture.whenStable();

    expect(createUrl).toHaveBeenLastCalledWith(second);
    expect(element.querySelector('img')?.getAttribute('src')).toBe('blob:segunda');
    expect(revokeUrl.mock.calls).toEqual([['blob:primeira']]);
    fixture.destroy();
    expect(revokeUrl.mock.calls).toEqual([['blob:primeira'], ['blob:segunda']]);
  });

  it('exibe a mensagem de falha quando a prévia fica indisponível', async () => {
    const fixture = TestBed.createComponent(EvidenceImage);
    const element: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('evidenceId', 'ev1');
    fixture.componentRef.setInput('alt', 'Foto da bomba');
    fixture.detectChanges();
    http.expectOne({ method: 'GET', url: evidenceUrl('ev1', 'visualizacao') }).flush(null, {
      status: 404,
      statusText: 'Not Found',
    });

    await fixture.whenStable();
    expect(element.textContent).toContain('Não foi possível carregar a imagem.');
    expect(element.querySelector('img')).toBeNull();
    expect(createUrl).not.toHaveBeenCalled();
  });

  it('desativa o botão durante o download, usa o nome original e revoga a URL em seguida', async () => {
    createUrl.mockReturnValue('blob:original');
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(EvidenceDownload);
    const element: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('evidenceId', 'ev1');
    fixture.componentRef.setInput('fileName', 'foto-original.png');
    fixture.detectChanges();
    const button = element.querySelector('button')!;

    button.click();
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Baixando');
    const request = http.expectOne({ method: 'GET', url: evidenceUrl('ev1', 'original') });
    const original = new Blob(['original'], { type: 'image/png' });

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    request.flush(original);
    expect(createUrl).toHaveBeenCalledWith(original);
    expect(click).toHaveBeenCalledOnce();
    expect(click.mock.contexts[0]).toMatchObject({
      download: 'foto-original.png',
      href: 'blob:original',
    });
    expect(revokeUrl).not.toHaveBeenCalled();
    vi.runOnlyPendingTimers();
    expect(revokeUrl).toHaveBeenCalledWith('blob:original');
    vi.useRealTimers();

    fixture.detectChanges();
    expect(button.disabled).toBe(false);
  });

  it('sinaliza uma falha de download e limpa o alerta ao tentar de novo', () => {
    const fixture = TestBed.createComponent(EvidenceDownload);
    const element: HTMLElement = fixture.nativeElement;
    fixture.componentRef.setInput('evidenceId', 'ev1');
    fixture.componentRef.setInput('fileName', 'foto.png');
    fixture.detectChanges();
    const button = element.querySelector('button')!;

    button.click();
    http
      .expectOne(evidenceUrl('ev1', 'original'))
      .flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Falha ao baixar.');
    expect(button.disabled).toBe(false);
    expect(createUrl).not.toHaveBeenCalled();

    button.click();
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(button.disabled).toBe(true);
    http
      .expectOne(evidenceUrl('ev1', 'original'))
      .flush(null, { status: 503, statusText: 'Unavailable' });
  });
});
