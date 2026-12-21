// dashboardVideos.js
// Kooperation · Videos (Paper 05 · Videos): Tabelle der Content-Stücke mit Status, Rückmeldung,
// Content-Abgabe, Posting-Datum und den Upload-Spalten je Lieferart (fertiges Video oder Raw Cut,
// Bilder, Stories). Darunter der Bereich Rohmaterial (dashboardRohmaterial.js).

import { escapeHtml } from '../../core/format.js';
import { datumKurz } from './dashboardUebersicht.js';
import { kooperationsKopfHtml } from './dashboardKooperationKopf.js';
import {
  BILDER_WORT, STATUS, STORY_WORT, acceptVon, hauptSpalte, hauptZiel, pruefeDatei, rueckmeldungText,
  stueckKicker, untertitel, zelle,
} from './dashboardVideosModell.js';
import { bindeZellUpload, knopfHtml } from './dashboardZellUpload.js';
import { abschnittKopfHtml, bindeRohmaterial, rohmaterialHtml } from './dashboardRohmaterial.js';

function spalten(lieferart) {
  const haupt = hauptSpalte(lieferart);
  return [
    { key: 'stueck', label: 'Content-Stück', klasse: 'is-stueck' },
    { key: 'status', label: 'Status', klasse: 'is-status' },
    { key: 'rueckmeldung', label: 'Rückmeldung', klasse: 'is-rueckmeldung' },
    { key: 'abgabe', label: 'Content-Abgabe', klasse: 'is-datum' },
    { key: 'posting', label: 'Posting-Datum', klasse: 'is-datum' },
    ...(haupt ? [{ key: 'haupt', label: haupt, klasse: 'is-haupt' }] : []),
    { key: 'bilder', label: 'Bilder', klasse: 'is-bilder' },
    { key: 'stories', label: 'Stories', klasse: 'is-stories' },
  ];
}

const strich = '<span class="cdash-vtab__strich">–</span>';

function zelleHtml(inhalt) {
  if (inhalt.art === 'knopf') return knopfHtml(inhalt.label, { daten: 'data-zelle-knopf' });
  if (inhalt.art === 'leer') return strich;
  return `
    <span class="cdash-vtab__datei">
      <span class="cdash-vtab__name">${escapeHtml(inhalt.name)}</span>
      <span class="cdash-vtab__unterzeile">${escapeHtml(inhalt.unterzeile)}</span>
    </span>`;
}

function uploadZelle(klasse, ziel, stueck, inhalt) {
  const attr = inhalt.art === 'knopf' ? ` data-zelle="${escapeHtml(ziel)}" data-video="${escapeHtml(stueck.id)}"` : '';
  return `<td class="cdash-vtab__zelle ${klasse}"${attr}>${zelleHtml(inhalt)}</td>`;
}

function zeileHtml(stueck, daten) {
  const status = STATUS[stueck.zustand] || STATUS.offen;
  const datum = (wert) => (wert ? escapeHtml(datumKurz(wert)) : strich);
  const haupt = hauptSpalte(daten.lieferart)
    ? uploadZelle('is-haupt', hauptZiel(daten.lieferart), stueck, zelle(stueck.haupt, { zustand: stueck.zustand }))
    : '';
  return `
    <tr>
      <td class="cdash-vtab__zelle is-stueck">
        <span class="cdash-vtab__kicker">${escapeHtml(stueckKicker(stueck))}</span>
        <span class="cdash-vtab__titel">${escapeHtml(stueck.titel)}</span>
      </td>
      <td class="cdash-vtab__zelle is-status"><span class="cdash-tag is-${status.ton}">${escapeHtml(status.text)}</span></td>
      <td class="cdash-vtab__zelle is-rueckmeldung"><span class="cdash-vtab__text">${escapeHtml(rueckmeldungText(stueck, daten.lieferart))}</span></td>
      <td class="cdash-vtab__zelle is-datum">${datum(stueck.contentAbgabe)}</td>
      <td class="cdash-vtab__zelle is-datum">${datum(stueck.postingDatum)}</td>
      ${haupt}
      ${uploadZelle('is-bilder', 'bilder', stueck, zelle(stueck.bilder, { wort: BILDER_WORT }))}
      ${uploadZelle('is-stories', 'story', stueck, zelle(stueck.stories, { wort: STORY_WORT }))}
    </tr>`;
}

function tabelleHtml(daten) {
  const s = spalten(daten.lieferart);
  return `
    <div class="cdash-vtab">
      <table class="cdash-vtab__tabelle is-breit">
        <thead><tr>${s.map((c) => `<th class="cdash-vtab__kopf ${c.klasse}">${escapeHtml(c.label)}</th>`).join('')}</tr></thead>
        <tbody>${daten.stuecke.map((st) => zeileHtml(st, daten)).join('')}</tbody>
      </table>
    </div>`;
}

/**
 * @param {{ inhalt: HTMLElement, links: HTMLElement }} rahmen
 * @param {object} koop - Kopf der Kooperation
 * @param {object} daten - Antwort der Aktion `videos`
 * @param {{ onZurueck, hochladen: (ziel, file, extra, onProgress) => Promise<{ok, fehler?}>, onFertig: () => void }} opts
 */
export function renderVideos(rahmen, koop, daten, { onZurueck, hochladen, onFertig }) {
  const { inhalt: ziel, links } = rahmen;
  links.innerHTML = '';
  ziel.innerHTML = `
    <article class="cdash-seite cdash-seite--band">
      ${kooperationsKopfHtml(koop)}
      <div class="cdash-videos">
        <section class="cdash-abschnitt">${abschnittKopfHtml('Content-Stücke', untertitel(daten))}${tabelleHtml(daten)}</section>
        ${daten.rohmaterialBereich ? rohmaterialHtml(daten) : ''}
      </div>
    </article>`;

  ziel.querySelector('[data-zurueck]').addEventListener('click', onZurueck);
  ziel.querySelectorAll('[data-zelle]').forEach((z) => {
    const uploadZiel = z.dataset.zelle;
    bindeZellUpload(z, {
      accept: acceptVon(uploadZiel),
      mehrere: uploadZiel === 'bilder' || uploadZiel === 'story',
      pruefen: (file) => pruefeDatei(uploadZiel, file),
      hochladen: (file, onProgress) => hochladen(uploadZiel, file, { videoId: z.dataset.video }, onProgress),
      onFertig,
    });
  });
  const roh = ziel.querySelector('[data-rohmaterial]');
  if (roh) bindeRohmaterial(roh, daten, { hochladen, onFertig });
}
