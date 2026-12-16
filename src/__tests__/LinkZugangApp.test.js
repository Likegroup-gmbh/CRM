import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { initLinkZugang, ladeLinkListe, linkTokenAusHash, linkZugangSeiteHtml } from '../modules/share/LinkZugangApp.js';
import { sichereProfilUrl } from '../modules/share/linkZugangTabelle.js';

const TOKEN = 'a'.repeat(48);

const LISTE = {
  art: 'creator_list',
  titel: 'Food Q1',
  beschreibung: null,
  unternehmen: 'Acme',
  zeilen: [{
    name: 'Lisa <b>',
    instagram: { handle: 'lisa', url: 'https://www.instagram.com/lisa/' },
    tiktok: { handle: 'x', url: 'javascript:alert(1)' },
    followerInstagram: 12300,
    followerTiktok: null,
    engagement: 2.5,
    ort: 'Berlin',
    branchen: ['Food'],
  }],
};

function antwort(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe('Link-Zugang: Token und Laden', () => {
  it('liest nur 48 Hex-Zeichen aus dem Hash', () => {
    expect(linkTokenAusHash(`#${TOKEN.toUpperCase()}`)).toBe(TOKEN);
    expect(linkTokenAusHash('#abc')).toBeNull();
    expect(linkTokenAusHash(`#${TOKEN}&access_token=x`)).toBeNull();
    expect(linkTokenAusHash('')).toBeNull();
  });

  it('fragt share-view ohne Cookies und ohne Referer, nur mit dem anon-Key', async () => {
    const fetchImpl = vi.fn(async () => antwort(200, { liste: LISTE, kontoPfad: null }));
    const res = await ladeLinkListe(TOKEN, { fetchImpl, url: 'https://db', key: 'anon' });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://db/functions/v1/share-view');
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(init.headers).toMatchObject({ apikey: 'anon', Authorization: 'Bearer anon' });
    expect(JSON.parse(init.body)).toEqual({ action: 'read', token: TOKEN });
    expect(res).toEqual({ liste: LISTE, kontoPfad: null });
  });

  it('meldet codeNoetig, Serverfehler und Netzwerkfehler', async () => {
    expect(await ladeLinkListe(TOKEN, { fetchImpl: async () => antwort(200, { codeNoetig: true }) })).toEqual({ codeNoetig: true });
    expect(await ladeLinkListe(TOKEN, { fetchImpl: async () => antwort(403, { error: 'Dieser Zugang wurde widerrufen.' }) }))
      .toEqual({ fehler: 'Dieser Zugang wurde widerrufen.' });
    expect((await ladeLinkListe(TOKEN, { fetchImpl: async () => { throw new Error('offline'); } })).fehler).toMatch(/nicht geladen/);
  });
});

describe('Link-Zugang: Seite', () => {
  it('escaped Inhalte und verlinkt nur https-Profile mit noopener/noreferrer', () => {
    const div = document.createElement('div');
    div.innerHTML = linkZugangSeiteHtml(LISTE, null);
    expect(div.querySelector('.link-zugang__sub').textContent).toBe('Geteilte Masterliste · Acme');
    expect(div.querySelector('.link-zugang__name').innerHTML).toBe('Lisa &lt;b&gt;');
    const links = [...div.querySelectorAll('a')];
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('https://www.instagram.com/lisa/');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer nofollow');
    expect(div.querySelector('[data-link-konto]')).toBeNull();
  });

  it('bietet Konto-Login nur beim Casting an', () => {
    const div = document.createElement('div');
    div.innerHTML = linkZugangSeiteHtml({ ...LISTE, art: 'sourcing' }, '/castings/c1');
    expect(div.querySelector('[data-link-konto]')).not.toBeNull();
  });

  it('lässt nur https auf Instagram und TikTok als Profil-URL zu', () => {
    expect(sichereProfilUrl('https://www.tiktok.com/@max')).toBe('https://www.tiktok.com/@max');
    expect(sichereProfilUrl('http://www.instagram.com/lisa/')).toBeNull();
    expect(sichereProfilUrl('https://evil.com/')).toBeNull();
    expect(sichereProfilUrl('javascript:alert(1)')).toBeNull();
  });
});

describe('initLinkZugang', () => {
  let replace;

  beforeEach(() => {
    document.body.innerHTML = '<div id="login-root"></div><div id="app-root"></div>';
    replace = vi.fn();
    vi.stubGlobal('location', { ...window.location, replace, reload: vi.fn() });
    window.supabase = { auth: { getSession: async () => ({ data: { session: null } }) } };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.head.querySelectorAll('meta[name="referrer"], meta[name="robots"]').forEach((m) => m.remove());
  });

  it('zeigt ohne gültigen Token nur die Fehlermeldung, ohne Anfrage', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await initLinkZugang('#kaputt');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(document.getElementById('login-root').textContent).toMatch(/ungültig/);
    expect(document.getElementById('app-root').style.display).toBe('none');
  });

  it('leitet einen nachträglich mit Code versehenen Zugang auf /share/ weiter', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => antwort(200, { codeNoetig: true })));
    await initLinkZugang(`#${TOKEN}`);
    expect(replace).toHaveBeenCalledWith(`/share/${TOKEN}`);
  });

  it('rendert die Liste ohne Sitzung und setzt no-referrer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => antwort(200, { liste: LISTE, kontoPfad: '/creator-lists/l1' })));
    await initLinkZugang(`#${TOKEN}`);
    expect(document.querySelector('.link-zugang__titel').textContent).toBe('Food Q1');
    expect(document.head.querySelector('meta[name="referrer"]').getAttribute('content')).toBe('no-referrer');
    expect(replace).not.toHaveBeenCalled();
  });
});
