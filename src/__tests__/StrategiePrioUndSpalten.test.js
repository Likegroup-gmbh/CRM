import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderItemRow, renderItemsTable, reorderStrategieItemsByKategorien } from '../modules/strategie/StrategieDetailRenderer.js';
import { bindTextClipEvents, syncRowTextClips } from '../modules/strategie/strategieTextClip.js';
import {
  getStrategiePrio,
  buildStrategiePrioUpdates,
  isStrategiePrio
} from '../modules/strategie/strategiePrioOptions.js';
import {
  isFixedColumnVisible,
  setFixedColumnVisibility
} from '../modules/strategie/strategieColumns.js';
import { standardBeweglicheSpalten } from '../modules/strategie/strategieSpaltenfolge.js';
import { strategieKategorienPflege } from '../modules/strategie/strategieKategorienPflege.js';
import { renderKategorienListe } from '../core/table/kategorienMenueRender.js';
import { strategieService } from '../modules/strategie/StrategieService.js';
import { ALTSPALTEN, ALTSPALTEN_EIN } from './strategieSpaltenTestKit.js';

const FLAGS = ['prio_1', 'prio_2', 'nicht_umsetzen'];

// Diese Spalten sind standardmaessig aus; die Zellen-Tests blenden sie explizit ein.
const TEXTSPALTEN_EIN = ALTSPALTEN_EIN;

function detailStub(overrides = {}) {
  return {
    isKunde: false,
    canEdit: true,
    hiddenColumns: TEXTSPALTEN_EIN,
    customColumns: null,
    items: [],
    getTeilbereicheFromStrategie: () => ['A'],
    ...overrides
  };
}

function renderRow(item, detailOverrides = {}) {
  const html = renderItemRow(detailStub(detailOverrides), { id: 'i1', ...item }, 0);
  return new DOMParser().parseFromString(`<table><tbody>${html}</tbody></table>`, 'text/html');
}

beforeEach(() => {
  window.isGastReadonly = () => false;
  window.ActionsDropdown = { getHeroIcon: () => '' };
});

describe('getStrategiePrio – Rangfolge bei Altdaten mit mehreren Flags', () => {
  it('faellt ohne gesetztes Flag auf "offen" zurueck', () => {
    expect(getStrategiePrio({})).toBe('offen');
    expect(getStrategiePrio(null)).toBe('offen');
  });

  it('liefert das einzeln gesetzte Flag', () => {
    expect(getStrategiePrio({ prio_1: true })).toBe('prio_1');
    expect(getStrategiePrio({ prio_2: true })).toBe('prio_2');
    expect(getStrategiePrio({ nicht_umsetzen: true })).toBe('nicht_umsetzen');
  });

  it('bevorzugt "Nicht umsetzen", dann Prio 1', () => {
    expect(getStrategiePrio({ nicht_umsetzen: true, prio_1: true, prio_2: true })).toBe('nicht_umsetzen');
    expect(getStrategiePrio({ prio_1: true, prio_2: true })).toBe('prio_1');
  });
});

describe('buildStrategiePrioUpdates', () => {
  it('setzt je Wert genau ein Flag und nimmt die anderen zurueck', () => {
    for (const flag of FLAGS) {
      const updates = buildStrategiePrioUpdates(flag);
      expect(FLAGS.filter(f => updates[f] === true)).toEqual([flag]);
      expect(Object.keys(updates).sort()).toEqual([...FLAGS].sort());
    }
  });

  it('raeumt bei "offen" alle Flags ab', () => {
    expect(buildStrategiePrioUpdates('offen')).toEqual({
      prio_1: false,
      prio_2: false,
      nicht_umsetzen: false
    });
  });

  it('erkennt nur bekannte Werte', () => {
    expect(isStrategiePrio('prio_1')).toBe(true);
    expect(isStrategiePrio('offen')).toBe(true);
    expect(isStrategiePrio('quatsch')).toBe(false);
  });
});

describe('Sichtbarkeit der festen Spalten', () => {
  it('zeigt normale Spalten ohne Eintrag und versteckt sie mit "fixed:"', () => {
    expect(isFixedColumnVisible([], 'produkt')).toBe(true);
    expect(isFixedColumnVisible([], 'entscheidung')).toBe(true);
    expect(isFixedColumnVisible(['fixed:produkt'], 'produkt')).toBe(false);
    expect(isFixedColumnVisible(['fixed:entscheidung'], 'entscheidung')).toBe(false);
  });

  it('blendet die Altspalten standardmaessig aus (Entwurf O4, Inhalt liegt im Drawer)', () => {
    for (const key of ALTSPALTEN) {
      expect(isFixedColumnVisible([], key)).toBe(false);
      expect(isFixedColumnVisible([`show:fixed:${key}`], key)).toBe(true);
    }
  });

  it('zeigt die Beschreibung standardmaessig und versteckt sie mit "fixed:"', () => {
    expect(isFixedColumnVisible([], 'beschreibung')).toBe(true);
    expect(isFixedColumnVisible(['fixed:beschreibung'], 'beschreibung')).toBe(false);
  });

  it('laesst nach dem Umschalten nie widerspruechliche Eintraege zurueck', () => {
    let hidden = ['custom:abc'];

    hidden = setFixedColumnVisibility(hidden, 'transkript', true);
    expect(isFixedColumnVisible(hidden, 'transkript')).toBe(true);
    // Pro Spalte hoechstens ein Eintrag - nie "fixed:" und "show:fixed:" zugleich
    expect(hidden.filter(e => e.includes('transkript'))).toHaveLength(1);

    // Auch das Zurückschalten auf den Standard bleibt ausdrücklich (ADR 0098)
    hidden = setFixedColumnVisibility(hidden, 'transkript', false);
    expect(isFixedColumnVisible(hidden, 'transkript')).toBe(false);
    expect(hidden.filter(e => e.includes('transkript'))).toEqual(['fixed:transkript']);

    hidden = setFixedColumnVisibility(hidden, 'prio', false);
    expect(isFixedColumnVisible(hidden, 'prio')).toBe(false);

    // Eigene Spalten bleiben unberuehrt
    expect(hidden).toContain('custom:abc');
  });
});

describe('renderItemRow – Skript-Freigabe ohne Creator', () => {
  // Mit sichtbarer Spalte Entscheidung steht Freigeben dort, im Menü nur ohne sie.
  function freigabeAction(item) {
    const doc = renderRow(item, { hiddenColumns: [...TEXTSPALTEN_EIN, 'fixed:entscheidung'] });
    return doc.querySelector('[data-action="toggle-skript-freigabe"]');
  }

  it('gibt die Aktion ohne Casting-Eintrag frei', () => {
    const action = freigabeAction({ skript_freigabe: false });
    expect(action).toBeTruthy();
    expect(action.classList.contains('action-disabled')).toBe(false);
    expect(action.textContent).toContain('Für Skript freigeben');
    expect(action.getAttribute('title')).toBe('Für Skript freigeben');
  });

  it('sperrt die Aktion bei „Nicht umsetzen“', () => {
    const action = freigabeAction({ nicht_umsetzen: true, skript_freigabe: false });
    expect(action.classList.contains('action-disabled')).toBe(true);
    expect(action.getAttribute('title')).toBe('Zuerst „Nicht umsetzen“ deaktivieren');
  });

  it('lässt eine bestehende Freigabe zurücknehmen', () => {
    const action = freigabeAction({ skript_freigabe: true });
    expect(action.classList.contains('action-disabled')).toBe(false);
    expect(action.textContent).toContain('Skript-Freigabe zurücknehmen');
  });
});

describe('renderItemRow – Prio-Select statt drei Checkboxen', () => {
  it('rendert ein Select mit dem aktuellen Wert', () => {
    const doc = renderRow({ prio_1: true });
    const select = doc.querySelector('td.col-prio .table-select');

    expect(select).toBeTruthy();
    expect(select.dataset.field).toBe('strategie_prio');
    expect(select.dataset.value).toBe('prio_1');
    expect(select.querySelector('.table-select__label').textContent.trim()).toBe('Prio 1');
  });

  it('hat keine Checkboxen mehr fuer die Prio-Flags', () => {
    const doc = renderRow({ prio_1: true });
    for (const flag of FLAGS) {
      expect(doc.querySelector(`input[data-field="${flag}"]`)).toBeNull();
    }
  });

  it('bleibt fuer Kunden klickbar - die Prio ist Kundenfeedback', () => {
    const doc = renderRow({ prio_2: true }, { isKunde: true });
    expect(doc.querySelector('td.col-prio button.table-select__trigger')).not.toBeNull();
    expect(doc.querySelector('td.col-prio .table-select__trigger--disabled')).toBeNull();
  });
});

describe('renderItemRow – Transkript, Caption und KI-Tag', () => {
  it('zeigt den Volltext in einer Textarea', () => {
    const doc = renderRow({ transkript: 'Hallo Welt', transkript_quelle: 'whisper' });
    const zelle = doc.querySelector('td.col-transkript');
    const textarea = zelle.querySelector('textarea[data-field="transkript"]');

    expect(textarea.dataset.itemId).toBe('i1');
    expect(textarea.textContent).toBe('Hallo Welt');
  });

  it('rendert leere Felder als leere Textareas', () => {
    const doc = renderRow({ transkript: null, caption: '' });

    expect(doc.querySelector('td.col-transkript textarea[data-field="transkript"]').textContent).toBe('');
    expect(doc.querySelector('td.col-caption textarea[data-field="caption"]')).toBeTruthy();
  });

  it('stellt Transkript und Caption fuer Kunden readonly dar', () => {
    const doc = renderRow({ transkript: 'Hallo', caption: 'Welt' }, { isKunde: true });

    expect(doc.querySelector('td.col-transkript textarea')).toBeNull();
    expect(doc.querySelector('td.col-transkript .cell-text-readonly').textContent).toBe('Hallo');
    expect(doc.querySelector('td.col-caption .cell-text-readonly').textContent).toBe('Welt');
  });

});

describe('renderItemRow – Fortschritt der Hintergrund-Verarbeitung', () => {
  it('zeigt den aktuellen Schritt im Klartext', () => {
    const doc = renderRow({ video_link: 'https://tiktok.com/x', verarbeitung_status: 'processing', verarbeitung_step: 'whisper' });
    expect(doc.querySelector('.verarbeitung-status--laeuft').textContent).toContain('Transkription');
  });

  it('nennt wartende Items die Warteschlange', () => {
    const doc = renderRow({ video_link: 'https://tiktok.com/x', verarbeitung_status: 'pending' });
    expect(doc.querySelector('.verarbeitung-status--laeuft').textContent).toContain('Warteschlange');
  });

  it('haengt den Fehlertext an den Hinweis und behaelt den Screenshot', () => {
    const doc = renderRow({
      video_link: 'https://tiktok.com/x',
      screenshot_url: 'https://cdn/bild.jpg',
      verarbeitung_status: 'error',
      verarbeitung_fehler: 'Transkript: Whisper fehlgeschlagen'
    });

    expect(doc.querySelector('img.strategie-screenshot')).toBeTruthy();
    const fehler = doc.querySelector('.verarbeitung-status--fehler');
    expect(fehler.getAttribute('title')).toBe('Transkript: Whisper fehlgeschlagen');
    expect(fehler.querySelector('.verarbeitung-fehler-text').textContent).toBe('Transkript: Whisper fehlgeschlagen');
  });

  it('zeigt einen Adaptionsfehler als Hinweis, ohne den Lauf als fehlgeschlagen zu markieren', () => {
    const doc = renderRow({
      video_link: 'https://tiktok.com/x',
      screenshot_url: 'https://cdn/bild.jpg',
      verarbeitung_status: 'done',
      verarbeitung_fehler: 'Kundenadaption: Die KI hat keine Kundenadaption geliefert'
    });
    expect(doc.querySelector('.verarbeitung-status--fehler')).toBeNull();
    expect(doc.querySelector('.verarbeitung-status--hinweis').textContent)
      .toBe('Kundenadaption: Die KI hat keine Kundenadaption geliefert');
  });

  it('zeigt nichts an, wenn die Verarbeitung durch ist', () => {
    const doc = renderRow({ video_link: 'https://tiktok.com/x', screenshot_url: 'https://cdn/bild.jpg', verarbeitung_status: 'done' });
    expect(doc.querySelector('.verarbeitung-status')).toBeNull();
  });

  it('bietet "Neu verarbeiten" nur fuer Items mit Video an', () => {
    expect(renderRow({ video_link: 'https://tiktok.com/x' }).querySelector('[data-action="reprocess-item"]')).toBeTruthy();
    expect(renderRow({ video_link: null }).querySelector('[data-action="reprocess-item"]')).toBeNull();
  });

  it('zeigt Umsetzungsvorgabe und Kundenadaption, die Vorgabe nur fuer das Team', () => {
    const team = renderRow({
      video_link: 'https://tiktok.com/x',
      umsetzungsvorgabe: 'Nur die Hook',
      kundenadaption: 'So laeuft es.',
      transkript: 'Hook'
    });
    expect(team.querySelector('textarea[data-field="umsetzungsvorgabe"]').textContent).toBe('Nur die Hook');
    expect(team.querySelector('textarea[data-field="kundenadaption"]').textContent).toBe('So laeuft es.');
    expect(team.querySelector('[data-action="generiere-kundenadaption"]').classList.contains('action-disabled')).toBe(false);

    const kunde = renderRow({
      video_link: 'https://tiktok.com/x',
      umsetzungsvorgabe: 'Nur die Hook',
      kundenadaption: 'So laeuft es.'
    }, { isKunde: true });
    expect(kunde.querySelector('td.col-umsetzungsvorgabe')).toBeNull();
    expect(kunde.querySelector('td.col-kundenadaption .cell-text-readonly').textContent).toBe('So laeuft es.');
    expect(kunde.querySelector('[data-action="generiere-kundenadaption"]')).toBeNull();
  });

  it('sperrt die Vorgabe an einer Idee und Neu generieren ohne Transkript', () => {
    const idee = renderRow({ video_link: null, umsetzungsvorgabe: 'sollte leer sein' });
    expect(idee.querySelector('textarea[data-field="umsetzungsvorgabe"]').hasAttribute('readonly')).toBe(true);
    expect(idee.querySelector('[data-action="generiere-kundenadaption"]')).toBeNull();

    const ohneTranskript = renderRow({
      video_link: 'https://tiktok.com/x',
      umsetzungsvorgabe: 'Hook'
    });
    expect(ohneTranskript.querySelector('[data-action="generiere-kundenadaption"]').classList.contains('action-disabled')).toBe(true);
  });

  it('sperrt Kundenadaption und Vorgabe an einem Videoidee-Vorschlag', () => {
    const doc = renderRow({ ist_vorschlag: true, video_link: null });
    expect(doc.querySelector('textarea[data-field="kundenadaption"]').hasAttribute('readonly')).toBe(true);
    expect(doc.querySelector('textarea[data-field="umsetzungsvorgabe"]').hasAttribute('readonly')).toBe(true);
  });

  it('zeigt bei Ideen ohne Link den Platzhalter, auch wenn ein Screenshot haengen geblieben ist', () => {
    const doc = renderRow({
      video_link: null,
      screenshot_url: 'https://cdn/bild.jpg'
    });

    expect(doc.querySelector('img.strategie-screenshot')).toBeNull();
    expect(doc.querySelector('.idea-placeholder')).toBeTruthy();
    expect(doc.querySelector('.idea-placeholder').textContent).toContain('Idee');
  });
});

describe('renderItemsTable – Kopfzeile und colspan', () => {
  const items = [{ id: 'i1', teilbereich: 'A' }];

  it('fuehrt Prio 1, Prio 2 und Nicht umsetzen zu einer Spalte zusammen', () => {
    const html = renderItemsTable(detailStub({ items }));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const header = [...doc.querySelectorAll('thead th')].map(th => th.textContent.trim());

    expect(header).toContain('Prio');
    expect(header).not.toContain('Prio 1');
    expect(header).not.toContain('Nicht umsetzen');
  });

  it('zaehlt den colspan der Gruppenzeile aus den sichtbaren Spalten', () => {
    const detail = detailStub({ items, hiddenColumns: ['show:fixed:transkript'] });
    const doc = new DOMParser().parseFromString(renderItemsTable(detail), 'text/html');

    const spalten = doc.querySelectorAll('thead th').length;
    const gruppe = doc.querySelector('.category-header-cell');
    expect(Number(gruppe.getAttribute('colspan'))).toBe(spalten);
  });

  it('setzt Status direkt nach Prio', () => {
    const html = renderItemsTable(detailStub({ items }));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const header = [...doc.querySelectorAll('thead th')].map(th => th.textContent.trim());
    const prio = header.indexOf('Prio');

    expect(header[prio + 1]).toBe('Status');
    expect(header[prio + 2]).toBe('Umsetzen');
  });

  it('stellt Spalten in der gespeicherten Reihenfolge', () => {
    const folge = standardBeweglicheSpalten();
    const prio = folge.indexOf('col-prio');
    const status = folge.indexOf('col-status');
    [folge[prio], folge[status]] = [folge[status], folge[prio]];

    const html = renderItemsTable(detailStub({ items, columnOrder: folge }));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const header = [...doc.querySelectorAll('thead th')].map(th => th.className);
    const zellen = [...doc.querySelector('tr.item-row').children].map(td =>
      [...td.classList].find(cls => cls.startsWith('col-'))
    );

    expect(header.indexOf('col-status')).toBeLessThan(header.indexOf('col-prio'));
    expect(zellen.indexOf('col-status')).toBeLessThan(zellen.indexOf('col-prio'));
    expect(header.indexOf('col-plattform')).toBeLessThan(header.indexOf('col-status'));
    expect(header.at(-1)).toBe('col-actions');
  });

  it('setzt eine eigene Spalte an die gespeicherte Stelle', () => {
    const detail = detailStub({
      items,
      columnOrder: ['custom:abc', ...standardBeweglicheSpalten()],
      customColumns: {
        getOrderedColumns: () => [{ id: 'abc', name: 'Notiz', visible_for_kunden: true }],
        visibleCount: () => 1,
        renderHeaders: () => '<th class="entity-custom-col-header" data-custom-col-id="custom:abc">Notiz</th>',
        renderCells: () => '<td class="entity-custom-cell" data-custom-col-id="custom:abc"></td>'
      }
    });
    const doc = new DOMParser().parseFromString(renderItemsTable(detail), 'text/html');
    const ids = [...doc.querySelectorAll('thead th')].map(th =>
      th.dataset.customColId || [...th.classList].find(cls => cls.startsWith('col-'))
    );

    expect(ids[ids.indexOf('col-creator') + 1]).toBe('custom:abc');
  });

  it('hat Plattform und keinen separaten Link-Header', () => {
    const html = renderItemsTable(detailStub({ items }));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const header = [...doc.querySelectorAll('thead th')].map(th => th.textContent.trim());

    expect(header).toContain('Plattform');
    expect(header).not.toContain('Link');
    expect(doc.querySelector('th.col-link')).toBeNull();
  });
});

describe('renderItemRow – Skript-Freigabe ohne Creator', () => {
  // Mit sichtbarer Spalte Entscheidung steht Freigeben dort, im Menü nur ohne sie.
  function freigabeAction(item) {
    const doc = renderRow(item, { hiddenColumns: [...TEXTSPALTEN_EIN, 'fixed:entscheidung'] });
    return doc.querySelector('[data-action="toggle-skript-freigabe"]');
  }

  it('gibt die Aktion ohne Casting-Eintrag frei', () => {
    const action = freigabeAction({ skript_freigabe: false });
    expect(action).toBeTruthy();
    expect(action.classList.contains('action-disabled')).toBe(false);
    expect(action.textContent).toContain('Für Skript freigeben');
    expect(action.getAttribute('title')).toBe('Für Skript freigeben');
  });

  it('sperrt die Aktion bei „Nicht umsetzen“', () => {
    const action = freigabeAction({ nicht_umsetzen: true, skript_freigabe: false });
    expect(action.classList.contains('action-disabled')).toBe(true);
    expect(action.getAttribute('title')).toBe('Zuerst „Nicht umsetzen“ deaktivieren');
  });
});

describe('renderItemRow – Skript-Freigabe als Status', () => {
  it('zeigt den Badge, wenn die Videoidee für ein Skript freigegeben ist', () => {
    const doc = renderRow({ skript_freigabe: true });
    const badge = doc.querySelector('td.col-status .status-badge');

    expect(badge).toBeTruthy();
    expect(badge.classList.contains('success')).toBe(true);
    expect(badge.textContent).toBe('Freigegeben');
    expect(doc.querySelector('.strategie-skript-badge')).toBeNull();
    expect(doc.querySelector('.item-skript-freigabe')).toBeNull();
  });

  it('zeigt einen Gedankenstrich, wenn die Freigabe fehlt', () => {
    const doc = renderRow({ skript_freigabe: false });

    expect(doc.querySelector('td.col-status .status-badge')).toBeNull();
    expect(doc.querySelector('td.col-status').textContent.trim()).toBe('–');
  });

  it('blendet die Spalte für den Kunden aus', () => {
    const doc = renderRow({ skript_freigabe: true }, { isKunde: true });
    const html = renderItemsTable(detailStub({
      isKunde: true,
      items: [{ id: 'i1', teilbereich: 'A', skript_freigabe: true }]
    }));
    const table = new DOMParser().parseFromString(html, 'text/html');

    expect(doc.querySelector('td.col-status')).toBeNull();
    expect(doc.querySelector('.strategie-skript-badge')).toBeNull();
    expect([...table.querySelectorAll('thead th')].map(th => th.textContent.trim())).not.toContain('Status');
  });
});

describe('renderItemRow – Plattform als Link', () => {
  it('macht das Plattform-Icon zum Link', () => {
    const doc = renderRow({ video_link: 'https://tiktok.com/x', plattform: 'tiktok' });
    const link = doc.querySelector('td.col-plattform a.strategie-platform-link');

    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toBe('https://tiktok.com/x');
    expect(doc.querySelector('.strategie-ext-link')).toBeNull();
    expect(doc.querySelector('td.col-link')).toBeNull();
  });

  it('nimmt bei unbekannter Plattform das Fallback-Icon', () => {
    const doc = renderRow({ video_link: 'https://example.com/x', plattform: 'other' });
    const link = doc.querySelector('td.col-plattform a.strategie-platform-link');

    expect(link).toBeTruthy();
    expect(link.innerHTML.trim().length).toBeGreaterThan(0);
  });

  it('zeigt bei Ideen ohne URL einen Gedankenstrich', () => {
    const doc = renderRow({ video_link: null });
    expect(doc.querySelector('td.col-plattform .strategie-cell-muted').textContent).toBe('-');
    expect(doc.querySelector('td.col-plattform a')).toBeNull();
  });
});

describe('renderItemRow – Text-Clips', () => {
  it('packt die langen Textspalten in einen Clip mit Auge, die Beschreibung ist ein Zellenfeld', () => {
    const doc = renderRow({
      kurzbeschreibung: 'B',
      umsetzungsvorgabe: 'U',
      kundenadaption: 'K',
      transkript: 'T',
      caption: 'C'
    });
    expect(doc.querySelector('td.col-beschreibung textarea.konzept-feld').value).toBe('B');

    for (const sel of [
      'td.col-umsetzungsvorgabe',
      'td.col-kundenadaption',
      'td.col-transkript',
      'td.col-caption'
    ]) {
      const clip = doc.querySelector(`${sel} .strategie-text-clip`);
      const eye = clip.querySelector('.strategie-text-clip__eye');
      expect(clip).toBeTruthy();
      expect(clip.querySelector('.strategie-text-clip__body').hidden).toBe(false);
      expect(eye.hidden).toBe(true);
      expect(eye.getAttribute('aria-label')).toBe('Mehr anzeigen');
      expect(eye.querySelector('use').getAttribute('href')).toBe('#crm-icon-eye');
    }

    const open = doc.querySelector('[data-action="open-videoidee"]');
    expect(open).toBeTruthy();
    expect(open.getAttribute('aria-label')).toBe('Videoidee öffnen');
  });
});

describe('strategieTextClip', () => {
  it('setzt is-truncated wenn der Inhalt die Clip-Hoehe sprengt', () => {
    const doc = renderRow({ transkript: 'Lang' });
    const clip = doc.querySelector('td.col-transkript .strategie-text-clip');
    const body = clip.querySelector('.strategie-text-clip__body');
    const textarea = clip.querySelector('textarea');

    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, value: 200 });
    Object.defineProperty(body, 'clientHeight', { configurable: true, value: 50 });

    syncRowTextClips(clip.closest('tr'));

    expect(clip.classList.contains('is-truncated')).toBe(true);
    expect(clip.classList.contains('is-expanded')).toBe(false);
    expect(clip.closest('tr').classList.contains('has-expanded-text')).toBe(false);
    const eye = clip.querySelector('.strategie-text-clip__eye');
    expect(eye.hidden).toBe(false);
    expect(eye.getAttribute('aria-label')).toBe('Mehr anzeigen');
  });

  it('laesst kurzen Text ungeklappt', () => {
    const doc = renderRow({ beschreibung: 'Kurz', transkript: 'Auch kurz', caption: 'C' });
    const row = doc.querySelector('tr.item-row');
    syncRowTextClips(row);
    expect(row.querySelector('.is-truncated')).toBeNull();
    expect(row.querySelectorAll('.strategie-text-clip__eye:not([hidden])')).toHaveLength(0);
  });

  it('fährt per Auge aus und wieder ein', () => {
    const html = renderItemRow(detailStub(), { id: 'i1', caption: 'Kurz', transkript: 'Lang' }, 0);
    document.body.innerHTML = `<table class="strategie-items-table"><tbody>${html}</tbody></table>`;
    const row = document.querySelector('tr.item-row');
    const clip = row.querySelector('td.col-transkript .strategie-text-clip');
    const body = clip.querySelector('.strategie-text-clip__body');
    const textarea = clip.querySelector('textarea');
    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, get: () => 220 });
    Object.defineProperty(body, 'clientHeight', { configurable: true, get: () => 80 });
    syncRowTextClips(row);

    const detail = { _tableEventListeners: new Set() };
    bindTextClipEvents(detail);
    const eye = clip.querySelector('.strategie-text-clip__eye');
    eye.querySelector('svg').dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(clip.classList.contains('is-expanded')).toBe(true);
    expect(clip.classList.contains('is-truncated')).toBe(false);
    expect(row.classList.contains('has-expanded-text')).toBe(true);
    expect(eye.getAttribute('aria-label')).toBe('Weniger anzeigen');
    expect(eye.querySelector('use').getAttribute('href')).toBe('#crm-icon-eye-closed');
    expect(row.querySelector('td.col-caption .strategie-text-clip').classList.contains('is-expanded')).toBe(false);

    eye.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(clip.classList.contains('is-expanded')).toBe(false);
    expect(clip.classList.contains('is-truncated')).toBe(true);
    expect(row.classList.contains('has-expanded-text')).toBe(false);
    expect(eye.getAttribute('aria-label')).toBe('Mehr anzeigen');

    detail._tableEventListeners.forEach((fn) => fn());
    document.body.innerHTML = '';
  });

  it('öffnet eine geklemmte Zelle beim Fokus, eine kurze nicht', () => {
    const html = renderItemRow(detailStub(), { id: 'i1', transkript: 'Lang', caption: 'Kurz' }, 0);
    document.body.innerHTML = `<table class="strategie-items-table"><tbody>${html}</tbody></table>`;
    const row = document.querySelector('tr.item-row');
    const lang = row.querySelector('td.col-transkript .strategie-text-clip');
    const kurz = row.querySelector('td.col-caption .strategie-text-clip');
    Object.defineProperty(lang.querySelector('textarea'), 'scrollHeight', { configurable: true, get: () => 220 });
    Object.defineProperty(lang.querySelector('.strategie-text-clip__body'), 'clientHeight', { configurable: true, get: () => 80 });
    syncRowTextClips(row);

    const detail = { _tableEventListeners: new Set() };
    bindTextClipEvents(detail);

    lang.querySelector('textarea').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(lang.classList.contains('is-expanded')).toBe(true);

    kurz.querySelector('textarea').dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(kurz.classList.contains('is-expanded')).toBe(false);

    detail._tableEventListeners.forEach((fn) => fn());
    document.body.innerHTML = '';
  });

  it('zieht die Textarea auf die Inhaltshoehe, damit der Clip bis zur Bildhoehe fuellt', () => {
    const doc = renderRow({ transkript: 'Lang' });
    const clip = doc.querySelector('td.col-transkript .strategie-text-clip');
    const textarea = clip.querySelector('textarea');

    Object.defineProperty(textarea, 'scrollHeight', { configurable: true, get: () => 420 });

    syncRowTextClips(clip.closest('tr'));

    expect(textarea.style.height).toBe('420px');
    expect(clip.classList.contains('is-truncated')).toBe(true);
  });

  it('zieht die Hoehe beim Tippen nach', () => {
    const html = renderItemRow(detailStub(), { id: 'i1', transkript: 'Lang' }, 0);
    document.body.innerHTML = `<table class="strategie-items-table"><tbody>${html}</tbody></table>`;
    const detail = { _tableEventListeners: new Set() };
    bindTextClipEvents(detail);

    const textarea = document.querySelector('td.col-transkript textarea');
    let contentHeight = 40;
    Object.defineProperty(textarea, 'scrollHeight', {
      configurable: true,
      get: () => contentHeight,
    });

    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    expect(textarea.style.height).toBe('40px');

    contentHeight = 360;
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
    expect(textarea.style.height).toBe('360px');

    detail._tableEventListeners.forEach((fn) => fn());
    document.body.innerHTML = '';
  });
});

describe('Konzept-Tabelle und Kategorien nur an Videos', () => {
  it('zeigt Videos, deren Kategorie nicht in der Konzept-Liste steht', () => {
    const detail = detailStub({
      getTeilbereicheFromStrategie: () => ['essence', 'catrice'],
      items: [
        { id: 'e1', teilbereich: 'essence' },
        { id: 't1', teilbereich: 'Tubing Mascara' },
        { id: 't2', teilbereich: 'Tubing Mascara' },
        { id: 'l1', teilbereich: 'Lip Stain' },
        { id: 'o1', teilbereich: null }
      ]
    });
    const doc = new DOMParser().parseFromString(renderItemsTable(detail), 'text/html');
    const names = [...doc.querySelectorAll('.category-name')].map((el) => el.textContent);
    expect(names).toEqual(['essence', 'catrice', 'Tubing Mascara', 'Lip Stain', 'Ohne Kategorie']);
    const ids = [...doc.querySelectorAll('tr.item-row')].map((row) => row.dataset.itemId);
    expect(ids).toEqual(['e1', 't1', 't2', 'l1', 'o1']);
  });
});

describe('reorderStrategieItemsByKategorien', () => {
  it('verschiebt Videos mit ihrer Kategorie und behaelt die Reihenfolge in der Gruppe', () => {
    const items = [
      { id: 'a1', teilbereich: 'A', sortierung: 0 },
      { id: 'a2', teilbereich: 'A', sortierung: 1 },
      { id: 'b1', teilbereich: 'B', sortierung: 2 },
      { id: 'c1', teilbereich: 'C', sortierung: 3 }
    ];

    const reordered = reorderStrategieItemsByKategorien(items, ['C', 'A', 'B']);

    expect(reordered.map(i => i.id)).toEqual(['c1', 'a1', 'a2', 'b1']);
    expect(reordered.map(i => i.sortierung)).toEqual([0, 1, 2, 3]);
  });

  it('laesst Ohne Kategorie am Ende', () => {
    const items = [
      { id: 'o1', teilbereich: null, sortierung: 0 },
      { id: 'a1', teilbereich: 'A', sortierung: 1 },
      { id: 'b1', teilbereich: 'B', sortierung: 2 }
    ];

    const reordered = reorderStrategieItemsByKategorien(items, ['B', 'A']);
    expect(reordered.map(i => i.id)).toEqual(['b1', 'a1', 'o1']);
  });
});

describe('Strategie-Kategorien-Menü Reihenfolge', () => {
  it('zeigt einen Griff an jeder Kategorie', () => {
    const html = renderKategorienListe({ titel: 'Kategorien', kategorien: ['Reels', 'Stories'] });
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect(doc.querySelectorAll('[data-kategorie-griff]')).toHaveLength(2);
  });

  it('schreibt CSV und Item-Sortierung in der neuen Reihenfolge', async () => {
    const items = [
      { id: 'a1', teilbereich: 'A', sortierung: 0 },
      { id: 'b1', teilbereich: 'B', sortierung: 1 }
    ];
    const detail = {
      strategieId: 'strat-1',
      strategie: { teilbereich: 'A, B' },
      items,
      getTeilbereicheFromStrategie() {
        return (this.strategie.teilbereich || '').split(',').map(s => s.trim()).filter(Boolean);
      }
    };

    vi.spyOn(strategieService, 'updateStrategie').mockResolvedValue({});
    vi.spyOn(strategieService, 'updateItemsSortierungWithTeilbereich').mockResolvedValue();

    await strategieKategorienPflege(detail).sortieren(['B', 'A']);

    expect(strategieService.updateStrategie).toHaveBeenCalledWith('strat-1', { teilbereich: 'B, A' });
    expect(strategieService.updateItemsSortierungWithTeilbereich).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'b1', teilbereich: 'B', sortierung: 0 }),
      expect.objectContaining({ id: 'a1', teilbereich: 'A', sortierung: 1 })
    ]);
    expect(detail.items.map(i => i.id)).toEqual(['b1', 'a1']);
    expect(detail.strategie.teilbereich).toBe('B, A');
  });
});
