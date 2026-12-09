import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import { PainelGestor } from './modelos';

/** Painel do gestor: contagens e cumprimento de SLA já calculados no backend. Exige GESTOR. */
@Injectable({ providedIn: 'root' })
export class PainelApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/painel`;

  obter() {
    return this.http.get<PainelGestor>(this.url);
  }
}
