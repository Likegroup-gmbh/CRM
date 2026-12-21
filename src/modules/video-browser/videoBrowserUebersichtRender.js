// videoBrowserUebersichtRender.js
// HTML der Liste im Videos-Tab: Leiste mit Gesamtfortschritt, Produktions-Link und "Alle als ZIP",
// darunter die Standard-Tabelle (data-table) aufgebaut wie die Auswertung: je Creator ein <tbody>, der
// Creator (Bild, Link, Fortschritt, Ordner-Link, ZIP) steht einmal links über alle seine Videos.
// Jede Aktion sitzt sichtbar in der Zeile und braucht genau einen Klick. Reine Funktionen (Daten rein, String raus).

import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml as esc } from '../../core/format.js';
import { renderTableIdentity } from '../../core/format/tableIdentity.js';
import { renderSortHeaderCell } from '../../core/list/sortableHeader.js';
import { renderVerknuepfungPill } from '../../core/ui/verknuepfungPill.js';
import { creatorLinkButton, produktionLinkButton } from './videoBrowserAblage.js';
import { freigabeButtonHtml, kannFreigeben } from './videoBrowserFreigabe.js';
import { kommentarZeit, plural } from './videoBrowserFormat.js';
import { iconButton, statusBadge } from './videoBrowserRenderParts.js';
import { gesamtFortschritt, zipEintraege, zipFremdZeilen } from './videoBrowserUebersichtModell.js';
import { kannRueckmelden } from './videoBrowserSichtung.js';

const SPALTEN = [
  { label: 'Creator', className: 'vb-ueb-creator' },
  { label: 'Video' },
  { label: 'Content-Format' },
  { label: 'Fassung' },
  { label: 'Status' },
  { label: 'Freigegeben' },
  { label: 'Letzte Anmerkung' },
  { label: '', className: 'vb-ueb-aktionen-zelle' }
];
const ANMERKUNG_MAX = 140;

const istGast = () => !!(window.isGast?.() || window.guestShare);

/** "2 gebucht · 2 geliefert · 1 freigegeben" mit zweistufigem Balken (geliefert hell, freigegeben voll). */
export function fortschrittHtml(f, { klein = false } = {}) {
  const anteil = (n) => (f.gebucht ? Math.round((n / f.gebucht) * 100) : 0);
  const fertig = f.gebucht > 0 && f.freigegeben >= f.gebucht;
  return `
    <span class="vb-ueb-fortschritt${klein ? ' vb-ueb-fortschritt--klein' : ''}${fertig ? ' is-complete' : ''}" style="--geliefert: ${anteil(f.geliefert)}%; --freigegeben: ${anteil(f.freigegeben)}%">
      <span class="vb-ueb-fortschritt__bar" aria-hidden="true"></span>
      <span class="vb-ueb-fortschritt__text">
        <strong>${f.gebucht}</strong> gebucht · <strong>${f.geliefert}</strong> geliefert · <strong>${f.freigegeben}</strong> freigegeben
      </span>
    </span>`;
}

// Ein hinterlegter Ordner-Link zählt als eine Datei, bis der Server beim ZIP seinen Inhalt nennt
const zipAnzahl = (zeilen) => zipEintraege(zeilen).length + zipFremdZeilen(zeilen).length;

function zipButton(id, anzahl, { text = 'ZIP' } = {}) {
  if (!anzahl) return '';
  const titel = `${plural(anzahl, 'Datei', 'Dateien')} als ZIP herunterladen`;
  return `<button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm vb-ueb-zip" data-vb-ueb-zip="${esc(id)}" title="${esc(titel)}">${icon('archive-box')}<span>${esc(text)}</span></button>`;
}

function fassungHtml(fassung) {
  if (!fassung) return '<span class="vb-ueb-leer">–</span>';
  const formate = fassung.formate.length ? ` · ${fassung.formate.join(', ')}` : '';
  return `<span class="vb-ueb-fassung${fassung.final ? ' vb-ueb-fassung--final' : ''}">${fassung.final ? icon('star') : ''}${esc(fassung.label + formate)}</span>`;
}

function freigabeHtml(z, ctx) {
  if (ctx.team) {
    const label = z.freigabe ? 'Freigegeben' : 'Offen';
    return `
      <button type="button" class="vb-ueb-switch${z.freigabe ? ' is-on' : ''}" role="switch" aria-checked="${z.freigabe}" data-vb-ueb-freigabe="${esc(z.id)}" title="${esc(z.freigabe ? 'Freigabe zurücknehmen' : 'Als freigegeben markieren')}">
        <span class="vb-ueb-switch__track" aria-hidden="true"><span class="vb-ueb-switch__thumb"></span></span>
        <span class="vb-ueb-switch__label">${label}</span>
      </button>`;
  }
  if (kannFreigeben(ctx, z.row)) return freigabeButtonHtml(z.row, { secondary: true });
  return z.freigabe ? `<span class="vb-ueb-ja">${icon('check')}Freigegeben</span>` : '<span class="vb-ueb-leer">Offen</span>';
}

function anmerkungHtml(z) {
  const a = z.anmerkung;
  if (!a) return '<span class="vb-ueb-leer">Keine Anmerkung</span>';
  const text = a.text.length > ANMERKUNG_MAX ? `${a.text.slice(0, ANMERKUNG_MAX - 1)}…` : a.text;
  const meta = [a.author?.name, kommentarZeit(a.createdAt)].filter(Boolean).join(' · ');
  return `
    <button type="button" class="vb-ueb-anmerkung" data-vb-ueb-anmerkung="${esc(z.id)}" title="Im Video öffnen">
      <span class="vb-ueb-anmerkung__meta">${a.author?.role === 'kunde' ? '<span class="vb-ueb-anmerkung__kunde">Kunde</span>' : ''}${esc(meta)}</span>
      <span class="vb-ueb-anmerkung__text">${esc(text)}</span>
    </button>`;
}

function aktionenHtml(z, ctx) {
  const teilbar = !istGast() && (z.datei?.asset?.ablage === 'sharepoint' || z.sharepointAufgeloest);
  const teilen = teilbar
    ? iconButton('share-nodes', 'Link zum Video kopieren (ohne Anmeldung, 1 Jahr)', `data-vb-ueb-teilen="${esc(z.id)}"`)
    : '';
  const download = ctx.canDownload && z.datei
    ? iconButton('download', 'Video herunterladen', `data-vb-ueb-download="${esc(z.id)}"`)
    : '';
  const link = ctx.team && z.sharepointLink
    ? `<a class="vb-icon-btn" href="${esc(z.sharepointLink)}" target="_blank" rel="noopener" title="Hinterlegten SharePoint-Link öffnen" aria-label="Hinterlegten SharePoint-Link öffnen">${icon('external-link')}</a>`
    : '';
  return `<span class="vb-ueb-aktionen">${sichtungKnoepfe(z, ctx)}${teilen}${download}${link}</span>`;
}

/** Sichtung (Team): Zurück an Creator und Annehmen; sonst bei Dashboard-Kooperationen Rückmeldung schreiben. */
function sichtungKnoepfe(z, ctx) {
  if (!ctx.team) return '';
  if (z.sichtung?.length) {
    return `
      <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-vb-ueb-zurueck="${esc(z.id)}">Zurück an Creator</button>
      <button type="button" class="mdc-btn mdc-btn--create mdc-btn--sm" data-vb-ueb-annehmen="${esc(z.id)}">${icon('check-circle', { size: 16 })}<span>Annehmen</span></button>`;
  }
  if (!kannRueckmelden(z, ctx)) return '';
  return `<button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-vb-ueb-rueckmeldung="${esc(z.id)}">${icon('chat-bubble-left', { size: 16 })}<span>Rückmeldung schreiben</span></button>`;
}

/** Video wie der Post in der Auswertung: Icon, "Video 1" (öffnet die Vollansicht), Titel darunter. */
function videoZelle(z) {
  return renderTableIdentity({
    iconHtml: icon('film', { size: 16 }),
    nameHtml: `<button type="button" class="vb-ueb-video__btn" data-vb-ueb-open="${esc(z.id)}" title="Video öffnen">${esc(z.label)}</button>`,
    subHtml: z.titel ? `<span class="vb-ueb-video__titel" title="${esc(z.titel)}">${esc(z.titel)}</span>` : ''
  });
}

const darfCreatorOeffnen = () => !istGast()
  && window.canViewPage?.('creator') !== false
  && window.currentUser?.permissions?.creator?.can_view !== false;

/**
 * Creator wie in der Auswertung: Profilbild und Name (mit Recht als Link auf den Creator), darunter
 * Fortschritt, Ordner-Link und ZIP. Steht einmal links über alle Videos der Gruppe.
 */
function creatorZelle(g, ctx) {
  const name = g.name || '';
  const href = g.koop.creatorId ? `/creator/${g.koop.creatorId}` : '';
  const nameHtml = href && darfCreatorOeffnen()
    ? renderVerknuepfungPill({ kind: 'creator', label: name, href, attrs: 'data-vb-ueb-creator' })
    : `<span class="vb-ueb-creator__name" title="${esc(name)}">${esc(name || 'Ohne Creator')}</span>`;
  const zip = ctx.canDownload ? zipButton(g.id, zipAnzahl(g.zeilen)) : '';
  const aktionen = `${creatorLinkButton(g.koops, g.name)}${zip}`;
  return `
    ${renderTableIdentity({ url: g.koop.avatarUrl, name, iconHtml: name ? '' : icon('user', { size: 16 }), nameHtml })}
    <div class="vb-ueb-creator__meta">
      ${fortschrittHtml(g.fortschritt, { klein: true })}
      ${aktionen.trim() ? `<span class="vb-ueb-creator__aktionen">${aktionen}</span>` : ''}
    </div>`;
}

/** `kopf`: Creator-Zelle, nur in der ersten Zeile der Gruppe. */
function zeileHtml(z, ctx, kopf = '') {
  return `
    <tr class="vb-ueb-zeile" data-vb-ueb-zeile="${esc(z.id)}">
      ${kopf}
      <td class="vb-ueb-video">${videoZelle(z)}</td>
      <td>${z.contentArt ? esc(z.contentArt) : '<span class="vb-ueb-leer">–</span>'}</td>
      <td>${fassungHtml(z.fassung)}</td>
      <td>${statusBadge(z.status)}</td>
      <td>${freigabeHtml(z, ctx)}</td>
      <td class="vb-ueb-anmerkung-zelle">${anmerkungHtml(z)}</td>
      <td class="vb-ueb-aktionen-zelle">${aktionenHtml(z, ctx)}</td>
    </tr>`;
}

function gruppeHtml(g, ctx) {
  const kopf = `<td class="vb-ueb-creator" rowspan="${g.zeilen.length}" data-vb-ueb-gruppenkopf>${creatorZelle(g, ctx)}</td>`;
  return `
    <tbody class="vb-ueb-gruppe" data-vb-ueb-gruppe="${esc(g.id)}">
      ${g.zeilen.map((z, i) => zeileHtml(z, ctx, i === 0 ? kopf : '')).join('')}
    </tbody>`;
}

/** Leiste über der Tabelle: Summe, Produktions-Link (Team) und ZIP über alles. */
export function uebersichtLeisteHtml(gruppen, ctx) {
  const alle = gruppen.flatMap(g => g.zeilen);
  const zip = ctx.canDownload ? zipButton('alle', zipAnzahl(alle), { text: 'Alle als ZIP' }) : '';
  return `
    <div class="vb-ueb-leiste">
      ${fortschrittHtml(gesamtFortschritt(gruppen), { klein: true })}
      <span class="vb-ueb-leiste__aktionen">
        ${produktionLinkButton(ctx, { text: true })}
        ${zip}
      </span>
    </div>`;
}

/** Tabelle oder leerer Zustand. */
export function uebersichtTabelleHtml(gruppen, ctx, { suche = '' } = {}) {
  if (!gruppen.length) {
    return suche
      ? `<div class="vb-empty"><p>Keine Treffer für „${esc(suche)}“.</p><button type="button" class="mdc-btn mdc-btn--secondary" data-vb-suche-clear>Suche leeren</button></div>`
      : '<p class="vb-empty">Noch keine Videos angelegt.</p>';
  }
  return `
    <div class="data-table-container vb-ueb-tabelle">
      <table class="data-table">
        <thead><tr>${SPALTEN.map(c => renderSortHeaderCell(c, null)).join('')}</tr></thead>
        ${gruppen.map(g => gruppeHtml(g, ctx)).join('')}
      </table>
    </div>`;
}
