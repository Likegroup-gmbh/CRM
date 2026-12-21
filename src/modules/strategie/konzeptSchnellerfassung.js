// konzeptSchnellerfassung.js
// Erste Zeile der Konzept-Tabelle (Entwurf O4): neue Idee direkt in der Tabelle anlegen.
// Titel ist Pflicht, Hook und Beschreibung optional. ⌘/Strg + Enter legt an, Esc leert.
// Creator und Produkt bleiben nach dem Anlegen für das nächste Konzept gewählt.
// Der Entwurf liegt in detail._schnell und überlebt so jedes Neuzeichnen der Tabelle.

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { strategieService } from './StrategieService.js';
import { StrategieCreatorDrawer } from './StrategieCreatorDrawer.js';
import { StrategieProduktDrawer } from './StrategieProduktDrawer.js';
import { normalisiereStruktur, strukturZuText } from './videoidee/beschreibungStruktur.js';
import { renderVerknuepfenBtn, renderVerknuepftPill } from './strategieVerknuepfungZellen.js';

const FELDER = ['titel', 'hook', 'beschreibung'];

export function schnellerfassungAktiv(detail) {
  return !detail.isKunde && !!detail.canCreate && !window.isGastReadonly?.();
}

function entwurf(detail) {
  if (!detail._schnell) detail._schnell = { titel: '', hook: '', beschreibung: '', creator: null, produkt: null };
  return detail._schnell;
}

function kannAnlegen(stand) {
  return !!String(stand.titel || '').trim();
}

function feld(name, wert, placeholder, spalte) {
  return `<td class="col-${spalte} konzept-textzelle">
    <textarea class="konzept-feld konzept-schnell-feld" rows="1" data-schnell-feld="${name}"
      placeholder="${escapeAttr(placeholder)}" aria-label="${escapeAttr(placeholder.replace(' …', ''))}">${escapeHtml(wert)}</textarea>
  </td>`;
}

function auswahlPille(art, wahl) {
  const iconName = art === 'creator' ? 'creator' : 'cube';
  if (!wahl) {
    return renderVerknuepfenBtn(`konzept-schnell-${art}`, '', iconName, art === 'creator' ? 'Creator verknüpfen' : 'Produkt verknüpfen');
  }
  const loesen = `<button type="button" class="creator-cell-btn konzept-schnell-loesen" data-schnell-loesen="${art}"
    title="Auswahl entfernen" aria-label="Auswahl entfernen">${icon('x-mark')}</button>`;
  return renderVerknuepftPill(iconName, escapeHtml(wahl.name || 'Unbekannt'), loesen);
}

function anlegenHtml(aktiv) {
  return `<button type="button" class="mdc-btn mdc-btn--sm mdc-btn--create konzept-schnell-anlegen${aktiv ? '' : ' mdc-btn--disabled'}"
      ${aktiv ? '' : 'disabled'} title="Anlegen (⌘↵) · Tab nächstes Feld · Esc leeren" aria-keyshortcuts="Meta+Enter Control+Enter">
      ${icon('plus')}<span class="mdc-btn__label">Anlegen</span>
    </button>`;
}

/**
 * Zeile in genau der Zellenfolge der Tabelle (domSpaltenfolge). Spalten ohne Eingabe
 * bleiben leer. Der Anlegen-Knopf steht unter Entscheidung, ohne die Spalte unter Aktionen.
 * @param {string[]} folge z. B. ['col-auswahl', 'col-number', 'col-creator', …, 'custom:…']
 */
export function renderSchnellerfassung(detail, folge) {
  const stand = entwurf(detail);
  const knopfSpalte = folge.includes('col-entscheidung') ? 'col-entscheidung'
    : folge.includes('col-actions') ? 'col-actions' : 'col-konzept';
  const inhalt = {
    'col-auswahl': `<span class="konzept-schnell-plus">${icon('plus')}</span>`,
    'col-creator': `<div class="creator-cell">${auswahlPille('creator', stand.creator)}</div>`,
    'col-produkt': `<div class="creator-cell">${auswahlPille('produkt', stand.produkt)}</div>`
  };
  const textFeld = {
    'col-konzept': ['titel', 'Neue Idee …', 'konzept'],
    'col-hook': ['hook', 'Hook …', 'hook'],
    'col-beschreibung': ['beschreibung', 'Beschreibung …', 'beschreibung']
  };
  const zellen = folge.map((id) => {
    const knopf = id === knopfSpalte ? anlegenHtml(kannAnlegen(stand)) : '';
    if (textFeld[id]) {
      const [name, placeholder, spalte] = textFeld[id];
      return feld(name, stand[name], placeholder, spalte).replace('</td>', `${knopf}</td>`);
    }
    if (id.startsWith('col-')) return `<td class="${id}">${inhalt[id] || ''}${knopf}</td>`;
    return `<td data-custom-col-id="${escapeAttr(id)}"></td>`;
  });
  return `<tr class="konzept-schnell-zeile">${zellen.join('')}</tr>`;
}

function anlegenKnopf(root) {
  return root?.querySelector('.konzept-schnell-anlegen');
}

function syncKnopf(detail, root) {
  const knopf = anlegenKnopf(root);
  if (!knopf) return;
  const aktiv = kannAnlegen(entwurf(detail));
  knopf.disabled = !aktiv;
  knopf.classList.toggle('mdc-btn--disabled', !aktiv);
}

function naechsteSortierung(detail) {
  const werte = (detail.items || []).filter((i) => !i.ist_vorschlag).map((i) => Number(i.sortierung) || 0);
  return werte.length ? Math.max(...werte) + 1 : 0;
}

export function schnellInsert(detail, stand) {
  const struktur = normalisiereStruktur({ titel: stand.titel, hook: stand.hook });
  return {
    strategie_id: detail.strategieId,
    video_link: null,
    plattform: null,
    sortierung: naechsteSortierung(detail),
    teilbereich: null,
    kurzbeschreibung: String(stand.beschreibung || '').trim() || null,
    ...(struktur ? { beschreibung_struktur: struktur, beschreibung: strukturZuText(struktur), beschreibung_quelle: 'user' } : {}),
    ...(stand.produkt?.id ? { produkt_id: stand.produkt.id } : {}),
    verarbeitung_status: null
  };
}

async function anlegen(detail, root) {
  const stand = entwurf(detail);
  if (!kannAnlegen(stand) || detail._schnellLaeuft) return;
  detail._schnellLaeuft = true;
  const knopf = anlegenKnopf(root);
  if (knopf) { knopf.disabled = true; knopf.classList.add('is-loading'); }
  try {
    const neu = await strategieService.createStrategieItem(schnellInsert(detail, stand));
    if (stand.produkt?.id) neu.produkt = { id: stand.produkt.id, name: stand.produkt.name };
    if (stand.creator?.id) {
      try {
        await strategieService.assignCastingItem(neu.id, stand.creator.id);
        Object.assign(neu, { creator_auswahl_item_id: stand.creator.id, casting_eintrag: stand.creator.eintrag || null });
      } catch (error) {
        window.toastSystem?.show(`Konzept angelegt, Creator nicht verknüpft: ${error.message}`, 'warning');
      }
    }
    const vorhanden = detail.items.find((i) => i.id === neu.id);
    if (vorhanden) Object.assign(vorhanden, neu);
    else detail.items.push(neu);
    Object.assign(stand, { titel: '', hook: '', beschreibung: '' });
    detail._zuletztAngelegt = neu.id;
    detail._schnellFokus = 'titel';
    detail.rerenderItemsTable();
  } catch (error) {
    console.error('Schnellerfassung fehlgeschlagen:', error);
    window.toastSystem?.show(error.message || 'Konzept konnte nicht angelegt werden', 'error');
    if (knopf) knopf.classList.remove('is-loading');
    syncKnopf(detail, root);
  } finally {
    detail._schnellLaeuft = false;
  }
}

function waehle(detail, art) {
  const stand = entwurf(detail);
  const draft = { id: null, strategie_id: detail.strategieId, creator_auswahl_item_id: stand.creator?.id || null, produkt_id: stand.produkt?.id || null };
  const fertig = () => detail.rerenderItemsTable();
  if (art === 'creator') {
    new StrategieCreatorDrawer(detail).open(draft, {
      onPick: (eintrag) => {
        const name = eintrag?.name || `${eintrag?.creator?.vorname || ''} ${eintrag?.creator?.nachname || ''}`.trim();
        stand.creator = { id: eintrag.id, name, eintrag };
        fertig();
      }
    });
    return;
  }
  new StrategieProduktDrawer(detail).open(draft, {
    onPick: (produkt) => {
      stand.produkt = { id: produkt.id, name: produkt.name || '' };
      fertig();
    }
  });
}

/** Fokus nach dem Neuzeichnen zurück ins zuletzt bearbeitete Feld. */
export function stelleSchnellFokusWieder(detail, root) {
  const name = detail._schnellFokus;
  if (!name) return;
  detail._schnellFokus = null;
  const el = root?.querySelector(`[data-schnell-feld="${name}"]`);
  if (!el) return;
  el.focus();
  const ende = el.value.length;
  el.setSelectionRange?.(ende, ende);
}

export function bindSchnellerfassung(detail, root, signal) {
  const zeile = root?.querySelector('.konzept-schnell-zeile');
  if (!zeile) return;
  const stand = entwurf(detail);

  zeile.addEventListener('input', (e) => {
    const name = e.target?.dataset?.schnellFeld;
    if (!FELDER.includes(name)) return;
    stand[name] = e.target.value;
    syncKnopf(detail, root);
  }, { signal });

  zeile.addEventListener('focusin', (e) => {
    const name = e.target?.dataset?.schnellFeld;
    if (name) detail._schnellFokusAktiv = name;
  }, { signal });
  zeile.addEventListener('focusout', () => { detail._schnellFokusAktiv = null; }, { signal });

  zeile.addEventListener('keydown', (e) => {
    if (!e.target?.dataset?.schnellFeld) return;
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void anlegen(detail, root);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      Object.assign(stand, { titel: '', hook: '', beschreibung: '' });
      zeile.querySelectorAll('[data-schnell-feld]').forEach((el) => { el.value = ''; });
      syncKnopf(detail, root);
    }
  }, { signal });

  zeile.addEventListener('click', (e) => {
    if (e.target.closest('.konzept-schnell-anlegen')) {
      e.preventDefault();
      void anlegen(detail, root);
      return;
    }
    const loesen = e.target.closest('[data-schnell-loesen]');
    if (loesen) {
      e.preventDefault();
      stand[loesen.dataset.schnellLoesen] = null;
      detail.rerenderItemsTable();
      return;
    }
    if (e.target.closest('.konzept-schnell-creator')) { e.preventDefault(); waehle(detail, 'creator'); return; }
    if (e.target.closest('.konzept-schnell-produkt')) { e.preventDefault(); waehle(detail, 'produkt'); }
  }, { signal });
}
