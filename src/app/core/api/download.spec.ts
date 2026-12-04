import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { baixarArquivo, lerErroDeBlob, nomeDoArquivo } from './download';

describe('nomeDoArquivo', () => {
  it('reads the quoted filename', () => {
    expect(
      nomeDoArquivo(
        'attachment; filename="relatorio-sla_2026-12-01_a_2026-12-31.pdf"',
        'relatorio-sla.pdf',
      ),
    ).toBe('relatorio-sla_2026-12-01_a_2026-12-31.pdf');
  });

  it('reads an unquoted filename', () => {
    expect(nomeDoArquivo('attachment; filename=relatorio.csv', 'x.csv')).toBe('relatorio.csv');
  });

  it('prefers the RFC 5987 filename*', () => {
    expect(
      nomeDoArquivo(`attachment; filename="a.csv"; filename*=UTF-8''relat%C3%B3rio.csv`, 'x.csv'),
    ).toBe('relatório.csv');
  });

  it('falls back when the header is missing or has no filename', () => {
    expect(nomeDoArquivo(null, 'relatorio-sla.csv')).toBe('relatorio-sla.csv');
    expect(nomeDoArquivo('attachment', 'relatorio-sla.csv')).toBe('relatorio-sla.csv');
  });

  it('never keeps a path from the server', () => {
    expect(nomeDoArquivo('attachment; filename="../../etc/x.csv"', 'y.csv')).toBe('x.csv');
  });
});

describe('baixarArquivo', () => {
  it('clicks a link with the server name and revokes the object URL', () => {
    vi.useFakeTimers();
    const criar = vi.fn(() => 'blob:teste');
    const revogar = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: criar, revokeObjectURL: revogar });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(vi.fn());
    let download = '';
    click.mockImplementation(function (this: HTMLAnchorElement) {
      download = this.download;
    });
    const resposta = new HttpResponse({
      body: new Blob(['a']),
      headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="r.pdf"' }),
    });
    baixarArquivo(resposta, 'relatorio-sla.pdf', document);
    vi.runAllTimers();
    expect(download).toBe('r.pdf');
    expect(revogar).toHaveBeenCalledWith('blob:teste');
    expect(document.querySelector('a[download]')).toBeNull();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    click.mockRestore();
  });

  it('uses the fallback name without Content-Disposition', () => {
    vi.stubGlobal('URL', { createObjectURL: () => 'blob:x', revokeObjectURL: vi.fn() });
    let download = '';
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      download = this.download;
    });
    baixarArquivo(new HttpResponse({ body: new Blob(['a']) }), 'relatorio-sla.csv', document);
    expect(download).toBe('relatorio-sla.csv');
    vi.unstubAllGlobals();
    click.mockRestore();
  });

  it('rejects an empty body', () => {
    expect(() =>
      baixarArquivo(new HttpResponse<Blob>({ body: null }), 'x.pdf', document),
    ).toThrow();
  });
});

describe('lerErroDeBlob', () => {
  it('turns a blob error body into the parsed problem', async () => {
    const erro = new HttpErrorResponse({
      status: 400,
      error: new Blob([JSON.stringify({ codigo: 'REQUISICAO_INVALIDA' })]),
    });
    const lido = (await lerErroDeBlob(erro)) as HttpErrorResponse;
    expect(lido.status).toBe(400);
    expect(lido.error).toEqual({ codigo: 'REQUISICAO_INVALIDA' });
  });

  it('returns other errors untouched', async () => {
    const erro = new HttpErrorResponse({ status: 0 });
    expect(await lerErroDeBlob(erro)).toBe(erro);
  });
});
