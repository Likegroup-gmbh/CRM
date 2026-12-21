// creatorAenderungsprotokoll.js
// Tab „Änderungsprotokoll“ in der Creator-Akte (Paper: CRM · Änderungsprotokoll).
// Jedes Speichern der Stammdaten ist ein Eintrag (aus dem Creator-Dashboard oder dem CRM),
// je Feld alt und neu. „Wiederherstellen“ setzt ein Feld auf den alten Wert und schreibt dabei
// selbst einen neuen Eintrag (RPC creator_aenderung_wiederherstellen).

import { escapeHtml } from '../../core/format.js';
import { bindSegmentSwitches, renderSegmentSwitch } from '../../core/components/SegmentSwitch.js';
import { renderEmptyState } from '../../core/components/EmptyState.js';
import { feldAnzeige, feldLabel, PROTOKOLL_FELDER } from '../../../supabase/functions/_shared/stammdaten/felder.ts';

export const QUELLE_LABEL = { dashboard: 'Creator-Dashboard', crm: 'CRM' };
const FILTER = [
  { value: 'alle', label: 'Alle' },
  { value: 'dashboard', label: 'Creator-Dashboard' },
  { value: 'crm', label: 'CRM' },
];
const REIHENFOLGE = PROTOKOLL_FELDER.map((f) => f.key);

export function zeitText(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const zwei = (n) => String(n).padStart(2, '0');
  return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}, ${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}

/** Zeilen eines Eintrags in fester Feldreihenfolge, mit lesbarem alt und neu. */
export function eintragZeilen(eintrag) {
  return Object.entries(eintrag.felder || {})
    .sort(([a], [b]) => REIHENFOLGE.indexOf(a) - REIHENFOLGE.indexOf(b))
    .map(([feld, w]) => ({ feld, label: feldLabel(feld), alt: feldAnzeige(feld, w?.alt), neu: feldAnzeige(feld, w?.neu) }));
}

export function gruppenText(eintrag, anzahl) {
  return [eintrag.von_name, QUELLE_LABEL[eintrag.quelle] || eintrag.quelle, `${anzahl} ${anzahl === 1 ? 'Feld' : 'Felder'}`].join(' · ');
}

function tabelleHtml(eintraege, darfWiederherstellen) {
  const zeilen = eintraege.map((e) => {
    const felder = eintragZeilen(e);
    return `
      <tr class="table-group-header">
        <td colspan="4"><span class="table-group-title">
          <span class="table-group-label">${escapeHtml(zeitText(e.created_at))}</span>
          <span class="aenderung__wer">${escapeHtml(gruppenText(e, felder.length))}</span>
        </span></td>
      </tr>
      ${felder.map((f) => `
        <tr>
          <td>${escapeHtml(f.label)}</td>
          <td><s class="aenderung__alt">${escapeHtml(f.alt)}</s></td>
          <td>${escapeHtml(f.neu)}</td>
          <td>${darfWiederherstellen ? `<button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm"
            data-wiederherstellen="${escapeHtml(e.id)}" data-feld="${escapeHtml(f.feld)}">Wiederherstellen</button>` : ''}</td>
        </tr>`).join('')}`;
  }).join('');
  return `
    <div class="data-table-container">
      <table class="data-table data-table--grouped aenderung__tabelle">
        <colgroup><col style="width: 16%"><col style="width: 34%"><col style="width: 34%"><col style="width: 16%"></colgroup>
        <thead><tr><th>Feld</th><th>Alt</th><th>Neu</th><th>Aktionen</th></tr></thead>
        <tbody>${zeilen}</tbody>
      </table>
    </div>`;
}

function leerHtml(filter) {
  return renderEmptyState({
    icon: 'clock',
    title: 'Noch keine Änderungen',
    text: filter === 'alle'
      ? 'Sobald jemand Stammdaten im CRM oder im Creator-Dashboard speichert, steht es hier.'
      : `Keine Änderungen aus ${QUELLE_LABEL[filter]}.`,
  });
}

/**
 * Lädt und zeigt das Protokoll im Tab-Pane. Nach „Wiederherstellen“ meldet es entityUpdated,
 * die Akte lädt neu und hängt den Tab wieder ein.
 * @param {HTMLElement} pane
 * @param {string} creatorId
 */
export async function mountAenderungsprotokoll(pane, creatorId) {
  if (!pane) return;
  pane._aenderungLoesen?.();
  pane.innerHTML = '<div class="aenderung__laden">Änderungsprotokoll wird geladen …</div>';
  const { data, error } = await window.supabase
    .from('creator_aenderung')
    .select('id, quelle, von_name, felder, created_at, wiederhergestellt_aus')
    .eq('creator_id', creatorId)
    .order('created_at', { ascending: false })
    .limit(200);
  if (!pane.isConnected) return;
  if (error) {
    pane.innerHTML = `<p class="aenderung__fehler">Das Änderungsprotokoll konnte nicht geladen werden.</p>`;
    return;
  }
  const eintraege = (data || []).filter((e) => Object.keys(e.felder || {}).length);
  const darfWiederherstellen = Boolean(window.canEdit?.('creator'));
  let filter = 'alle';

  pane.innerHTML = `
    <div class="aenderung__kopf">
      ${renderSegmentSwitch({ id: 'aenderung-quelle', options: FILTER, value: filter })}
      <p class="aenderung__hinweis">Jedes Speichern ist ein Eintrag. „Wiederherstellen“ setzt den alten Wert und schreibt selbst einen neuen Eintrag.</p>
    </div>
    <div data-aenderung-liste></div>`;
  const liste = pane.querySelector('[data-aenderung-liste]');
  const zeichne = () => {
    const sichtbar = filter === 'alle' ? eintraege : eintraege.filter((e) => e.quelle === filter);
    liste.innerHTML = sichtbar.length ? tabelleHtml(sichtbar, darfWiederherstellen) : leerHtml(filter);
  };
  zeichne();

  const segmentLoesen = bindSegmentSwitches(pane, (_id, wert) => { filter = wert; zeichne(); });
  const beiKlick = async (e) => {
    const knopf = e.target.closest('[data-wiederherstellen]');
    if (!knopf) return;
    knopf.disabled = true;
    const { error: fehler } = await window.supabase.rpc('creator_aenderung_wiederherstellen', {
      p_eintrag: knopf.dataset.wiederherstellen,
      p_feld: knopf.dataset.feld,
    });
    if (fehler) {
      knopf.disabled = false;
      window.toastSystem?.show?.(fehler.message || 'Wiederherstellen hat nicht geklappt.', 'error');
      return;
    }
    window.toastSystem?.show?.(`${feldLabel(knopf.dataset.feld)} wiederhergestellt.`, 'success');
    window.dispatchEvent(new CustomEvent('entityUpdated', { detail: { entity: 'creator', id: creatorId, action: 'updated' } }));
  };
  pane.addEventListener('click', beiKlick);
  pane._aenderungLoesen = () => {
    segmentLoesen();
    pane.removeEventListener('click', beiKlick);
  };
}
