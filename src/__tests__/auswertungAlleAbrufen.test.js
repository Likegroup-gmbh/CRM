// „Alle Videos neu abrufen“: welche Posts, wie viele gleichzeitig, Stand am Button, Meldung am Ende.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../modules/auswertung/auswertungPostsSpeichern.js', () => ({ rufeLinkAb: vi.fn() }));

const { rufeLinkAb } = await import('../modules/auswertung/auswertungPostsSpeichern.js');
const { bindeAlleAbrufen, istNeuAbrufbar, renderAlleAbrufen, rufeAlleAb } = await import('../modules/auswertung/auswertungAlleAbrufen.js');

const { baueModell } = await import('../modules/auswertung/auswertungModell.js');
const { neuerZustand, renderAnsicht } = await import('../modules/auswertung/auswertungAnsicht.js');

const IG = 'https://www.instagram.com/reel/Cabc123xyz/';
const TT = 'https://www.tiktok.com/@lea/video/7301234567890123456';
const post = (id, extra = {}) => ({ id, link: IG, source: 'api', status: 'confirmed', kiStatus: null, plattform: 'ig_reel', ...extra });

describe('Welche Posts sich neu abrufen lassen', () => {
  it('Link da, abrufbar, nicht von Hand erfasst', () => {
    expect(istNeuAbrufbar(post('a'))).toBe(true);
    expect(istNeuAbrufbar(post('b', { link: TT, plattform: 'tiktok' }))).toBe(true);
    expect(istNeuAbrufbar(post('c', { source: 'ki' }))).toBe(true);
  });

  it('ohne Link, von Hand, Story, fremder Link oder KI am Lesen nicht', () => {
    expect(istNeuAbrufbar(post('a', { link: null }))).toBe(false);
    expect(istNeuAbrufbar(post('b', { source: 'manuell' }))).toBe(false);
    expect(istNeuAbrufbar(post('c', { link: 'https://www.instagram.com/stories/lea/3300000000/' }))).toBe(false);
    expect(istNeuAbrufbar(post('d', { link: 'https://example.com/video' }))).toBe(false);
    expect(istNeuAbrufbar(post('e', { kiStatus: 'laeuft' }))).toBe(false);
  });
});

describe('Wo der Button steht', () => {
  const einheit = {
    id: 'video:a', art: 'video', videoId: 'v-a', label: 'a', titel: 'a', erwartet: true, creator: { id: 'c1', name: 'Lea' },
    produktion: { id: 'p1', name: 'P1' }, linie: null, dateien: [], tags: { persona: [], ansatz: [], plattform: [] }
  };
  const modell = baueModell({ einheiten: [einheit], posts: [], kostenJeVideo: {}, produktionen: [{ id: 'p1', name: 'P1', linien: [] }] }, { ebene: 'kampagne' });

  it('Kampagnenseite: im Posts-Kopf direkt rechts neben „PDF-Export“', () => {
    const root = document.createElement('div');
    root.innerHTML = renderAnsicht(modell, neuerZustand({ ebene: 'kampagne' }), { team: true, unterreiter: false });
    const aktionen = root.querySelector('.auswertung-posts__aktionen');
    const knopf = aktionen.querySelector('[data-auswertung-alle-abrufen]');
    expect(knopf.previousElementSibling.hasAttribute('data-auswertung-pdf')).toBe(true);
    expect(knopf.nextElementSibling).toBeNull();
    expect(root.querySelector('[data-auswertung-kategorien] [data-auswertung-alle-abrufen]')).toBeNull();
  });

  it('Produktions-Tab: nicht im Inhalt, er sitzt in der Werkzeugleiste neben dem Ebenen-Umschalter', () => {
    const html = renderAnsicht(modell, neuerZustand(), { team: true, unterreiter: true });
    expect(html).not.toContain('data-auswertung-alle-abrufen');
  });
});

describe('rufeAlleAb', () => {
  it('höchstens drei Abrufe gleichzeitig, jeder Post genau einmal', async () => {
    let gleichzeitig = 0;
    let spitze = 0;
    const abruf = vi.fn(async (id) => {
      gleichzeitig += 1;
      spitze = Math.max(spitze, gleichzeitig);
      await new Promise(resolve => setTimeout(resolve, 5));
      gleichzeitig -= 1;
      return { id, frisch: true };
    });
    const posts = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(id => post(id));
    const stand = [];
    const ergebnis = await rufeAlleAb(posts, { abruf, onFortschritt: (n) => stand.push(n) });
    expect(spitze).toBe(3);
    expect(abruf.mock.calls.map(([id]) => id).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(ergebnis.aktualisiert).toHaveLength(7);
    expect(ergebnis.fehler).toEqual([]);
    expect(stand).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('ein gescheiterter Abruf stoppt die anderen nicht', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const abruf = vi.fn(async (id) => {
      if (id === 'b') throw new Error('Das Video ist privat');
      return { id };
    });
    const ergebnis = await rufeAlleAb([post('a'), post('b'), post('c')], { abruf });
    expect(ergebnis.aktualisiert.map(p => p.id).sort()).toEqual(['a', 'c']);
    expect(ergebnis.fehler).toHaveLength(1);
    expect(ergebnis.fehler[0].post.id).toBe('b');
    expect(ergebnis.fehler[0].error.message).toBe('Das Video ist privat');
  });
});

describe('Button', () => {
  let huelle;
  let toast;
  beforeEach(() => {
    toast = vi.fn();
    window.toastSystem = { show: toast };
    huelle = document.createElement('div');
    huelle.innerHTML = renderAlleAbrufen();
    document.body.appendChild(huelle);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    huelle.remove();
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  const knopf = () => huelle.querySelector('[data-auswertung-alle-abrufen]');
  const klick = () => knopf().click();
  const warte = () => new Promise(resolve => setTimeout(resolve, 0));

  it('zeigt Label und Icon', () => {
    expect(knopf().textContent.trim()).toBe('Alle Videos neu abrufen');
    expect(knopf().querySelector('svg')).not.toBeNull();
    expect(knopf().disabled).toBe(false);
  });

  it('ruft die abrufbaren Posts ab, zeigt den Stand und gibt die frischen Posts weiter', async () => {
    const stand = [];
    let freigabe;
    rufeLinkAb.mockImplementation((id) => new Promise(resolve => {
      stand.push(knopf().textContent.trim());
      if (id === 'a') freigabe = () => resolve({ id, frisch: true });
      else resolve({ id, frisch: true });
    }));
    const nachher = vi.fn();
    const loese = bindeAlleAbrufen(huelle, {
      posts: () => [post('a'), post('b'), post('x', { source: 'manuell' })],
      nachher
    });

    klick();
    await warte();
    expect(knopf().disabled).toBe(true);
    expect(knopf().classList.contains('is-laeuft')).toBe(true);
    expect(rufeLinkAb).toHaveBeenCalledTimes(2);
    expect(rufeLinkAb).not.toHaveBeenCalledWith('x');
    expect(knopf().textContent.trim()).toBe('Ruft ab · 1 von 2');

    klick();
    await warte();
    expect(rufeLinkAb).toHaveBeenCalledTimes(2);

    freigabe();
    await warte();
    await warte();
    expect(nachher).toHaveBeenCalledTimes(1);
    expect(nachher.mock.calls[0][0].map(p => p.id).sort()).toEqual(['a', 'b']);
    expect(knopf().disabled).toBe(false);
    expect(knopf().textContent.trim()).toBe('Alle Videos neu abrufen');
    const meldungen = toast.mock.calls.map(([text, typ]) => ({ text, typ }));
    expect(meldungen.at(-1)).toEqual({
      text: '2 Videos neu abgerufen. 1 Video übersprungen: kein abrufbarer Link oder von Hand erfasst.',
      typ: 'success'
    });
    loese();
  });

  it('meldet gescheiterte Abrufe als Warnung', async () => {
    rufeLinkAb.mockImplementation(async (id) => {
      if (id === 'b') throw new Error('Rate-Limit');
      return { id };
    });
    const loese = bindeAlleAbrufen(huelle, { posts: () => [post('a'), post('b')], nachher: vi.fn() });
    klick();
    await vi.waitFor(() => expect(knopf().disabled).toBe(false));
    expect(toast.mock.calls.at(-1)).toEqual(['1 von 2 Videos neu abgerufen, 1 Abruf fehlgeschlagen.', 'warning']);
    loese();
  });

  it('ohne abrufbaren Post kein Lauf und ein Hinweis', async () => {
    const nachher = vi.fn();
    const loese = bindeAlleAbrufen(huelle, { posts: () => [post('x', { source: 'manuell' }), post('y', { link: null })], nachher });
    klick();
    await warte();
    expect(rufeLinkAb).not.toHaveBeenCalled();
    expect(nachher).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith('Kein Video mit abrufbarem Link, das sich neu abrufen lässt.', 'info');
    expect(knopf().disabled).toBe(false);
    loese();
  });

  it('nach dem Lösen reagiert die Hülle nicht mehr', async () => {
    const loese = bindeAlleAbrufen(huelle, { posts: () => [post('a')], nachher: vi.fn() });
    loese();
    klick();
    await warte();
    expect(rufeLinkAb).not.toHaveBeenCalled();
  });
});
