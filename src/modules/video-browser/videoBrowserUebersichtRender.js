// videoBrowserUebersichtRender.js
// HTML der Übersicht im Videos-Tab: Leiste mit Gesamtfortschritt, Produktions-Link und "Alle als ZIP",
// darunter eine Tabelle mit einem Kopf je Creator (Fortschritt, Ordner-Link, ZIP) und einer Zeile je Video.
// Jede Aktion sitzt sichtbar in der Zeile und braucht genau einen Klick. Reine Funktionen (Daten rein, String raus).

import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml as esc } from '../../core/format.js';
import { creatorLinkButton, produktionLinkButton } from './videoBrowserAblage.js';
import { freigabeButtonHtml, kannFreigeben } from './videoBrowserFreigabe.js';
import { kommentarZeit, plural } from './videoBrowserFormat.js';
import { avatar, iconButton, statusBadge } from './videoBrowserRenderParts.js';
import { gesamtFortschritt, zipEintraege, zipFremdZeilen } from './videoBrowserUebersichtModell.js';

const SPALTEN = ['Video', 'Content-Format', 'Fassung', 'Status', 'Freigegeben', 'Letzte Anmerkung', ''];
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
  return `<span class="vb-ueb-aktionen">${teilen}${download}${link}</span>`;
}

function zeileHtml(z, ctx) {
  return `
    <tr class="vb-ueb-zeile" data-vb-ueb-zeile="${esc(z.id)}">
      <td class="vb-ueb-video">
        <button type="button" class="vb-ueb-video__btn" data-vb-ueb-open="${esc(z.id)}" title="Video öffnen">
          <span class="vb-ueb-video__nr">${esc(z.label)}</span>
          ${z.titel ? `<span class="vb-ueb-video__titel">${esc(z.titel)}</span>` : ''}
        </button>
      </td>
      <td>${z.contentArt ? esc(z.contentArt) : '<span class="vb-ueb-leer">–</span>'}</td>
      <td>${fassungHtml(z.fassung)}</td>
      <td>${statusBadge(z.status)}</td>
      <td>${freigabeHtml(z, ctx)}</td>
      <td class="vb-ueb-anmerkung-zelle">${anmerkungHtml(z)}</td>
      <td class="vb-ueb-aktionen-zelle">${aktionenHtml(z, ctx)}</td>
    </tr>`;
}

function gruppeHtml(g, ctx) {
  const zip = ctx.canDownload ? zipButton(g.id, zipAnzahl(g.zeilen)) : '';
  return `
    <tbody class="vb-ueb-gruppe" data-vb-ueb-gruppe="${esc(g.id)}">
      <tr class="vb-ueb-kopf">
        <th colspan="${SPALTEN.length}" scope="rowgroup">
          <div class="vb-ueb-kopf__inner">
            ${avatar(g.koop)}
            <span class="vb-ueb-kopf__name">${esc(g.name)}</span>
            ${fortschrittHtml(g.fortschritt)}
            <span class="vb-ueb-kopf__aktionen">
              ${creatorLinkButton(g.koops, g.name)}
              ${zip}
            </span>
          </div>
        </th>
      </tr>
      ${g.zeilen.map(z => zeileHtml(z, ctx)).join('')}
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
    <table class="vb-ueb-tabelle">
      <thead><tr>${SPALTEN.map(s => `<th scope="col">${esc(s)}</th>`).join('')}</tr></thead>
      ${gruppen.map(g => gruppeHtml(g, ctx)).join('')}
    </table>`;
}
