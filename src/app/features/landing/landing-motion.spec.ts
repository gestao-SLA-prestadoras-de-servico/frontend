import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { renderComponent, resetTestEnvironment, stubMatchMedia } from '@testing/helpers';
import { Reveal } from './reveal.directive';
import { ScrollEffect, ScrollMotion, ScrollMotionDriver } from './scroll-motion.directive';

@Component({
  selector: 'app-scroll-motion-spec',
  imports: [ScrollMotion],
  template: `
    <section>
      <div appScrollMotion="hero"></div>
      <div appScrollMotion="none"></div>
    </section>
  `,
})
class ScrollMotionHost {}

@Component({
  selector: 'app-reveal-spec',
  imports: [Reveal],
  template: `
    <section>
      <div [appReveal]="3" [revealEffect]="effect">
        <div>
          <h2>
            <span class="motion-line"><span>Um título</span></span>
          </h2>
          <p>Conteúdo</p>
          <span aria-hidden="true">Decoração</span>
        </div>
        <button type="button">Ação</button>
      </div>
    </section>
  `,
})
class RevealHost {
  effect: ReturnType<Reveal['revealEffect']> = 'group';
}

function animation() {
  return { currentTime: null as number | null, pause: vi.fn(), cancel: vi.fn() };
}

function stubBrowserMotion() {
  const media = stubMatchMedia();
  const observers: IntersectionObserverCallback[] = [];
  const observe = vi.fn();
  const unobserve = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        observers.push(callback);
      }
      observe = observe;
      unobserve = unobserve;
      disconnect = disconnect;
    },
  );
  const resize = { observe: vi.fn(), disconnect: vi.fn() };
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = resize.observe;
      disconnect = resize.disconnect;
    },
  );

  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  vi.stubGlobal('scrollY', 0);
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 800);

  const animate =
    vi.fn<(frames: Keyframe[], options: KeyframeAnimationOptions) => ReturnType<typeof animation>>(
      animation,
    );
  const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
  Object.defineProperty(HTMLElement.prototype, 'animate', { configurable: true, value: animate });

  return {
    media,
    observe,
    unobserve,
    disconnect,
    resize,
    frames,
    animate,
    intersect(target: Element, isIntersecting = true) {
      for (const observer of observers) {
        observer(
          [{ target, isIntersecting } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
    },
    draw() {
      const pending = [...frames.values()];
      frames.clear();
      pending.forEach((frame) => frame(0));
    },
    restore() {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, 'animate', descriptor);
      else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
      resetTestEnvironment();
    },
  };
}

describe('Movimento com rolagem', () => {
  let browser: ReturnType<typeof stubBrowserMotion>;
  let section: HTMLElement;

  beforeEach(() => {
    browser = stubBrowserMotion();
    section = document.createElement('section');
    section.className = 'motion-stage';
    document.body.append(section);
    vi.spyOn(section, 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, 1000 - window.scrollY, 600, 800),
    );
    Object.defineProperty(section, 'clientWidth', { value: 600 });
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    section.remove();
    browser.restore();
  });

  function register(effect: ScrollEffect, index = 0, element = document.createElement('div')) {
    section.append(element);
    const unregister = TestBed.inject(ScrollMotionDriver).register(
      element,
      effect,
      index,
      '.motion-stage',
    );
    return { element, unregister };
  }

  const effects: { effect: ScrollEffect; initial: Keyframe; endTime?: number; index?: number }[] = [
    { effect: 'hero', initial: { transform: 'translateY(0) scale(1.06)' } },
    { effect: 'photo', initial: { transform: 'translateY(30px) scale(1.12)' } },
    { effect: 'contract', initial: { transform: expect.stringContaining('perspective(1400px)') } },
    { effect: 'platform', initial: { transform: expect.stringContaining('perspective(1600px)') } },
    { effect: 'phone', initial: { transform: 'translateY(42px) rotate(-3deg)' } },
    { effect: 'history', initial: { transform: 'scaleY(0)' } },
    { effect: 'opening-band', initial: { transform: 'scale(1) rotate(0)' }, endTime: 0, index: 1 },
    {
      effect: 'opening-band',
      initial: { transform: 'scale(1) rotate(0)' },
      endTime: 0,
      index: 0.5,
    },
    { effect: 'opening-figure', initial: { opacity: 1 } },
    { effect: 'opening-copy', initial: { opacity: 1 } },
    { effect: 'hang', initial: { transform: 'translateY(-70px) rotate(-3.2deg)' } },
    { effect: 'dial', initial: { transform: 'translate(-130px,90px)' }, index: 1 },
    { effect: 'rings', initial: { opacity: 0.15 } },
    { effect: 'strata-left', initial: { transform: 'translateX(132px)' } },
    { effect: 'strata-right', initial: { transform: 'translateX(-132px)' } },
    { effect: 'color-row', initial: { backgroundColor: '#10243a' } },
    { effect: 'date', initial: { transform: 'translateY(24px)' } },
  ];

  it.each(effects)(
    'posiciona o efeito $effect ao rolar até o fim',
    ({ effect, initial, endTime = 1000, index }) => {
      const { element } = register(effect, index);
      const active = browser.animate.mock.results[0].value!;
      expect(browser.animate.mock.calls[0][0][0]).toMatchObject(initial);
      expect(active.pause).toHaveBeenCalledOnce();
      expect(element.hasAttribute('data-motion-active')).toBe(true);
      browser.intersect(section);
      browser.draw();
      expect(active.currentTime).toBe(0);

      vi.stubGlobal('scrollY', 2500);
      window.dispatchEvent(new Event('scroll'));
      browser.draw();
      expect(active.currentTime).toBe(endTime);
    },
  );

  it('mede a seção uma vez por quadro, avança o progresso e desmonta o último ator', () => {
    const first = register('hero');
    const second = register('opening-copy');
    expect(browser.resize.observe).toHaveBeenCalledWith(document.body);
    expect(browser.frames.size).toBe(1);
    browser.intersect(section);
    vi.stubGlobal('scrollY', 1400);
    browser.draw();
    const hero = browser.animate.mock.results[0].value!;
    const copy = browser.animate.mock.results[1].value!;
    expect(hero.currentTime).toBe(500);
    expect(copy.currentTime).toBe(500);

    const button = second.element.appendChild(document.createElement('button'));
    button.focus();
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('scroll'));
    expect(browser.frames.size).toBe(1);
    browser.draw();
    expect(copy.currentTime).toBe(0);

    first.unregister();
    expect(hero.cancel).toHaveBeenCalledOnce();
    expect(first.element.hasAttribute('data-motion-active')).toBe(false);
    expect(browser.unobserve).not.toHaveBeenCalled();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(browser.frames.size).toBe(1);
    second.unregister();
    expect(copy.cancel).toHaveBeenCalledOnce();
    expect(browser.unobserve).toHaveBeenCalledWith(section);
    expect(browser.disconnect).toHaveBeenCalledOnce();
    expect(browser.resize.disconnect).toHaveBeenCalledOnce();
    expect(browser.frames.size).toBe(0);

    window.dispatchEvent(new Event('scroll'));
    expect(browser.frames.size).toBe(0);
  });

  it('adapta os efeitos ao espaço disponível e desativa as animações com movimento reduzido', () => {
    vi.stubGlobal('innerWidth', 600);
    const card = register('contract');
    register('photo');
    const paper = document.createElement('div');
    paper.className = 'record-print';
    register('hang', 1, paper);
    const rail = document.createElement('div');
    rail.style.width = '100px';
    register('strata-left', 1, rail);
    expect(card.element.hasAttribute('data-motion-active')).toBe(false);
    expect(browser.animate.mock.calls.map(([keyframes]) => keyframes[0]['transform'])).toEqual([
      'translateY(12px) scale(1.12)',
      'translateY(-24px) rotate(3.2deg)',
      'translateX(0px)',
    ]);
    expect(browser.animate.mock.calls[2][0].at(-1)?.['transform']).toBe('translateX(-200px)');
    browser.intersect(section);
    browser.draw();

    const compact = browser.animate.mock.results.map(({ value }) => value!);
    browser.media.matches = true;
    browser.media.dispatchEvent(new Event('change'));
    expect(compact.every((active) => active.cancel.mock.calls.length === 1)).toBe(true);
    expect(section.querySelector('[data-motion-active]')).toBeNull();

    browser.media.matches = false;
    vi.stubGlobal('innerWidth', 1280);
    window.dispatchEvent(new Event('resize'));
    expect(card.element.hasAttribute('data-motion-active')).toBe(true);
  });

  it('mantém o conteúdo estático quando o navegador rejeita uma animação', () => {
    browser.animate.mockImplementationOnce(() => {
      throw new Error('WAAPI indisponível');
    });
    const { element } = register('hero');
    browser.draw();
    expect(element.hasAttribute('data-motion-active')).toBe(false);
  });

  it('conecta a diretiva ao driver somente quando o efeito está habilitado', async () => {
    const { fixture, element } = await renderComponent(ScrollMotionHost);
    expect(
      element.querySelector('[data-scroll-motion="hero"]')?.hasAttribute('data-motion-active'),
    ).toBe(true);
    expect(
      element.querySelector('[data-scroll-motion="none"]')?.hasAttribute('data-motion-active'),
    ).toBe(false);
    expect(browser.animate).toHaveBeenCalledOnce();
    fixture.destroy();
    expect(browser.disconnect).toHaveBeenCalledOnce();
  });
});

describe('Revelação da página inicial', () => {
  let browser: ReturnType<typeof stubBrowserMotion>;

  beforeEach(() => {
    browser = stubBrowserMotion();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    browser.restore();
  });

  it('espera a interseção, revela os elementos legíveis e cancela ao receber foco', async () => {
    const { fixture, element } = await renderComponent(RevealHost);
    const target = element.querySelector('section > div')!;
    browser.intersect(target, false);
    expect(browser.animate).not.toHaveBeenCalled();

    browser.intersect(target);
    expect(browser.animate.mock.contexts).toEqual([
      target.querySelector('.motion-line > span'),
      target.querySelector('p'),
      target.querySelector('button'),
    ]);
    expect(browser.animate.mock.calls[0][0][0]).toMatchObject({ transform: 'translateY(105%)' });
    expect(browser.animate.mock.calls.map(([, timing]) => timing.delay)).toEqual([210, 280, 280]);
    const active = browser.animate.mock.results.map(({ value }) => value!);

    target.querySelector('button')!.focus();
    expect(active.every((motion) => motion.cancel.mock.calls.length === 1)).toBe(true);
    fixture.destroy();
    expect(browser.disconnect).toHaveBeenCalled();
  });

  it.each([
    ['left', { transform: 'translateX(-28px)' }],
    ['right', { transform: 'translateX(28px)' }],
    ['fade', { transform: 'none' }],
    ['wipe', { clipPath: 'inset(0 0 100% 0)' }],
  ] as const)('aplica o efeito %s ao próprio bloco', (effect, firstFrame) => {
    const fixture = TestBed.createComponent(RevealHost);
    fixture.componentInstance.effect = effect;
    fixture.detectChanges();
    const target = (fixture.nativeElement as HTMLElement).querySelector('section > div')!;
    browser.intersect(target);
    expect(browser.animate.mock.contexts).toEqual([target]);
    expect(browser.animate.mock.calls[0][0][0]).toMatchObject(firstFrame);
    const active = browser.animate.mock.results[0].value!;
    browser.media.matches = true;
    browser.media.dispatchEvent(new Event('change'));
    expect(active.cancel).toHaveBeenCalledOnce();
  });

  it('mantém o conteúdo estático quando o movimento reduzido já está ativado', async () => {
    browser.media.matches = true;
    const { element } = await renderComponent(RevealHost);
    expect(element.textContent).toContain('Um título');
    expect(browser.observe).not.toHaveBeenCalled();
    expect(browser.animate).not.toHaveBeenCalled();
  });

  it('cancela as animações iniciadas quando um dos elementos não pode ser animado', async () => {
    const active = animation();
    browser.animate.mockReturnValueOnce(active).mockImplementationOnce(() => {
      throw new Error('Animação indisponível');
    });
    const { element } = await renderComponent(RevealHost);
    browser.intersect(element.querySelector('section > div')!);
    expect(active.cancel).toHaveBeenCalledOnce();
    expect(element.textContent).toContain('Conteúdo');
  });
});
