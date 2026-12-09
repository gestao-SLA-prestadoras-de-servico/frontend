import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { FiltroAuditoria, Pagina, RegistroAuditoria } from './modelos';

/** Trilha de auditoria (somente leitura, só GESTOR). Mais recentes primeiro. */
@Injectable({ providedIn: 'root' })
export class AuditoriaApi {
  private readonly http = inject(HttpClient);

  consultar(filtro: FiltroAuditoria, page: number, size: number) {
    const params: Record<string, string | number> = { page, size };
    for (const [chave, valor] of Object.entries(filtro)) {
      if (valor) params[chave] = valor;
    }
    return this.http.get<Pagina<RegistroAuditoria>>(`${environment.apiUrl}/auditoria`, {
      params: new HttpParams({ fromObject: params }),
    });
  }
}
