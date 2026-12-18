// kalenderPdfEintrag.js
// Markup der Videos im Kalender-PDF: Eintrag in der Tageszelle (Monat, Woche kompakt) und Karte der Wochenansicht.
// Beide zeigen das Profilbild des Creators (der Anfangsbuchstabe liegt
// darunter, falls das Bild nicht lädt) und kürzen nichts ab: Titel, Creator und „Plattform · Typ“ brechen um.
// Reine Funktionen ohne DOM wie die Vorlage.

import { escapeHtml as esc } from '../../core/format.js';
import { bildUrl } from '../report-pdf/pdfRahmen.js';
import { FARBEN, OHNE_FARBE } from './kalenderPdfStil.js';
import { punkte } from './kalenderPdfZeilen.js';

export const farbStil = (index) => {
  const f = (Number.isInteger(index) && FARBEN[index]) || OHNE_FARBE;
  return `--kp-bg:${f.bg};--kp-dot:${f.dot};--kp-text:${f.text}`;
};

const titelOder = (e, klasse) => (e.titel
  ? `<span class="${klasse}">${esc(e.titel)}</span>`
  : `<span class="${klasse} is-leer">Ohne Titel</span>`);

const produktionHtml = (e, klasse) => `<span class="${klasse}">${esc(e.produktion)}</span>`;

/** Name als Link aufs Instagram-Profil. Ohne Account bleibt er Text. */
const creatorHtml = (e) => (e.instagramUrl
  ? `<a href="${esc(e.instagramUrl)}">${esc(e.creator)}</a>`
  : esc(e.creator));

// Zeichen, die aus url('…') ausbrechen könnten, als %XX
const cssUrl = (url) => url.replace(/['"()\\\s]/g, c => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`);

/**
 * Runder Avatar: Profilbild über dem Anfangsbuchstaben. Das Bild ist ein Hintergrund und kein <img>: lädt es
 * nicht (Chromium in der Function sperrt fremde Hosts), bleibt der Buchstabe stehen statt eines Fehler-Icons.
 */
export function avatarHtml(e, klasse = '') {
  const bild = bildUrl(e.bild);
  const foto = bild ? `<span class="kp-avatar__bild" style="background-image:url('${esc(cssUrl(bild))}')"></span>` : '';
  return `<span class="kp-avatar${klasse ? ` ${klasse}` : ''}">${esc(e.initial)}${foto}</span>`;
}

/**
 * Wie die Kompakt-Karte des Kalenders: Avatar, Titel, Creator, darunter Plattform · Typ, bei mehreren
 * Produktionen im PDF mit der Produktion davor.
 */
export function eintragHtml(e, { mitProduktion }) {
  const format = punkte(e.format);
  const extra = mitProduktion
    ? `${produktionHtml(e, 'kp-eintrag__produktion')}${format ? `\u00a0· ${esc(format)}` : ''}`
    : esc(format);
  return `<div class="kp-eintrag" style="${farbStil(e.farbe)}">${avatarHtml(e)}<span class="kp-eintrag__text">${titelOder(e, 'kp-eintrag__titel')}<span class="kp-eintrag__creator">${creatorHtml(e)}</span><span class="kp-eintrag__format">${extra}</span></span></div>`;
}

export function karteHtml(e) {
  const poster = bildUrl(e.posterUrl);
  return `
          <div class="kp-karte" style="${farbStil(e.farbe)}">
            <div class="kp-karte__medien">
              <div class="kp-karte__poster">${poster ? `<img src="${esc(poster)}" alt="">` : esc(e.initial)}</div>
              ${avatarHtml(e, 'kp-avatar--bubble')}
            </div>
            <div class="kp-karte__text">
              ${titelOder(e, 'kp-karte__titel')}
              <div class="kp-karte__creator">${creatorHtml(e)}</div>
              <div class="kp-karte__format">${esc(punkte(e.format))}</div>
              <div class="kp-karte__produktion"><span class="kp-dot"></span><span>${esc(e.produktion)}</span></div>
            </div>
          </div>`;
}