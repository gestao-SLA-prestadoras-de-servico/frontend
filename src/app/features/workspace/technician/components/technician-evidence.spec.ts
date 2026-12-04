import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TechnicianEvidencePanel } from './technician-evidence';

describe('TechnicianEvidence', () => {
  it('mostra a rejeição de um PDF e não envia a evidência', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(TechnicianEvidencePanel);
    fixture.componentRef.setInput('ticketId', 't1');
    fixture.componentRef.setInput('items', []);
    fixture.componentRef.setInput('editable', true);
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    const input = element.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(['conteúdo inválido'], 'laudo.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(element.textContent).toContain('laudo.pdf');
    expect(element.textContent).toMatch(/JPG|JPEG/);
    const http = TestBed.inject(HttpTestingController);
    http.expectNone((request) => request.method === 'POST');
    http.verify();
  });
});
