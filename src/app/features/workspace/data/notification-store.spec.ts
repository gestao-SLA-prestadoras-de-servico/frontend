import { Component, DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { Notificacao, NotificacoesApi } from '@app/core/api/notificacoes.api';
import { groupNotifications, NotificationStore, toAppNotification } from './notification-store';

const notificacao = (over: Partial<Notificacao>): Notificacao => ({
  id: 'n1',
  tipo: 'ATRIBUICAO',
  chamadoId: 'c1',
  numeroChamado: '#4',
  titulo: 'Bomba',
  mensagem: '',
  criadoEm: '2026-11-17T15:00:00Z',
  lidaEm: null,
  ...over,
});

describe('notification store', () => {
  it('maps the ms response and falls back to a title per type', () => {
    expect(toAppNotification(notificacao({ tipo: 'VIOLACAO' }))).toMatchObject({
      kind: 'sla',
      title: 'Prazo de SLA violado',
      ticketNumber: '#4',
      read: false,
    });
    expect(
      toAppNotification(notificacao({ mensagem: 'Texto do ms', lidaEm: '2026-11-17T16:00:00Z' })),
    ).toMatchObject({ title: 'Texto do ms', read: true });
  });

  it('groups by day in Brasília, not UTC', () => {
    // 01:30 UTC de 18/11 ainda é 17/11 em Brasília.
    const groups = groupNotifications([
      toAppNotification(notificacao({ id: 'a', criadoEm: '2026-11-18T01:30:00Z' })),
      toAppNotification(notificacao({ id: 'b', criadoEm: '2026-11-18T12:00:00Z' })),
    ]);
    expect(groups.map((g) => [g.day, g.notifications.map((n) => n.id)])).toEqual([
      ['2026-11-18', ['b']],
      ['2026-11-17', ['a']],
    ]);
  });

  it('marks as read optimistically and reloads from the server when it fails', () => {
    const api = {
      listar: vi.fn(() =>
        of({
          itens: [notificacao({ id: 'a' }), notificacao({ id: 'b' })],
          pagina: 0,
          tamanho: 30,
          totalElementos: 2,
          totalPaginas: 1,
          totalNaoLidas: 2,
        }),
      ),
      marcarLida: vi.fn(() => throwError(() => new Error('down'))),
    };
    TestBed.configureTestingModule({ providers: [{ provide: NotificacoesApi, useValue: api }] });
    const store = TestBed.inject(NotificationStore);
    store.refresh();
    expect(store.unread()).toBe(2);

    store.markRead('a');
    expect(api.marcarLida).toHaveBeenCalledWith('a');
    // A falha recarrega a lista do servidor, que ainda diz 2 não lidas.
    expect(api.listar).toHaveBeenCalledTimes(2);
    expect(store.unread()).toBe(2);
    expect(store.items().every((n) => !n.read)).toBe(true);
  });
});

@Component({ selector: 'app-notification-consumer', template: '' })
class NotificationConsumer {}

describe('Atualização de notificações', () => {
  const page = (itens: Notificacao[], totalNaoLidas: number) => ({
    itens,
    totalNaoLidas,
    pagina: 0,
    tamanho: 30,
    totalElementos: itens.length,
    totalPaginas: 1,
  });

  function setup() {
    const api = {
      listar: vi.fn<NotificacoesApi['listar']>(),
      marcarLida: vi.fn<NotificacoesApi['marcarLida']>(),
    };
    TestBed.configureTestingModule({ providers: [{ provide: NotificacoesApi, useValue: api }] });
    return { api, store: TestBed.inject(NotificationStore) };
  }

  it('marca só as não lidas da página e atualiza a contagem pelo servidor', () => {
    const { api, store } = setup();
    const readAt = '2026-11-17T16:00:00Z';
    api.listar
      .mockReturnValueOnce(
        of(
          page(
            [
              notificacao({ id: 'a' }),
              notificacao({ id: 'b' }),
              notificacao({ id: 'c', lidaEm: readAt }),
            ],
            4,
          ),
        ),
      )
      .mockReturnValueOnce(of(page([notificacao({ id: 'a', lidaEm: readAt })], 2)));
    const finishA = new Subject<void>();
    const finishB = new Subject<void>();
    api.marcarLida.mockReturnValueOnce(finishA).mockReturnValueOnce(finishB);
    store.refresh();
    store.markRead('c');
    store.markRead('ausente');
    expect(api.marcarLida).not.toHaveBeenCalled();

    store.markAllRead();
    expect(api.marcarLida.mock.calls).toEqual([['a'], ['b']]);
    expect(store.items().every((item) => item.read)).toBe(true);
    expect(store.unread()).toBe(2);
    store.markAllRead();
    expect(api.marcarLida).toHaveBeenCalledTimes(2);
    finishA.next();
    finishA.complete();
    expect(api.listar).toHaveBeenCalledTimes(1);
    finishB.next();
    finishB.complete();

    expect(api.listar).toHaveBeenCalledTimes(2);
    expect(store.items().map((item) => item.id)).toEqual(['a']);
    expect(store.unread()).toBe(2);
  });

  it('reconcilia um lote que falha e mantém os dados exibidos se a atualização também falhar', () => {
    const { api, store } = setup();
    const offline = throwError(() => new Error('indisponível'));
    api.listar
      .mockReturnValueOnce(offline)
      .mockReturnValueOnce(of(page([notificacao({ id: 'a' })], 1)))
      .mockReturnValueOnce(of(page([notificacao({ id: 'a' })], 1)))
      .mockReturnValueOnce(offline);
    api.marcarLida.mockReturnValue(offline);

    store.refresh();
    expect(store.status()).toBe('error');
    store.refresh();
    expect(store.status()).toBe('ready');
    store.markAllRead();
    expect(api.listar).toHaveBeenCalledTimes(3);
    expect(store.items()[0].read).toBe(false);
    expect(store.unread()).toBe(1);

    store.refresh();
    expect(store.status()).toBe('ready');
    expect(store.items()[0].id).toBe('a');
  });

  it('recarrega somente com a aba visível e para ao destruir o último consumidor', () => {
    const { api, store } = setup();
    api.listar.mockReturnValue(of(page([], 0)));
    const first = TestBed.createComponent(NotificationConsumer);
    const second = TestBed.createComponent(NotificationConsumer);
    const visibility = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      store.start(first.componentRef.injector.get(DestroyRef));
      store.start(second.componentRef.injector.get(DestroyRef));
      expect(api.listar).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(60_000);
      expect(api.listar).toHaveBeenCalledTimes(2);
      visibility.mockReturnValue(true);
      vi.advanceTimersByTime(60_000);
      expect(api.listar).toHaveBeenCalledTimes(2);

      first.destroy();
      visibility.mockReturnValue(false);
      vi.advanceTimersByTime(60_000);
      expect(api.listar).toHaveBeenCalledTimes(3);
      second.destroy();
      vi.advanceTimersByTime(60_000);
      expect(api.listar).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
      visibility.mockRestore();
    }
  });
});
