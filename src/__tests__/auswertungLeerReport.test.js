// Leerer Report (noch keine Posts): weder Kategorien-Umschalter noch „Alle Videos neu abrufen“ stehen da,
// beides kommt mit dem ersten Post oder der ersten Einheit zurück.

import { afterEach, describe, expect, it } from 'vitest';
import { baueModell } from '../modules/auswertung/auswertungModell.js';
import { reportLeer } from '../modules/auswertung/auswertungReport.js';
import { renderAlleAbrufen, zeigeAlleAbrufen } from '../modules/auswertung/auswertungAlleAbrufen.js';
import { ersetzeInhalt, neuerZustand, renderAnsicht } from '../modules/auswertung/auswertungAnsicht.js';

const produktion = { id: 'p1', name: 'Produktion 1', linien: [] };
const einheit = {
  id: 'video:a', art: 'video', label: 'Hook a', titel: 'Titel a', erwartet: true,
  produktion: { id: 'p1', name: 'Produktion 1' }, creator: { id: 'c1', name: 'Lea Berg' },
  dateien: [{ id: 'a-916', ratio: '9:16' }], tags: { persona: [], ansatz: [], plattform: [] }
};
const post = { id: 'p1', einheitId: 'video:a', plattform: 'ig_reel', status: 'confirmed', postedAt: '2026-11-01', metrics: { views: 1000 } };

const modell = (daten) => baueModell({ kostenJeVideo: {}, produktionen: [produktion], einheiten: [], posts: [], ...daten }, { ebene: 'produktion', produktionId: 'p1' });
const leer = () => modell({});
const nurEinheit = () => modell({ einheiten: [einheit] });
const mitPost = () => modell({ einheiten: [einheit], posts: [post] });

describe('reportLeer', () => {
  it('ohne Einheiten und Posts leer', () => {
    expect(reportLeer(leer(), true)).toBe(true);
    expect(reportLeer(leer(), false)).toBe(true);
  });

  it('Team mit Einheit ohne Post sieht schon Kacheln und Tabelle, ein Kunde nicht', () => {
    expect(reportLeer(nurEinheit(), true)).toBe(false);
    expect(reportLeer(nurEinheit(), false)).toBe(true);
  });

  it('mit bestätigtem Post nie leer', () => {
    expect(reportLeer(mitPost(), true)).toBe(false);
    expect(reportLeer(mitPost(), false)).toBe(false);
  });
});

describe('Ansicht ohne Posts', () => {
  let root;
  afterEach(() => root?.remove());

  const montiere = (m, kontext, zustand = neuerZustand()) => {
    root = document.createElement('div');
    root.innerHTML = renderAnsicht(m, zustand, kontext);
    document.body.append(root);
    return { wurzel: root.querySelector('[data-auswertung]'), zustand };
  };
  const leiste = (wurzel) => wurzel.querySelector('[data-auswertung-kategorien]');

  it('Produktions-Tab: Umschalter versteckt, mit Post sichtbar', () => {
    const kontext = { team: true, unterreiter: true };
    expect(leiste(montiere(leer(), kontext).wurzel).hidden).toBe(true);
    root.remove();
    expect(leiste(montiere(mitPost(), kontext).wurzel).hidden).toBe(false);
  });

  it('Kampagnenseite: Leiste versteckt, ohne Posts-Kopf auch kein „Alle Videos neu abrufen“', () => {
    const { wurzel } = montiere(leer(), { team: true, unterreiter: false });
    expect(leiste(wurzel).hidden).toBe(true);
    expect(wurzel.querySelector('[data-auswertung-alle-abrufen]')).toBeNull();
  });

  it('Neu gezeichnet: Umschalter erscheint, sobald das Modell Posts hat, und verschwindet wieder', () => {
    const kontext = { team: true, unterreiter: true };
    const { wurzel, zustand } = montiere(leer(), kontext);
    expect(leiste(wurzel).hidden).toBe(true);

    ersetzeInhalt(wurzel, mitPost(), zustand, kontext, { posterCache: new Map() });
    expect(leiste(wurzel).hidden).toBe(false);

    ersetzeInhalt(wurzel, leer(), zustand, kontext, { posterCache: new Map() });
    expect(leiste(wurzel).hidden).toBe(true);
  });

  it('Kunde ohne bestätigten Post sieht den Umschalter nicht', () => {
    const { wurzel } = montiere(nurEinheit(), { team: false, unterreiter: true });
    expect(leiste(wurzel).hidden).toBe(true);
  });
});

describe('Button „Alle Videos neu abrufen“', () => {
  let huelle;
  afterEach(() => huelle?.remove());
  const knopf = () => huelle.querySelector('[data-auswertung-alle-abrufen]');

  it('wird versteckt gezeichnet und per zeigeAlleAbrufen ein- und ausgeblendet', () => {
    huelle = document.createElement('div');
    huelle.innerHTML = renderAlleAbrufen({ versteckt: true });
    document.body.append(huelle);
    expect(knopf().hidden).toBe(true);

    zeigeAlleAbrufen(true);
    expect(knopf().hidden).toBe(false);

    zeigeAlleAbrufen(false);
    expect(knopf().hidden).toBe(true);
  });

  it('ohne `versteckt` sichtbar', () => {
    huelle = document.createElement('div');
    huelle.innerHTML = renderAlleAbrufen();
    document.body.append(huelle);
    expect(knopf().hidden).toBe(false);
  });
});
