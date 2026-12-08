import { describe, it, expect, afterEach } from 'vitest';
import { renderCell } from './sourcingZelleKit.js';
import { icon } from '../core/icons/IconSystem.js';
import { setChipCellLoading } from '../core/components/chipCell.js';
import {
  applyProfilZelleState, findProfilZelle, renderAbrufButton
} from '../modules/creator-auswahl/sourcingProfilZelle.js';
import {
  PROFIL_PLATTFORMEN, istProfilLink, profilChipLabel
} from '../modules/creator-auswahl/sourcingProfilPlattformen.js';

const IG_URL = 'https://www.instagram.com/paulinemary/';
const TT_URL = 'https://www.tiktok.com/@lea.m';
const ABGERUFEN = '2026-07-20T10:00:00.000Z';

afterEach(() => {
  document.body.innerHTML = '';
});

const svgVon = (name) => {
  const host = document.createElement('div');
  host.innerHTML = icon(name);
  return host.innerHTML;
};

describe('Casting – Link-Zelle Instagram', () => {
  const zelle = (item) => renderCell('cp-col-link-ig', item).querySelector('.chip-cell');
  const stand = (item) => zelle(item).querySelector('.chip-cell__stand');

  it('haengt an keiner Hover-Toolbar, findet sich aber ueber Name und ID', () => {
    const cell = zelle({ link_instagram: IG_URL });

    expect(cell.dataset.hoverToolbar).toBeUndefined();
    expect(cell.dataset.chipCell).toBe(PROFIL_PLATTFORMEN.instagram.zelle);
    expect(cell.dataset.id).toBe('i1');
  });

  it('haelt die Roh-URL im Input und zeigt "Instagram-Profil" statt des Handles als Chip', () => {
    const cell = zelle({ link_instagram: IG_URL });

    expect(cell.querySelector('input[data-field="link_instagram"]').value).toBe(IG_URL);
    expect(cell.querySelector('.chip-cell__label').textContent).toBe('Instagram-Profil');
    expect(cell.querySelector('.chip-cell__chip').textContent).not.toContain('@paulinemary');
  });

  it('nennt den Handle aus dem Abruf im Tooltip, vor dem aus der URL', () => {
    // creator_auswahl_items hat keine Username-Spalte; der bestaetigte Handle
    // steckt in ig_stats und ist verlaesslicher als der Pfad einer getippten URL.
    const cell = zelle({
      link_instagram: 'https://www.instagram.com/altername/',
      ig_stats: { username: 'echtername' }
    });

    expect(cell.querySelector('.chip-cell__label').title).toBe('@echtername · in neuem Tab öffnen');
  });

  it('macht "Instagram-Profil" zum Link im neuen Tab, ohne eigenen Oeffnen-Button', () => {
    const cell = zelle({ link_instagram: IG_URL });
    const link = cell.querySelector('a.chip-cell__label--link');

    expect(cell.querySelector('[data-profil-abruf="instagram"]')).not.toBeNull();
    expect(link.textContent).toBe('Instagram-Profil');
    expect(link.getAttribute('href')).toBe(IG_URL);
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(cell.querySelector('.profil-oeffnen-btn')).toBeNull();
    // Der Link liegt im Chip, nicht in einem zweiten Link
    expect(cell.querySelectorAll('a')).toHaveLength(1);
  });

  it('macht aus einem reinen Handle einen absoluten Profil-Link und nennt ihn Profil', () => {
    // Ohne Schema wuerde der Browser /castings/<handle> relativ oeffnen
    const link = zelle({ link_instagram: 'paulinemary' }).querySelector('a.chip-cell__label--link');

    expect(link.getAttribute('href')).toBe('https://www.instagram.com/paulinemary');
    expect(link.textContent).toBe('Instagram-Profil');
  });

  it('laesst einem Beitrags-Link seine Beschriftung, er bleibt ein Link', () => {
    const reel = 'https://www.instagram.com/reel/DABC123/';
    const link = zelle({ link_instagram: reel }).querySelector('a.chip-cell__label--link');

    expect(link.textContent).toBe('Reel · DABC123');
    expect(link.getAttribute('href')).toBe(reel);
  });

  it('macht aus einem unbrauchbaren Link keinen Link', () => {
    const cell = zelle({ link_instagram: 'javascript:alert(1)' });

    expect(cell.querySelector('a')).toBeNull();
    expect(cell.querySelector('.chip-cell__label')).not.toBeNull();
  });

  it('versteckt ohne Link den Abruf-Button und die Stand-Zeile', () => {
    const cell = zelle({});

    expect(cell.querySelector('[data-profil-abruf]').hidden).toBe(true);
    expect(cell.querySelector('[data-chip-cell-chip]').hidden).toBe(true);
    expect(cell.querySelector('a')).toBeNull();
  });

  it('rendert unabhaengig vom Link-Zustand denselben Zellenaufbau', () => {
    // Der frueher springende Teil: Extern-Link existierte nur bei gesetzter URL
    // und hat den Input in der Breite verschoben.
    const aufbau = (item) => [...zelle(item).children]
      .map(el => `${el.tagName}.${el.className.replace(/\s*is-[a-z]+/g, '')}`);

    expect(aufbau({ link_instagram: IG_URL })).toEqual(aufbau({}));
    const aktionen = (item) => [...zelle(item).querySelector('[data-chip-cell-action]').children].map(el => el.tagName);
    expect(aktionen({ link_instagram: IG_URL })).toEqual(aktionen({}));
  });

  it('zeigt als Stand-Zeile "Nicht abgerufen", solange nichts geholt wurde', () => {
    const z = stand({ link_instagram: IG_URL });

    expect(z.classList.contains('is-offen')).toBe(true);
    expect(z.querySelector('.chip-cell__stand-text').textContent).toBe('Nicht abgerufen');
    expect(z.querySelector('.chip-cell__stand-aktion').textContent).toBe('Daten abrufen');
  });

  it('zeigt nach dem Abruf den Zeitpunkt in Kurzform', () => {
    const z = stand({ link_instagram: IG_URL, ig_fetched_at: ABGERUFEN });

    expect(z.classList.contains('is-abgerufen')).toBe(true);
    expect(z.querySelector('.chip-cell__stand-text').textContent).toMatch(/^\d{2}\.\d{2}\.(\d{2})?, \d{2}:\d{2}$/);
    expect(z.querySelector('.chip-cell__stand-aktion').textContent).toBe('Frisch abrufen');
  });

  it('nennt das Jahr nur bei einem Stand aus einem frueheren Jahr', () => {
    const text = (iso) => stand({ link_instagram: IG_URL, ig_fetched_at: iso })
      .querySelector('.chip-cell__stand-text').textContent;

    expect(text(new Date().toISOString())).toMatch(/^\d{2}\.\d{2}\., /);
    expect(text('2020-03-05T10:00:00.000Z')).toMatch(/^05\.03\.20, /);
  });

  it('zeigt bei einem Fehler den Grund statt des Standes', () => {
    const z = stand({ link_instagram: IG_URL, ig_fetched_at: ABGERUFEN, ig_fetch_error: 'Privates Profil' });

    expect(z.classList.contains('is-fehler')).toBe(true);
    expect(z.querySelector('.chip-cell__stand-text').textContent).toBe('Privates Profil');
    expect(z.querySelector('.chip-cell__stand-aktion').textContent).toBe('Erneut abrufen');
  });

  it('escaped den Fehlertext', () => {
    const z = stand({ link_instagram: IG_URL, ig_fetch_error: '<img src=x onerror=alert(1)>' });

    expect(z.querySelector('img')).toBeNull();
    expect(z.querySelector('.chip-cell__stand-text').textContent).toBe('<img src=x onerror=alert(1)>');
  });

  it('zeigt nach dem Abruf den Hover-Text zum Frisch-Abrufen am Button', () => {
    const btn = zelle({ link_instagram: IG_URL, ig_fetched_at: ABGERUFEN }).querySelector('[data-profil-abruf="instagram"]');

    expect(btn.getAttribute('aria-label')).toBe('Instagram-Daten frisch abrufen');
    expect(btn.title).toContain('frisch bei Instagram abrufen');
    expect(btn.classList.contains('is-refresh')).toBe(true);
  });

  it('zeigt in der Zelle in jedem Zustand den Refresh-Pfeil, der Drawer behaelt seine Icons', () => {
    const btn = (item) => zelle(item).querySelector('[data-profil-abruf="instagram"]');

    expect(btn({ link_instagram: IG_URL }).innerHTML).toBe(svgVon('refresh'));
    expect(btn({ link_instagram: IG_URL, ig_fetch_error: 'x' }).innerHTML).toBe(svgVon('refresh'));

    const drawer = document.createElement('div');
    drawer.innerHTML = renderAbrufButton({ id: 'i1', link_instagram: IG_URL }, 'instagram');
    expect(drawer.querySelector('button').innerHTML).toBe(svgVon('check'));
  });

  it('faerbt den Abruf-Button nach dem Zustand', () => {
    const cls = (item) => zelle(item).querySelector('[data-profil-abruf="instagram"]').className;

    expect(cls({})).toContain('is-empty');
    expect(cls({ link_instagram: IG_URL })).not.toContain('is-refresh');
    expect(cls({ link_instagram: IG_URL, ig_fetched_at: ABGERUFEN })).toContain('is-refresh');
    expect(cls({ link_instagram: IG_URL, ig_fetch_error: 'Profil nicht gefunden' })).toContain('is-error');
  });

  it('zeigt Kunden "Instagram-Profil" als anklickbaren Link, das Icon setzt die Zeile', () => {
    const cell = renderCell('cp-col-link-ig', { link_instagram: IG_URL }, { isKunde: true });

    expect(cell.querySelector('.chip-cell')).toBeNull();
    const link = cell.querySelector('a.chip-cell__chip--static');
    expect(link.getAttribute('href')).toBe(IG_URL);
    expect(link.querySelector('svg')).toBeNull();
    expect(link.textContent).toBe('Instagram-Profil');
    // Der Chip ist selbst der Link, darin steckt kein zweiter
    expect(cell.querySelectorAll('a')).toHaveLength(1);
  });

  it('zieht Chip, Stand-Zeile und Buttons nach einer Eingabe im Feld nach', () => {
    // Ohne das bleibt die Zelle nach dem Einfuegen eines Links optisch leer
    const cell = zelle({});

    applyProfilZelleState(cell, { id: 'i1', link_instagram: IG_URL }, 'instagram');

    expect(cell.querySelector('[data-chip-cell-chip]').hidden).toBe(false);
    expect(cell.querySelector('.chip-cell__label').textContent).toBe('Instagram-Profil');
    expect(cell.querySelector('a.chip-cell__label--link').getAttribute('href')).toBe(IG_URL);
    expect(cell.querySelector('.chip-cell__stand-text').textContent).toBe('Nicht abgerufen');
    expect(cell.querySelector('[data-profil-abruf="instagram"]').hidden).toBe(false);
    expect(cell.querySelector('[data-profil-abruf="instagram"]').classList.contains('is-empty')).toBe(false);
  });

  it('nimmt beim Leeren des Links Chip und Abruf-Button wieder weg', () => {
    const cell = zelle({ link_instagram: IG_URL });

    applyProfilZelleState(cell, { id: 'i1' }, 'instagram');

    expect(cell.querySelector('[data-chip-cell-chip]').hidden).toBe(true);
    expect(cell.querySelector('[data-profil-abruf]').hidden).toBe(true);
    expect(cell.querySelector('a')).toBeNull();
  });

  it('zeigt waehrend des Abrufs den Ladezustand an der Zelle', () => {
    const cell = zelle({ link_instagram: IG_URL });

    setChipCellLoading(cell, true);
    expect(cell.classList.contains('is-loading')).toBe(true);

    setChipCellLoading(cell, false);
    expect(cell.classList.contains('is-loading')).toBe(false);
  });
});

describe('Casting – Beschriftung des Profil-Links', () => {
  it('erkennt Profil-URLs und reine Handles als Profil, Beitraege und fremde Links nicht', () => {
    for (const profil of [IG_URL, 'instagram.com/paulinemary', 'paulinemary', '@paulinemary', TT_URL]) {
      expect(istProfilLink(profil), profil).toBe(true);
    }
    for (const anders of ['', null, 'https://www.instagram.com/reel/DABC123/',
      'https://www.tiktok.com/@lea.m/video/7123456789', 'https://example.com/x', 'https://www.instagram.com']) {
      expect(istProfilLink(anders), String(anders)).toBe(false);
    }
  });

  it('nennt ein Profil "Instagram-Profil" bzw. "TikTok-Profil", sonst gilt die Standardbeschriftung', () => {
    expect(profilChipLabel(IG_URL, 'instagram')).toBe('Instagram-Profil');
    expect(profilChipLabel(TT_URL, 'tiktok')).toBe('TikTok-Profil');
    expect(profilChipLabel('https://www.instagram.com/reel/DABC123/', 'instagram')).toBeUndefined();
  });
});

describe('Casting – Link-Zelle TikTok', () => {
  const zelle = (item) => renderCell('cp-col-link-tt', item).querySelector('.chip-cell');
  const button = (item) => zelle(item).querySelector('[data-profil-abruf="tiktok"]');

  it('nutzt dieselbe Zelle mit eigenem Feld, eigenem Namen und Abruf-Button', () => {
    const cell = zelle({ link_tiktok: TT_URL });

    expect(cell.dataset.chipCell).toBe(PROFIL_PLATTFORMEN.tiktok.zelle);
    expect(cell.dataset.hoverToolbar).toBeUndefined();
    expect(cell.querySelector('input[data-field="link_tiktok"]').value).toBe(TT_URL);
    expect(cell.querySelector('.chip-cell__label').textContent).toBe('TikTok-Profil');
    expect(button({ link_tiktok: TT_URL }).dataset.itemId).toBe('i1');
    expect(button({}).hidden).toBe(true);
  });

  it('oeffnet das TikTok-Profil im neuen Tab ueber "TikTok-Profil"', () => {
    const link = zelle({ link_tiktok: TT_URL }).querySelector('a.chip-cell__label--link');

    expect(link.textContent).toBe('TikTok-Profil');
    expect(link.getAttribute('href')).toBe(TT_URL);
    expect(link.target).toBe('_blank');
    expect(link.rel).toContain('noopener');
    expect(zelle({ link_tiktok: TT_URL }).querySelector('.profil-oeffnen-btn')).toBeNull();
  });

  it('nimmt den Handle aus dem letzten Abruf und zeigt dessen Zustand', () => {
    expect(zelle({ link_tiktok: TT_URL, tt_stats: { username: 'echt' } }).querySelector('.chip-cell__label').title).toBe('@echt · in neuem Tab öffnen');

    const frisch = button({ link_tiktok: TT_URL, tt_fetched_at: ABGERUFEN });
    expect(frisch.classList.contains('is-refresh')).toBe(true);
    expect(frisch.getAttribute('aria-label')).toBe('TikTok-Daten frisch abrufen');
    expect(button({ link_tiktok: TT_URL, tt_fetch_error: 'Profil ist privat' }).title).toBe('Abruf fehlgeschlagen: Profil ist privat');
    // Instagram-Zustand faerbt die TikTok-Zelle nicht
    expect(button({ link_tiktok: TT_URL, ig_fetch_error: 'x' }).className).not.toContain('is-error');
  });

  it('zeigt die Stand-Zeile aus den TikTok-Feldern', () => {
    const text = (item) => zelle(item).querySelector('.chip-cell__stand-text').textContent;

    expect(text({ link_tiktok: TT_URL, ig_fetched_at: ABGERUFEN })).toBe('Nicht abgerufen');
    expect(text({ link_tiktok: TT_URL, tt_fetched_at: ABGERUFEN })).toMatch(/^\d{2}\.\d{2}\./);
    expect(text({ link_tiktok: TT_URL, tt_fetch_error: 'Profil ist privat' })).toBe('Profil ist privat');
  });

  it('findet die Zelle ueber Plattform und Zeilen-ID, ohne die Instagram-Zelle zu treffen', () => {
    document.body.append(
      renderCell('cp-col-link-ig', { link_instagram: IG_URL }),
      renderCell('cp-col-link-tt', { link_tiktok: TT_URL })
    );

    expect(findProfilZelle('i1', 'tiktok').querySelector('input').dataset.field).toBe('link_tiktok');
    expect(findProfilZelle('i1', 'instagram').querySelector('input').dataset.field).toBe('link_instagram');
    expect(findProfilZelle('x9', 'tiktok')).toBeNull();
  });
});
