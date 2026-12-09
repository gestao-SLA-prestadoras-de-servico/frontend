import { reportPeriods, reportRange } from './manager-report-period';

describe('reportPeriods', () => {
  it('lists the current month and the 11 before, newest first', () => {
    const periods = reportPeriods(new Date('2026-12-03T15:00:00Z'));
    expect(periods).toHaveLength(12);
    expect(periods[0]).toEqual({ key: '2026-12', label: 'Dezembro de 2026' });
    expect(periods[1].label).toBe('Novembro de 2026');
    expect(periods[11]).toEqual({ key: '2026-01', label: 'Janeiro de 2026' });
  });

  it('crosses the year boundary', () => {
    const keys = reportPeriods(new Date('2026-02-10T12:00:00Z')).map((p) => p.key);
    expect(keys[0]).toBe('2026-02');
    expect(keys[2]).toBe('2025-12');
    expect(keys[11]).toBe('2025-03');
  });

  it('uses the Fortaleza date, not UTC, around midnight', () => {
    // 01/01 02:00 UTC ainda é 31/12 23:00 em Fortaleza (-03:00).
    expect(reportPeriods(new Date('2027-01-01T02:00:00Z'))[0].key).toBe('2026-12');
    expect(reportPeriods(new Date('2027-01-01T03:00:00Z'))[0].key).toBe('2027-01');
  });
});

describe('reportRange', () => {
  it('covers December up to the 31st', () => {
    expect(reportRange('2026-12')).toEqual({
      inicio: '2026-12-01T00:00:00-03:00',
      fim: '2026-12-31T23:59:59-03:00',
    });
  });

  it('ends February on the 28th and on the 29th in leap years', () => {
    expect(reportRange('2026-02').fim).toBe('2026-02-28T23:59:59-03:00');
    expect(reportRange('2028-02').fim).toBe('2028-02-29T23:59:59-03:00');
  });

  it('handles 30-day months', () => {
    expect(reportRange('2026-11')).toEqual({
      inicio: '2026-11-01T00:00:00-03:00',
      fim: '2026-11-30T23:59:59-03:00',
    });
  });
});
