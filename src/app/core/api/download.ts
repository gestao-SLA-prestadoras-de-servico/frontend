import { HttpErrorResponse, HttpResponse } from '@angular/common/http';

/** Nome de arquivo do `Content-Disposition` (aceita `filename*=UTF-8''...` e `filename="..."`). */
export function nomeDoArquivo(cabecalho: string | null, padrao: string): string {
  if (!cabecalho) return padrao;
  const estendido = /filename\*\s*=\s*(?:[\w-]+)?'[^']*'([^;]+)/i.exec(cabecalho)?.[1]?.trim();
  if (estendido) {
    try {
      return limpar(decodeURIComponent(estendido)) || padrao;
    } catch {
      // cai no filename simples
    }
  }
  const simples =
    /filename\s*=\s*"([^"]*)"/i.exec(cabecalho)?.[1] ??
    /filename\s*=\s*([^;\s]+)/i.exec(cabecalho)?.[1];
  return (simples && limpar(simples)) || padrao;
}

/** Remove caminhos e caracteres de controle que não pertencem a um nome de arquivo. */
function limpar(nome: string): string {
  const semControle = [...nome].filter((c) => c.charCodeAt(0) >= 32).join('');
  return semControle.split(/[\\/]/).pop()!.trim();
}

/** Dispara o download do corpo da resposta no navegador e libera a URL temporária. */
export function baixarArquivo(resposta: HttpResponse<Blob>, padrao: string, doc: Document): void {
  const blob = resposta.body;
  if (!blob) throw new Error('Resposta sem arquivo.');
  const url = URL.createObjectURL(blob);
  try {
    const link = doc.createElement('a');
    link.href = url;
    link.download = nomeDoArquivo(resposta.headers.get('Content-Disposition'), padrao);
    link.hidden = true;
    doc.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // Adiado um tick para o navegador iniciar o download antes de a URL ser liberada.
    setTimeout(() => URL.revokeObjectURL(url));
  }
}

/** Com `responseType: 'blob'` o corpo do erro também vem como Blob; devolve o erro com o JSON lido. */
export async function lerErroDeBlob(erro: unknown): Promise<unknown> {
  if (!(erro instanceof HttpErrorResponse) || !(erro.error instanceof Blob)) return erro;
  try {
    const corpo: unknown = JSON.parse(await erro.error.text());
    return new HttpErrorResponse({
      error: corpo,
      status: erro.status,
      statusText: erro.statusText,
      url: erro.url ?? undefined,
      headers: erro.headers,
    });
  } catch {
    return erro;
  }
}
