import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { FiltrosRelatorio, RelatorioSla } from './modelos';

/** Relatórios de SLA (RF-38/39). Tudo exige GESTOR. */
@Injectable({ providedIn: 'root' })
export class RelatoriosApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/relatorios/sla`;

  sla(filtros: FiltrosRelatorio) {
    return this.http.get<RelatorioSla>(this.url, { params: parametros(filtros) });
  }

  /** Resposta completa (blob) para ler o nome em `Content-Disposition`. */
  slaCsv(filtros: FiltrosRelatorio) {
    return this.arquivo('.csv', filtros);
  }

  slaPdf(filtros: FiltrosRelatorio) {
    return this.arquivo('.pdf', filtros);
  }

  private arquivo(extensao: '.csv' | '.pdf', filtros: FiltrosRelatorio) {
    return this.http.get(this.url + extensao, {
      params: parametros(filtros),
      responseType: 'blob',
      observe: 'response',
    });
  }
}

/** Parâmetros vazios (nulos, indefinidos ou só espaços) ficam de fora. */
function parametros(filtros: FiltrosRelatorio): HttpParams {
  const valores: Record<string, string> = {};
  for (const [chave, valor] of Object.entries(filtros)) {
    if (typeof valor === 'string' && valor.trim() !== '') valores[chave] = valor;
  }
  return new HttpParams({ fromObject: valores });
}
