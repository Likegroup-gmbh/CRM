import { describe, expect, it } from 'vitest';
import { rechnungenGruppen, rechnungenZahlen, renderRechnungenKennzahlen } from '../modules/rechnungen-tab/rechnungenKennzahlen.js';

const gestern = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
const morgen = new Date(Date.now() + 86400000 * 10).toISOString().slice(0, 10);

function rechnung(netto, status, zahlungsziel, extra = {}) {
  return { id: `r${netto}`, nettobetrag: netto, ust_betrag: netto * 0.19, bruttobetrag: netto * 1.19, status, gestellt_am: '2026-11-01', zahlungsziel, ...extra };
}

// Paper „Kacheln Entwurf B“: 34.060 Kosten, 33.810 gestellt, 13.300 bezahlt, 20.510 offen, 8.400 überfällig
const PAPER = [
  rechnung(5500, 'Offen', morgen),
  rechnung(6610, 'Offen', morgen),
  rechnung(7600, 'Bezahlt', gestern),
  rechnung(8400, 'Offen', gestern),
  rechnung(5700, 'Bezahlt', morgen)
];

describe('Kennzahlen des Rechnungen-Tabs', () => {
  it('rechnet das Paper-Beispiel nach', () => {
    const z = rechnungenZahlen(PAPER, 34060);
    expect(z).toMatchObject({
      kosten: 34060, gestellt: 33810, bezahlt: 13300, offen: 20510,
      nichtGestellt: 250, ueberfaellig: 8400, nochNichtFaellig: 12110,
      anzahl: 5, anzahlBezahlt: 2, anzahlUeberfaellig: 1
    });
  });

  it('zeigt die Tags und Nebenwerte wie im Entwurf', () => {
    const [kosten, gestellt, bezahlt, unbezahlt] = rechnungenGruppen(PAPER, 34060);
    expect(kosten.status).toEqual({ text: '5 Rechnungen', ton: 'neutral' });
    expect(gestellt.status).toEqual({ text: '99 % gestellt', ton: 'info' });
    expect(bezahlt.status).toEqual({ text: '39 % bezahlt', ton: 'erfolg' });
    expect(unbezahlt.status).toEqual({ text: '1 überfällig', ton: 'fehler' });
    expect(bezahlt.neben[0].wert).toBe('2 von 5');
    expect(kosten.haupt.balken.legende.map(e => e.wert)).toEqual(['39 %', '60 %', '1 %']);
    expect(unbezahlt.neben[0].wertKlasse).toBe('kennzahl__wert--fehler');
  });

  it('ohne Creator-Kosten und ohne Rechnungen entsteht kein NaN', () => {
    const html = renderRechnungenKennzahlen([], 0);
    expect(html).not.toContain('NaN');
    expect(html).not.toContain('Infinity');
    const [kosten, gestellt, , unbezahlt] = rechnungenGruppen([], 0);
    expect(kosten.status.text).toBe('0 Rechnungen');
    expect(gestellt.status.text).toBe('0 % gestellt');
    expect(unbezahlt.status).toBeNull();
  });

  it('Rechnungen ohne Gestellt-Datum zählen nicht als gestellt', () => {
    const z = rechnungenZahlen([rechnung(1000, 'Offen', gestern, { gestellt_am: null })], 1000);
    expect(z.gestellt).toBe(0);
    expect(z.nichtGestellt).toBe(1000);
    expect(z.anzahlUeberfaellig).toBe(0);
  });

  it('rendert kompakt ohne Label über dem Hauptwert', () => {
    document.body.innerHTML = renderRechnungenKennzahlen(PAPER, 34060);
    const root = document.querySelector('.kennzahl-gruppen');
    expect(root.classList.contains('kennzahl-gruppen--kompakt')).toBe(true);
    expect(root.querySelectorAll('.kennzahl--haupt .kennzahl__label')).toHaveLength(0);
    expect(root.querySelectorAll('.kennzahl-gruppe')).toHaveLength(4);
    expect(root.querySelector('.kennzahl-gruppe__status--neutral').textContent).toBe('5 Rechnungen');
  });
});
