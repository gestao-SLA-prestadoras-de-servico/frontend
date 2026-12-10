import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { OAuthService } from 'angular-oauth2-oidc';
import { environment } from '../../../environments/environment';
import { AuthService, Usuario } from './auth.service';

const usuario: Usuario = {
  id: 'u1',
  sub: 'sub-u1',
  nome: 'Ana Técnica',
  email: 'ana@example.test',
  perfil: 'TECNICO',
  clienteId: null,
  ativo: true,
};

describe('AuthService', () => {
  let oauth: ReturnType<typeof oauthStub>;
  let originalUrl: string;

  function oauthStub() {
    return {
      configure: vi.fn(),
      loadDiscoveryDocumentAndTryLogin: vi.fn().mockResolvedValue(true),
      hasValidAccessToken: vi.fn().mockReturnValue(true),
      setupAutomaticSilentRefresh: vi.fn(),
      initCodeFlow: vi.fn(),
      logOut: vi.fn(),
      state: '',
      postLogoutRedirectUri: '',
    };
  }

  beforeEach(() => {
    originalUrl = location.href;
    oauth = oauthStub();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: OAuthService, useValue: oauth },
      ],
    });
  });

  afterEach(() => {
    history.replaceState(history.state, '', originalUrl);
    TestBed.inject(HttpTestingController).verify();
  });

  it('não inicia a sessão OIDC durante a renderização no servidor', async () => {
    TestBed.overrideProvider(PLATFORM_ID, { useValue: 'server' });
    await TestBed.inject(AuthService).init();
    expect(oauth.configure).not.toHaveBeenCalled();
    expect(oauth.loadDiscoveryDocumentAndTryLogin).not.toHaveBeenCalled();
  });

  it('configura o login e limpa o emissor do retorno mesmo sem token', async () => {
    oauth.hasValidAccessToken.mockReturnValue(false);
    history.replaceState(history.state, '', '/app?iss=emissor&origem=login');
    const auth = TestBed.inject(AuthService);

    await auth.init();

    expect(oauth.configure).toHaveBeenCalledWith(
      expect.objectContaining({
        issuer: environment.keycloak.issuer,
        clientId: environment.keycloak.clientId,
        responseType: 'code',
        redirectUri: `${location.origin}/app`,
      }),
    );
    expect(oauth.loadDiscoveryDocumentAndTryLogin).toHaveBeenCalledOnce();
    expect(oauth.setupAutomaticSilentRefresh).not.toHaveBeenCalled();
    expect(location.search).toBe('?origem=login');
    expect(auth.perfil()).toBeNull();
  });

  it.each([
    {
      state: encodeURIComponent('/app/tecnico/chamados?estado=aberto'),
      retorno: '/app/tecnico/chamados?estado=aberto',
    },
    { state: encodeURIComponent('/login'), retorno: null },
    { state: '', retorno: null },
  ])(
    'carrega o perfil do usuário e resolve o retorno $state uma única vez',
    async ({ state, retorno }) => {
      oauth.state = state;
      const auth = TestBed.inject(AuthService);
      const init = auth.init();
      await Promise.resolve();
      TestBed.inject(HttpTestingController)
        .expectOne({ method: 'GET', url: `${environment.apiUrl}/usuarios/me` })
        .flush(usuario);
      await init;

      expect(oauth.setupAutomaticSilentRefresh).toHaveBeenCalledOnce();
      expect(auth.usuario()).toEqual(usuario);
      expect(auth.perfil()).toBe('tecnico');
      expect(auth.consumirRetorno()).toBe(retorno);
      expect(auth.consumirRetorno()).toBeNull();
    },
  );

  it('encerra a sessão com o estado sem acesso quando o cadastro falha', async () => {
    const auth = TestBed.inject(AuthService);
    auth.usuario.set(usuario);
    const init = auth.init();
    await Promise.resolve();
    TestBed.inject(HttpTestingController)
      .expectOne({ method: 'GET', url: `${environment.apiUrl}/usuarios/me` })
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    await init;

    expect(auth.usuario()).toBeNull();
    expect(oauth.postLogoutRedirectUri).toBe(`${location.origin}/login?estado=sem-acesso`);
    expect(oauth.logOut).toHaveBeenCalledWith();
  });

  it('envia ao login a rota de retorno e descarta a sessão local', () => {
    const auth = TestBed.inject(AuthService);
    auth.login();
    auth.login('/app/tecnico');
    expect(oauth.initCodeFlow.mock.calls).toEqual([[''], ['/app/tecnico']]);

    auth.usuario.set(usuario);
    auth.descartarSessao();
    expect(auth.perfil()).toBeNull();
    expect(oauth.logOut).toHaveBeenCalledWith(true);

    auth.logout();
    expect(oauth.postLogoutRedirectUri).toBe(`${location.origin}/login?estado=saida`);
    expect(oauth.logOut).toHaveBeenLastCalledWith();
  });
});
