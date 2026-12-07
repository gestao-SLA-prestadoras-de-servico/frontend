import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { Landing } from './features/landing/landing';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App, Landing],
      providers: [provideRouter(routes)],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the FLOWSLA landing on the root route', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelector('h1')?.textContent).toContain('Prazos sob controle.');
    expect(page.querySelector('h1')?.textContent).toContain('Atendimento comprovado.');
    expect(page.querySelector('app-product-preview')?.textContent).toContain(
      'Demonstração ilustrativa',
    );
    expect(page.querySelectorAll('details')).toHaveLength(6);
  });
});
