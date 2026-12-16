import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { kuerzeLabel } from '../core/ui/verknuepfungPill.js';
import { renderKonzeptZelle } from '../modules/kampagne/videoTableKonzeptSkriptZellen.js';
import { renderLivePostsInner } from '../modules/kampagne/videoTablePostCells.js';
import { liveLinkKlick, liveLinkVerlassen } from '../modules/kampagne/videoTableLiveLinkAktion.js';
import { renderUploadFeedbackZelle } from '../modules/kampagne/videoTableUploadFeedbackZelle.js';
import { renderProduktZelle } from '../modules/kampagne/videoTableProduktZelle.js';

function dom(html) {
  const el = document.createElement('div');
  el.innerHTML = html;
  document.body.replaceChildren(el);
  return el;
}

let vorher;
beforeEach(() => { vorher = { ps: window.permissionSystem, feature: window.canFeature }; });
afterEach(() => {
  window.permissionSystem = vorher.ps;
  window.canFeature = vorher.feature;
});

describe('Pill-Kürzung', () => {
  it('kürzt auf die Grenze inklusive …, kurze Namen bleiben', () => {
    expect(kuerzeLabel('Kurz', 28)).toBe('Kurz');
    const lang = kuerzeLabel('Hook mit Produkt im Badezimmer am Morgen', 28);
    expect(lang).toHaveLength(28);
    expect(lang.endsWith('…')).toBe(true);
    expect(kuerzeLabel('Ohne Grenze bleibt alles stehen', 0)).toBe('Ohne Grenze bleibt alles stehen');
  });

  it('Konzept: gekürzte Pill und Schalter in derselben Zeile, Tooltip mit vollem Text', () => {
    window.permissionSystem = { isKunde: false, canEdit: () => true };
    const beschreibung = 'Hook mit Produkt im Badezimmer am Morgen';
    const el = dom(renderKonzeptZelle(
      { koop: { id: 'k1' }, t: { isFieldEditableForUser: () => true } },
      { id: 'v1', strategie_item: { id: 'i1', strategie_id: 's1', beschreibung, skript_freigabe: false } }
    ));
    const zelle = el.querySelector('.konzept-zelle');
    const pill = zelle.querySelector(':scope > a.verknuepfung-pill');
    expect(pill.getAttribute('href')).toBe('/konzepte/s1');
    expect(pill.title).toBe(beschreibung);
    expect(pill.textContent.trim().endsWith('…')).toBe(true);
    expect(zelle.querySelector(':scope > .koop-schalter [data-action="konzept-freigabe"]')).not.toBeNull();
  });

  it('Konzept ohne Videoidee: Verknüpfen-Pill steht in der Zelle wie beim Skript (linksbündig per CSS)', () => {
    window.permissionSystem = { isKunde: false, canEdit: () => true };
    const el = dom(renderKonzeptZelle(
      { koop: { id: 'k1' }, t: { isFieldEditableForUser: () => true } },
      { id: 'v1' }
    ));
    const zelle = el.querySelector('.konzept-zelle.konzept-zelle--leer');
    expect(zelle.querySelector(':scope > button.verknuepfung-pill--verknuepfen[data-action="link-videoidee"]')).not.toBeNull();
    expect(zelle.querySelector('.koop-schalter')).toBeNull();
  });
});

describe('Live-Link inline', () => {
  const t = {};
  const klick = (ziel) => liveLinkKlick(t, { target: ziel, preventDefault() {} });

  it('Pill wird zur Eingabe, leer verlassen bringt die Pill zurück', () => {
    const el = dom(renderLivePostsInner([], {}, { videoId: 'v1', bearbeitbar: true }));
    const pill = el.querySelector('button.verknuepfung-pill--sekundaer[data-action="live-link-oeffnen"]');
    expect(pill.textContent.trim()).toBe('Link hinzufügen');

    expect(klick(pill)).toBe(true);
    const input = el.querySelector('input[data-action="live-link"]');
    expect(input.dataset.videoId).toBe('v1');
    expect(document.activeElement).toBe(input);

    expect(liveLinkVerlassen({ type: 'focusout', target: input })).toBe(true);
    expect(el.querySelector('input')).toBeNull();
    expect(el.querySelector('[data-action="live-link-oeffnen"]')).not.toBeNull();
  });

  it('mit Inhalt bleibt die Eingabe stehen, Escape schließt trotzdem', () => {
    const el = dom(renderLivePostsInner([], {}, { videoId: 'v1', bearbeitbar: true }));
    klick(el.querySelector('[data-action="live-link-oeffnen"]'));
    const input = el.querySelector('input');
    input.value = 'https://www.tiktok.com/@lena/video/1';
    expect(liveLinkVerlassen({ type: 'focusout', target: input })).toBe(false);
    expect(liveLinkVerlassen({ type: 'keydown', key: 'Enter', target: input })).toBe(false);
    expect(liveLinkVerlassen({ type: 'keydown', key: 'Escape', target: input })).toBe(true);
    expect(el.querySelector('input')).toBeNull();
  });

  it('ohne Recht keine Pill', () => {
    const el = dom(renderLivePostsInner([], {}, { videoId: 'v1', bearbeitbar: false }));
    expect(el.querySelector('[data-action="live-link-oeffnen"]')).toBeNull();
  });
});

describe('Upload & Feedback zweigeteilt', () => {
  const kommentar = (id, text, extra = {}) => ({
    id, text, asset_id: 'a2', runde: 2, created_at: `2026-11-2${id}T09:3${id}:00`, author_name: 'Kim', ...extra
  });

  it('links Fassung und Upload nebeneinander; rechts Kopf mit Tag, die letzten drei Kommentare, Eingabe', () => {
    window.permissionSystem = { isInvestor: false };
    window.canFeature = () => true;
    const liste = [kommentar(1, 'eins'), kommentar(2, 'zwei'), kommentar(3, 'drei'), kommentar(4, 'vier', { timecode_sec: 74 })];
    const ctx = { koop: { id: 'k1' }, t: { zeitkommentare: { v1: liste } } };
    const el = dom(renderUploadFeedbackZelle(ctx, { id: 'v1', currentAsset: { id: 'a2', version_number: 2 } }));

    const links = el.querySelector('.upload-feedback__dateien');
    expect([...links.children].map(b => b.textContent.trim())).toEqual(['V2', 'Neue Fassung']);

    const rechts = el.querySelector('.upload-feedback__feedback');
    expect(rechts.querySelector('.upload-feedback__titel').textContent).toBe('Feedback zu V2');
    expect(rechts.querySelector('.status-badge.info').textContent).toBe('Wartet auf Feedback');
    expect([...rechts.querySelectorAll('.upload-feedback__text')].map(n => n.textContent)).toEqual(['zwei', 'drei', 'vier']);
    expect(rechts.querySelector('.upload-feedback__mehr').textContent).toContain('1 ältere');

    const letzter = [...rechts.querySelectorAll('.upload-feedback__eintrag')].pop();
    expect(letzter.querySelector('.upload-feedback__autor').textContent).toBe('Kim');
    expect(letzter.querySelector('.upload-feedback__zeit').textContent).toBe('24.11.2026, 09:34');
    expect(letzter.querySelector('.upload-feedback__tc').textContent).toBe('1:14');
    expect(rechts.querySelector('[data-action="feedback-schnell"]').dataset.assetId).toBe('a2');
  });

  it('Kunden-Feedback färbt den Tag als Warnung', () => {
    window.permissionSystem = { isInvestor: false };
    const ctx = { koop: { id: 'k1' }, t: { zeitkommentare: { v1: [kommentar(1, 'Bitte kürzer', { feedback_typ: 'kunde' })] } } };
    const el = dom(renderUploadFeedbackZelle(ctx, { id: 'v1', currentAsset: { id: 'a2', version_number: 2 } }));
    expect(el.querySelector('.status-badge.warning').textContent).toBe('1 Kunden-Feedback');
  });

  it('Runden-Notiz aus dem Player steht in der Liste und zählt als Kunden-Feedback', () => {
    window.permissionSystem = { isInvestor: false };
    const notiz = {
      id: 'n1', text: 'mega gut', author_name: 'Jessica Wille',
      created_at: '2026-12-10T15:04:07Z', feedback_typ: 'kunde', runde: 1
    };
    const ctx = { koop: { id: 'k1' }, t: { videoComments: { v1: { kundeR1: [notiz] } } } };
    const el = dom(renderUploadFeedbackZelle(ctx, { id: 'v1', currentAsset: { id: 'a1', version_number: 1 } }));
    expect(el.querySelector('.status-badge.warning').textContent).toBe('1 Kunden-Feedback');
    expect(el.querySelector('.upload-feedback__text').textContent).toBe('mega gut');
    expect(el.querySelector('.upload-feedback__autor').textContent).toBe('Jessica Wille');
    expect(el.querySelector('.upload-feedback__leer')).toBeNull();
  });

  it('LG-Notiz ist sichtbar, der Status wartet weiter auf den Kunden', () => {
    window.permissionSystem = { isInvestor: false };
    const notiz = { id: 'n2', text: 'intern', author_name: 'Ben', created_at: '2026-12-10T15:00:00Z', feedback_typ: 'cj' };
    const ctx = { koop: { id: 'k1' }, t: { videoComments: { v1: { cjR1: [notiz] } } } };
    const el = dom(renderUploadFeedbackZelle(ctx, { id: 'v1', currentAsset: { id: 'a1', version_number: 1 } }));
    expect(el.querySelector('.status-badge.info').textContent).toBe('Wartet auf Feedback');
    expect(el.querySelector('.upload-feedback__text').textContent).toBe('intern');
  });

  it('ohne Fassung: Upload links, Hinweis rechts, keine Eingabe', () => {
    window.permissionSystem = { isInvestor: false };
    window.canFeature = () => true;
    const el = dom(renderUploadFeedbackZelle({ koop: { id: 'k1' }, t: {} }, { id: 'v1' }));
    expect(el.querySelector('.upload-feedback__dateien .video-upload-btn').textContent).toContain('Upload');
    expect(el.querySelector('.status-badge.inactive').textContent).toBe('Noch keine Fassung');
    expect(el.querySelector('.upload-feedback__leer').textContent).toBe('Feedback nach dem ersten Upload');
    expect(el.querySelector('[data-action="feedback-schnell"]')).toBeNull();
  });
});

describe('Produkt-Zelle', () => {
  it('Liste links, „Produkt hinzufügen“ rechts daneben', () => {
    window.permissionSystem = { isKunde: false, isInvestor: false, canEdit: () => true };
    const koop = { id: 'k1', _produkte: [{ id: 'l1', versendet: true, produkt: { id: 'p1', name: 'Serum' } }] };
    const zelle = dom(renderProduktZelle({ koop, videos: [] })).querySelector('.produkt-zelle');
    expect([...zelle.children].map(k => k.className.split(' ').pop())).toEqual(['produkt-zelle__liste', 'verknuepfung-pill--verknuepfen']);
    expect(zelle.querySelector('.produkt-zeile > .koop-schalter [data-action="produkt-versendet"]').checked).toBe(true);
  });
});
