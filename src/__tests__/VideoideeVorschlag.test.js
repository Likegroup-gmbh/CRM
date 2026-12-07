import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';
import { renderItemRow, renderItemsTable, reorderStrategieItemsByKategorien } from '../modules/strategie/StrategieDetailRenderer.js';
import { handleSortUpdate } from '../modules/strategie/StrategieDetailTableEvents.js';
import {
  isVideoideeVorschlag,
  beschreibungErstzeile,
  beschreibungMitAbsaetzen,
  splitVideoideeVorschlaege,
  VIDEOIDEE_VORSCHLAG_ERROR
} from '../modules/strategie/videoideeVorschlag.js';
import { truncateText, buildFreigegebeneVideoideePickerOptions } from '../modules/strategie/strategieItemPicker.js';
import { strategieService } from '../modules/strategie/StrategieService.js';
import { VideoideeVorschlagService, JOB_START_WATCHDOG_MS } from '../modules/strategie/VideoideeVorschlagService.js';
import { StrategieDetail } from '../modules/strategie/StrategieDetail.js';

const require = createRequire(import.meta.url);
const {
  formatBeschreibung,
  validateIdeen,
  erstzeile,
  ANZAHL,
  buildPrompt,
  normalisiereAnzahl,
  konzeptTool,
  buildVorschlagInsert,
  normalizeIdeenJson,
  leerFehler,
  ideenDiagnose
} = require('../../netlify/functions/_shared/strategie-idee.js');
const { parseToolInput } = require('../../netlify/functions/_shared/anthropic.js');

const VOLL = { pain_point: 'x', hook: 'h', kernbotschaft: 'k', ablauf: 'a' };

function detailStub(overrides = {}) {
  return {
    isKunde: false,
    canEdit: true,
    hiddenColumns: [],
    customColumns: null,
    items: [],
    getTeilbereicheFromStrategie: () => [],
    ...overrides
  };
}

function renderRow(item, detailOverrides = {}) {
  const html = renderItemRow(detailStub(detailOverrides), { id: 'i1', ...item }, 0);
  return new DOMParser().parseFromString(`<table><tbody>${html}</tbody></table>`, 'text/html');
}

beforeEach(() => {
  window.isGastReadonly = () => false;
  window.isKunde = () => false;
  window.ActionsDropdown = { getHeroIcon: () => '' };
});

describe('beschreibungErstzeile / formatBeschreibung', () => {
  it('nimmt die erste Zeile als Titel', () => {
    expect(beschreibungErstzeile('Morgens ohne Kaffee\n\nPain Point: Müde')).toBe('Morgens ohne Kaffee');
    expect(erstzeile('Morgens ohne Kaffee\nHook: x')).toBe('Morgens ohne Kaffee');
  });

  it('baut den Beschreibungsblock ohne Markdown', () => {
    const text = formatBeschreibung({
      titel: 'Morgens ohne Kaffee',
      pain_point: 'Kein Kick',
      hook: 'Ich bin 11 und fertig',
      kernbotschaft: 'Protein zum Frühstück',
      ablauf: 'Aufwachen, Mix, Trinken'
    });
    expect(text).toBe([
      'Morgens ohne Kaffee',
      'Pain Point: Kein Kick',
      'Hook: Ich bin 11 und fertig',
      'Kernbotschaft: Protein zum Frühstück',
      'Ablauf: Aufwachen, Mix, Trinken'
    ].join('\n\n'));
  });

  it('setzt Leerzeilen vor die Labels und laesst gesetzte stehen', () => {
    const eng = 'Titel\nPain Point: x\nHook: y\nKernbotschaft: z\nAblauf: a';
    const weit = beschreibungMitAbsaetzen(eng);
    expect(weit).toBe([
      'Titel',
      'Pain Point: x',
      'Hook: y',
      'Kernbotschaft: z',
      'Ablauf: a'
    ].join('\n\n'));
    expect(beschreibungMitAbsaetzen(weit)).toBe(weit);
    expect(beschreibungErstzeile(weit)).toBe('Titel');
  });
});

describe('validateIdeen', () => {
  it('cappt auf ANZAHL, wirft Duplikate zum Ausschluss raus', () => {
    const json = {
      ideen: [
        { titel: 'Schon da', pain_point: 'x', hook: 'h', kernbotschaft: 'k', ablauf: 'a' },
        { titel: 'Neu A', pain_point: 'x', hook: 'h', kernbotschaft: 'k', ablauf: 'a' },
        { titel: 'Neu B', pain_point: 'x', hook: 'h', kernbotschaft: 'k', ablauf: 'a' },
        { titel: '', pain_point: 'x', hook: 'h', kernbotschaft: 'k', ablauf: 'a' }
      ]
    };
    const { ideen, verworfen } = validateIdeen(json, { ausschluss: ['Schon da'], anzahl: ANZAHL });
    expect(ideen.map((i) => i.titel)).toEqual(['Neu A', 'Neu B']);
    expect(verworfen.some((v) => v.grund === 'ausschluss')).toBe(true);
    expect(verworfen.some((v) => v.grund === 'ohne_titel')).toBe(true);
    expect(ideen[0].beschreibung).toContain('Neu A');
  });

  it('schreibt Ideen ohne Link mit plattform null, nicht idea', () => {
    const row = buildVorschlagInsert({
      strategieId: 's1',
      idee: { beschreibung: 'Titel\nPain Point: x' },
      sortierung: 0,
      createdBy: 'u1'
    });
    expect(row.plattform).toBeNull();
    expect(row.video_link).toBeNull();
    expect(row.ist_vorschlag).toBe(true);
    expect(row.beschreibung_quelle).toBe('ki');
    expect(row.created_by).toBe('u1');
  });

  it('normalisiert die Anzahl: fehlend 5, Clamp 1–12', () => {
    expect(normalisiereAnzahl()).toBe(5);
    expect(normalisiereAnzahl({})).toBe(5);
    expect(normalisiereAnzahl({ anzahl: null })).toBe(5);
    expect(normalisiereAnzahl({ anzahl: 0 })).toBe(1);
    expect(normalisiereAnzahl({ anzahl: 99 })).toBe(12);
    expect(normalisiereAnzahl({ anzahl: 7 })).toBe(7);
    expect(normalisiereAnzahl({ anzahl: 1.5 })).toBe(5);
  });

  it('schreibt die Anzahl in Prompt und Tool', () => {
    const { stable, task } = buildPrompt({
      briefing: {},
      produkte: [],
      personas: [],
      ausschluss: [],
      anzahl: 8
    });
    expect(stable).toContain('Genau 8 Ideen');
    expect(task).toContain('Gib 8 neue Videoideen');
    expect(konzeptTool(8).input_schema.properties.ideen.description).toContain('Genau 8');
    expect(konzeptTool().input_schema.properties.ideen.description).toContain('Genau 5');
  });

  it('baut den Prompt mit Ausschluss und ohne Produkte', () => {
    const { stable, task } = buildPrompt({
      briefing: { bereich: 'influencer_marketing', aktivierung_name: 'Meggle Always-on' },
      produkte: [],
      personas: [],
      ausschluss: ['Alte Idee']
    });
    expect(stable).toContain('neue Situation');
    expect(stable).toContain('nicht die Geschichte');
    expect(task).toContain('Alte Idee');
    expect(task).toContain('keine Produkte');
  });

  it('haelt die Faktengrenze hart und stellt Personas vor das Briefing', () => {
    const { stable, task } = buildPrompt({
      briefing: { bereich: 'influencer_marketing', wichtige_vorgaben: 'Keine Heilversprechen' },
      produkte: [{ name: 'Protein' }],
      personas: [{ name: 'Mara', audience_situations: [] }],
      ausschluss: []
    });
    expect(stable).toContain('Keine erfundenen Produktfeatures');
    expect(stable).toContain("Don'ts unter WICHTIGE VORGABEN sind hart");
    expect(stable).toContain('Pflichtinhalte unter WICHTIGE VORGABEN muessen in jeder Idee vorkommen');
    expect(task).toContain('# WICHTIGE VORGABEN');
    expect(task).toContain('Keine Heilversprechen');
    expect(stable).toContain('Audience Situations');
    expect(stable).toContain('nicht umformulieren');
    expect(stable).toContain('Anderer Drehort');
    expect(task.indexOf('Personas:')).toBeLessThan(task.indexOf('Briefing'));
    expect(task).toContain('Grenze und Kontext');
  });

  it('nimmt ideas/title statt ideen/titel', () => {
    const { ideen } = validateIdeen({
      ideas: [{ title: 'Squat zeigt den Bund', ...VOLL }]
    });
    expect(ideen.map((i) => i.titel)).toEqual(['Squat zeigt den Bund']);
  });

  it('nimmt Titel-Alias und JSON-String plus Tool-Wrapper', () => {
    const payload = {
      videoideen_abgeben: {
        ideen: [{ Titel: 'Aus dem String', ...VOLL }]
      }
    };
    const { ideen: fromString } = validateIdeen(JSON.stringify(payload));
    expect(fromString.map((i) => i.titel)).toEqual(['Aus dem String']);

    const { ideen: fromWrap } = validateIdeen(payload);
    expect(fromWrap.map((i) => i.titel)).toEqual(['Aus dem String']);
  });

  it('laesst leeres ideen-Array leer', () => {
    const { ideen, verworfen } = validateIdeen({ ideen: [] });
    expect(ideen).toEqual([]);
    expect(verworfen).toEqual([]);
    expect(leerFehler({ verworfen: [] })).toContain('leeres Array');
  });

  it('benennt ohne-Titel und Ausschluss im Fehler', () => {
    expect(leerFehler({ verworfen: [{ grund: 'ohne_titel' }] })).toContain('ohne Titel');
    expect(leerFehler({ verworfen: [{ grund: 'ausschluss', titel: 'X' }] })).toContain('alles Ausschluss');
  });
});

describe('normalizeIdeenJson / parseToolInput', () => {
  it('zieht ein Array oben und videoideen-Key', () => {
    expect(normalizeIdeenJson([{ titel: 'A' }])).toEqual([{ titel: 'A' }]);
    expect(normalizeIdeenJson({ videoideen: [{ titel: 'B' }] })).toEqual([{ titel: 'B' }]);
  });

  it('parst tool_use.input als JSON-String, sonst null', () => {
    expect(parseToolInput('{"ideen":[]}')).toEqual({ ideen: [] });
    expect(parseToolInput({ ideen: [] })).toEqual({ ideen: [] });
    expect(parseToolInput('kein json')).toBeNull();
    expect(parseToolInput('')).toBeNull();
  });

  it('packt Diagnose mit Keys und stop_reason', () => {
    const d = ideenDiagnose({ ideas: [] }, { verworfen: [{ grund: 'ohne_titel' }] }, { stop_reason: 'max_tokens' });
    expect(d.json_keys).toEqual(['ideas']);
    expect(d.stop_reason).toBe('max_tokens');
    expect(d.verworfen[0].grund).toBe('ohne_titel');
  });
});

describe('splitVideoideeVorschlaege', () => {
  it('trennt Flag-Zeilen von normalen Ideen', () => {
    const { vorschlaege, rest } = splitVideoideeVorschlaege([
      { id: 'a', ist_vorschlag: true },
      { id: 'b' },
      { id: 'c', ist_vorschlag: false }
    ]);
    expect(vorschlaege.map((i) => i.id)).toEqual(['a']);
    expect(rest.map((i) => i.id)).toEqual(['b', 'c']);
    expect(isVideoideeVorschlag({ ist_vorschlag: true })).toBe(true);
  });
});

describe('KI-Vorschlag als Tabellenzeile', () => {
  it('markiert die Zeile und bietet nur Uebernehmen/Verwerfen', () => {
    const doc = renderRow({
      ist_vorschlag: true,
      beschreibung: 'Titel\n\nPain Point: x'
    }, { hiddenColumns: ['show:fixed:beschreibung', 'show:fixed:transkript'] });
    const tr = doc.querySelector('tr.item-row');

    expect(tr.classList.contains('item-row--vorschlag')).toBe(true);
    expect(tr.classList.contains('draggable')).toBe(false);
    expect(tr.getAttribute('data-vorschlag-id')).toBe('i1');
    expect(doc.querySelector('[data-entity-type="videoidee_vorschlag"]')).not.toBeNull();
    expect(doc.querySelector('[data-action="uebernehmen-vorschlag"]').textContent).toContain('Übernehmen');
    expect(doc.querySelector('[data-action="verwerfen-vorschlag"]').textContent).toContain('Verwerfen');
    expect(doc.querySelector('[data-action="delete-item"]')).toBeNull();
    expect(doc.querySelector('[data-action="add-to-video"]')).toBeNull();
    expect(doc.querySelector('[data-action="toggle-skript-freigabe"]')).toBeNull();
    expect(doc.querySelector('.creator-connect-btn')).toBeNull();
    expect(doc.querySelector('.drag-handle')).toBeNull();
    expect(doc.querySelector('textarea[data-field="beschreibung"]')).not.toBeNull();
    expect(doc.querySelector('textarea[data-field="transkript"]').hasAttribute('readonly')).toBe(true);
  });

  it('laesst normale Ideen unmarkiert', () => {
    const doc = renderRow({ beschreibung: 'Normale Idee' });
    expect(doc.querySelector('tr.item-row').classList.contains('item-row--vorschlag')).toBe(false);
    expect(doc.querySelector('[data-action="delete-item"]')).not.toBeNull();
  });
});

describe('VideoideeVorschlagPanel in der Aktionszeile', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('legt den Block als Sekundär vor Hinzufügen und Overflow, ohne KI-Kopf', () => {
    const detail = new StrategieDetail();
    detail.canEdit = true;
    detail.canCreate = true;
    detail.strategie = { name: 'Sommer', briefing_id: 'b1' };
    const html = detail.renderAddItemSection();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const rechts = doc.querySelector('.add-item-actions-right');
    const kinder = Array.from(rechts.children);

    expect(kinder[0].id).toBe('videoidee-vorschlag-block');
    expect(kinder[1].id).toBe('btn-open-add-drawer');
    expect(kinder[2].classList.contains('toolbar-menu')).toBe(true);
    expect(kinder[2].querySelector('use').getAttribute('href')).toBe('#crm-icon-ellipsis-horizontal');

    document.body.innerHTML = html;
    detail.items = [{ id: 'v1', ist_vorschlag: true }];
    detail.vorschlagPanel.render();

    const block = document.getElementById('videoidee-vorschlag-block');
    expect(block.querySelector('#btn-videoidee-vorschlag-holen').textContent).toContain('Weitere Ideen');
    expect(block.querySelector('#btn-videoidee-vorschlag-alle-uebernehmen')).not.toBeNull();
    expect(block.querySelector('#btn-videoidee-vorschlag-alle-verwerfen')).not.toBeNull();
    expect(block.querySelector('.casting-vorschlag__titel')).toBeNull();
    expect(block.textContent).not.toContain('KI-Vorschläge');
  });

  it('öffnet die Anzahl-Frage, statt den Job sofort zu starten', () => {
    const detail = new StrategieDetail();
    const fragAnzahl = vi.fn();
    detail.konzeptLiky = {
      blockiert: () => false,
      fokussieren: vi.fn(),
      fragAnzahl
    };
    detail.vorschlagPanel.holen();
    expect(fragAnzahl).toHaveBeenCalledTimes(1);
  });

  it('fokussiert nur, solange Frage oder Job läuft', () => {
    const detail = new StrategieDetail();
    const fragAnzahl = vi.fn();
    const fokussieren = vi.fn();
    detail.konzeptLiky = { blockiert: () => true, fokussieren, fragAnzahl };
    detail.vorschlagPanel.holen();
    expect(fokussieren).toHaveBeenCalledTimes(1);
    expect(fragAnzahl).not.toHaveBeenCalled();
  });

  it('zeigt bei nur canCreate die Zeile mit dem Block, ohne Hinzufügen', () => {
    const detail = new StrategieDetail();
    detail.canEdit = false;
    detail.canCreate = true;
    detail.strategie = { name: 'Sommer' };
    const doc = new DOMParser().parseFromString(detail.renderAddItemSection(), 'text/html');

    expect(doc.querySelector('#btn-open-add-drawer')).toBeNull();
    expect(doc.querySelector('#videoidee-vorschlag-block').closest('.add-item-actions-right')).not.toBeNull();
  });
});

describe('renderItemsTable – KI-Vorschläge oben', () => {
  it('setzt Flag-Zeilen in die synthetische Gruppe, Rest nach Kategorie', () => {
    const html = renderItemsTable(detailStub({
      items: [
        { id: 'n1', teilbereich: 'Hooks', beschreibung: 'Echt' },
        { id: 'v1', ist_vorschlag: true, beschreibung: 'KI' }
      ],
      getTeilbereicheFromStrategie: () => ['Hooks']
    }));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const gruppen = [...doc.querySelectorAll('.category-name')].map((el) => el.textContent.trim());
    expect(gruppen[0]).toBe('KI-Vorschläge');
    expect(gruppen).toContain('Hooks');
    expect(doc.querySelector('[data-vorschlag-group="true"]')).not.toBeNull();
    expect(doc.querySelector('tr.item-row--vorschlag')).not.toBeNull();
  });
});

describe('Sortierung bei offenen Videoidee-Vorschlaegen', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    delete window.toastSystem;
    vi.restoreAllMocks();
  });

  it('behaelt eigene Konzepte, wenn ihre Reihenfolge unter offenen Vorschlaegen geaendert wird', async () => {
    window.toastSystem = { show: vi.fn() };
    const items = [
      { id: 'v1', ist_vorschlag: true, beschreibung: 'KI', teilbereich: null },
      { id: 'e1', ist_vorschlag: false, beschreibung: 'Eigen 1', teilbereich: null },
      { id: 'e2', ist_vorschlag: false, beschreibung: 'Eigen 2', teilbereich: null }
    ];
    const root = document.createElement('div');
    document.body.appendChild(root);
    const detail = detailStub({
      items: items.map((item) => ({ ...item })),
      _getRoot: () => root,
      rerenderItemsTable: vi.fn()
    });
    root.innerHTML = renderItemsTable(detail);

    const tbody = root.querySelector('#items-table-body');
    const eigene = tbody.querySelector('[data-item-id="e1"]');
    const spaeter = tbody.querySelector('[data-item-id="e2"]');
    tbody.insertBefore(spaeter, eigene);

    vi.spyOn(strategieService, 'updateItemsSortierungWithTeilbereich').mockResolvedValue();

    await handleSortUpdate(detail);

    expect(detail.items.map((item) => item.id)).toEqual(['v1', 'e2', 'e1']);
    expect(detail.items.filter((item) => !item.ist_vorschlag).map((item) => item.teilbereich)).toEqual([null, null]);
    expect(strategieService.updateItemsSortierungWithTeilbereich).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'e2', teilbereich: null }),
      expect.objectContaining({ id: 'e1', teilbereich: null })
    ]);
  });

  it('laesst die Kategorie eigener Konzepte stehen, wenn Vorschlaege darueber stehen', async () => {
    window.toastSystem = { show: vi.fn() };
    const items = [
      { id: 'v1', ist_vorschlag: true, beschreibung: 'KI', teilbereich: null },
      { id: 'e1', ist_vorschlag: false, beschreibung: 'Eigen', teilbereich: 'Hooks' }
    ];
    const root = document.createElement('div');
    document.body.appendChild(root);
    const detail = detailStub({
      items: items.map((item) => ({ ...item })),
      getTeilbereicheFromStrategie: () => ['Hooks'],
      _getRoot: () => root,
      rerenderItemsTable: vi.fn()
    });
    root.innerHTML = renderItemsTable(detail);

    vi.spyOn(strategieService, 'updateItemsSortierungWithTeilbereich').mockResolvedValue();

    await handleSortUpdate(detail);

    expect(detail.items.map((item) => item.id)).toEqual(['v1', 'e1']);
    expect(detail.items.find((item) => item.id === 'e1').teilbereich).toBe('Hooks');
  });
});

describe('reorderStrategieItemsByKategorien mit Vorschlaegen', () => {
  it('behaelt Vorschlaege vorne', () => {
    const items = [
      { id: 'v1', ist_vorschlag: true, teilbereich: null },
      { id: 'a1', teilbereich: 'A' },
      { id: 'b1', teilbereich: 'B' }
    ];
    const reordered = reorderStrategieItemsByKategorien(items, ['B', 'A']);
    expect(reordered.map((i) => i.id)).toEqual(['v1', 'b1', 'a1']);
  });
});

describe('Picker', () => {
  it('nutzt die Erstzeile als Label', () => {
    expect(truncateText('Titelzeile\n\nPain Point: lang')).toBe('Titelzeile');
  });

  it('laesst Videoidee-Vorschlaege nicht in den Skript-Picker', () => {
    const opts = buildFreigegebeneVideoideePickerOptions([
      {
        id: 'ok',
        beschreibung: 'Freigegeben',
        skript_freigabe: true,
        nicht_umsetzen: false,
        ist_vorschlag: false,
        strategie: { name: 'K1' }
      },
      {
        id: 'v',
        beschreibung: 'Noch Vorschlag',
        skript_freigabe: true,
        nicht_umsetzen: false,
        ist_vorschlag: true,
        strategie: { name: 'K1' }
      }
    ]);
    expect(opts.map((o) => o.value)).toEqual(['ok']);
  });
});

describe('StrategieService Gates', () => {
  afterEach(() => {
    delete window.supabase;
    window.isKunde = () => false;
  });

  function thenable(result) {
    const q = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue(result),
      then: (resolve, reject) => Promise.resolve(result).then(resolve, reject)
    };
    return q;
  }

  it('blendet Vorschlaege fuer Kunden aus', async () => {
    window.isKunde = () => true;
    const q = thenable({ data: [], error: null });
    window.supabase = { from: vi.fn(() => q) };
    await strategieService.getStrategieItems('s1');
    expect(q.eq).toHaveBeenCalledWith('ist_vorschlag', false);
  });

  it('blockt Skript-Freigabe am Vorschlag', async () => {
    const q = thenable({
      data: { id: 'i1', creator_auswahl_item_id: 'c1', nicht_umsetzen: false, ist_vorschlag: true },
      error: null
    });
    window.supabase = { from: vi.fn(() => q) };
    await expect(strategieService.setSkriptFreigabe('i1', true))
      .rejects.toThrow(VIDEOIDEE_VORSCHLAG_ERROR);
  });

  it('blockt Casting-Zuordnung am Vorschlag', async () => {
    const q = thenable({
      data: { id: 'i1', strategie_id: 's1', creator_auswahl_item_id: null, ist_vorschlag: true },
      error: null
    });
    window.supabase = { from: vi.fn(() => q) };
    await expect(strategieService.assignCastingItem('i1', 'eintrag'))
      .rejects.toThrow(VIDEOIDEE_VORSCHLAG_ERROR);
  });
});

describe('VideoideeVorschlagService.starteJob', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete window.supabase;
  });

  it('bricht ab, wenn der Job pending bleibt und nie startet', async () => {
    vi.useFakeTimers();
    const jobs = {
      insert() { return this; },
      select() { return this; },
      eq() { return this; },
      single: vi.fn().mockResolvedValue({ data: { id: 'job-1' }, error: null }),
      maybeSingle: vi.fn().mockResolvedValue({
        data: { status: 'pending', progress_step: null, progress_steps: [], result: null, error_message: null },
        error: null
      })
    };
    window.supabase = {
      from: vi.fn(() => jobs),
      auth: { getSession: vi.fn().mockResolvedValue({ data: { session: { access_token: 'tok', user: { id: 'u1' } } } }) }
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 202, ok: true }));

    const pending = expect(VideoideeVorschlagService.starteJob({ strategieId: 's1' }))
      .rejects.toThrow('Die Generierung ist nicht angelaufen');
    await vi.advanceTimersByTimeAsync(JOB_START_WATCHDOG_MS + 2000);
    await pending;
  });
});
