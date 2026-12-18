// videoBrowserRohSichtung.js
// Rohmaterial aus dem Creator-Dashboard im Ordner (Paper 09 · Rohmaterial markieren): im Detail einer
// Datei Status, Originalname, "Annehmen" (solange in Sichtung) und "Zum Ersetzen markieren" mit
// Pflichtgrund. Der Creator sieht die markierte Datei mit "Bitte ersetzen" und lädt sie neu hoch.
// Raw Cuts stehen nicht in der Rohmaterial-Liste des Dashboards; sie laufen über Zurück an Creator.

import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml as esc } from '../../core/format.js';
import { ASSET_TABLE } from '../../core/assetDelete.js';

const ausDashboard = (a) => !!a?.sichtung;

/** Zustand einer Rohmaterial-Datei in der Sprache des Teams. */
export function rohSichtungStatus(a) {
  if (!ausDashboard(a)) return null;
  if (a.ersetzen_grund) return { key: 'ersetzen', label: 'Bitte ersetzen', tone: 'warning' };
  if (a.sichtung === 'in_sichtung') return { key: 'sichtung', label: 'In Sichtung', tone: 'warning' };
  return { key: 'angenommen', label: 'Angenommen', tone: 'success' };
}

/** Leiste im Detail einer Rohmaterial-Datei (Team). Leer für Team-Uploads. */
export function rohSichtungHtml(ctx) {
  const { item } = ctx.resolved;
  const a = item.asset;
  if (!ctx.team || !ctx.canUpload || item.type !== 'roh' || !ausDashboard(a)) return '';
  const status = rohSichtungStatus(a);
  const original = a.original_name ? `<span class="vb-roh-sichtung__original">Original: ${esc(a.original_name)}</span>` : '';
  const grund = a.ersetzen_grund ? `<span class="vb-roh-sichtung__grund">${esc(a.ersetzen_grund)}</span>` : '';
  const annehmen = a.sichtung === 'in_sichtung'
    ? `<button type="button" class="mdc-btn mdc-btn--create mdc-btn--sm" data-vb-roh-annehmen="${esc(item.id)}">${icon('check-circle', { size: 16 })}<span>Annehmen</span></button>`
    : '';
  const markieren = a.ersetzen_grund || a.raw_cut
    ? ''
    : `<button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-vb-roh-ersetzen="${esc(item.id)}">Zum Ersetzen markieren</button>`;
  return `
    <div class="vb-roh-sichtung">
      <div class="vb-roh-sichtung__text">
        <span class="status-badge ${esc(status.tone)} vb-status">${esc(status.label)}</span>
        ${grund}${original}
      </div>
      <div class="vb-roh-sichtung__aktionen">${markieren}${annehmen}</div>
    </div>`;
}

const benutzerId = () => window.currentUser?.id || null;

async function rohAktualisieren(id, werte, { nurInSichtung = false } = {}) {
  let q = window.supabase.from(ASSET_TABLE.roh).update(werte).eq('id', id);
  if (nurInSichtung) q = q.eq('sichtung', 'in_sichtung');
  const { error } = await q;
  if (error) throw error;
}

export function ersetzenSpalten(grund, id = benutzerId(), jetzt = new Date()) {
  return { ersetzen_grund: grund, ersetzen_markiert_am: jetzt.toISOString(), ersetzen_markiert_von: id };
}

async function ausfuehren(vb, button, aktion, erfolg) {
  if (button) button.disabled = true;
  try {
    await aktion();
    if (vb.destroyed) return;
    vb.toast('success', erfolg);
    await vb.reload();
  } catch (err) {
    console.error('Rohmaterial: Speichern fehlgeschlagen', err);
    if (!vb.destroyed) vb.toast('error', 'Das hat nicht geklappt.');
    if (button) button.disabled = false;
  }
}

export function rohAnnehmen(vb, button) {
  const werte = { sichtung: 'angenommen', angenommen_am: new Date().toISOString(), angenommen_von: benutzerId() };
  return ausfuehren(vb, button, () => rohAktualisieren(button.dataset.vbRohAnnehmen, werte, { nurInSichtung: true }), 'Datei angenommen.');
}

export async function rohErsetzenMarkieren(vb, button, { koop, item } = {}) {
  if (!item) return;
  const a = item.asset || {};
  const vorname = koop?.vorname || 'Der Creator';
  const kopf = [a.file_name || item?.name, a.original_name ? `Original ${a.original_name}` : ''].filter(Boolean).join(' · ');
  const antwort = await window.confirmationModal?.open({
    title: 'Zum Ersetzen markieren',
    message: `${esc(kopf)}<br><span class="vb-roh-sichtung__hinweis">${esc(`${vorname} sieht die Datei oben in der Liste mit „Bitte ersetzen“ und lädt unter demselben Namen neu hoch.`)}</span>`,
    confirmText: 'Markieren',
    cancelText: 'Abbrechen',
    danger: false,
    feld: { label: 'Grund (Pflicht)', pflicht: true }
  });
  if (!antwort?.confirmed || !antwort.wert) return;
  await ausfuehren(vb, button, () => rohAktualisieren(item.id, ersetzenSpalten(antwort.wert)), 'Zum Ersetzen markiert.');
}
