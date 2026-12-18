// dashboardRohmaterial.js
// Tab Videos · Rohmaterial (Paper 05 · Videos · Rohmaterial hochladen, Upload läuft und Fehler):
// Content-Stück und Bezeichnung wählen, die Vorschau zeigt den neuen Namen, Dateien ablegen.
// „Bereits hochgeladen“ listet die Dateien; laufende und fehlgeschlagene Uploads stehen oben.
// Löschen oder Überschreiben gibt es nicht, nur „Ersetzen“, wenn das Team darum bittet.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { datumKurz } from './dashboardUebersicht.js';
import { acceptVon, groesseText, pruefeDatei, rohStueck, stueckLabel } from './dashboardVideosModell.js';
import { naechsteLaufnummer, rohName } from './rohName.js';

const TEXT = 'Lade dein komplettes Rohmaterial hoch — den Schnitt übernehmen wir. Du kannst nichts löschen oder überschreiben.';
const HINWEIS = 'Videos (MP4, MOV, AVI, MKV, WEBM), Bilder (JPG, PNG, HEIC …) oder ZIP · max. 10 GB pro Datei';
const strich = '<span class="cdash-vtab__strich">–</span>';
const endung = (name) => (String(name).match(/\.([a-z0-9]{1,5})$/i)?.[1] || '').toLowerCase();

export function abschnittKopfHtml(titel, text) {
  return `
    <div class="cdash-abschnitt__kopf">
      <h2 class="cdash-abschnitt__titel">${escapeHtml(titel)}</h2>
      <p class="cdash-abschnitt__text">${escapeHtml(text)}</p>
    </div>`;
}

function stueckHtml(s) {
  return `${s.kicker ? `<span class="cdash-vtab__kicker">${escapeHtml(s.kicker)}</span>` : ''}<span class="cdash-vtab__titel">${escapeHtml(s.titel)}</span>`;
}

function zeileHtml(d) {
  const markiert = !!d.ersetzenGrund;
  return `
    <tr data-roh-zeile="${escapeHtml(d.id)}">
      <td class="cdash-vtab__zelle is-datei">
        <span class="cdash-vtab__titel">${escapeHtml(d.name)}</span>
        ${d.original ? `<span class="cdash-vtab__unterzeile">Original: ${escapeHtml(d.original)}</span>` : ''}
        <span class="cdash-vzelle__balken" data-roh-balken hidden><span></span></span>
        <span class="cdash-vzelle__fehler" data-roh-fehler hidden></span>
      </td>
      <td class="cdash-vtab__zelle is-stueck">${stueckHtml(rohStueck(d))}</td>
      <td class="cdash-vtab__zelle is-groesse">${escapeHtml(groesseText(d.groesse)) || strich}</td>
      <td class="cdash-vtab__zelle is-datum">${escapeHtml(datumKurz(d.am)) || strich}</td>
      <td class="cdash-vtab__zelle is-status" data-roh-status>${markiert ? '<span class="cdash-tag is-warnung">Bitte ersetzen</span>' : strich}</td>
      <td class="cdash-vtab__zelle is-rueckmeldung"><span class="cdash-vtab__text">${markiert ? escapeHtml(d.ersetzenGrund) : strich}</span></td>
      <td class="cdash-vtab__zelle is-aktion" data-roh-aktion>${markiert
    ? `<button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-roh-ersetzen>${icon('arrow-up-tray', { size: 14 })}<span>Ersetzen</span></button>`
    : strich}</td>
    </tr>`;
}

const leerHtml = `
  <tr data-roh-leer><td colspan="7" class="cdash-rtab__leer">
    ${icon('folder', { size: 20 })}<span>Noch keine Dateien hochgeladen</span>
  </td></tr>`;

export function rohmaterialHtml(daten) {
  const optionen = [
    ...daten.stuecke.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(stueckLabel(s))}</option>`),
    '<option value="">Allgemein</option>',
  ].join('');
  return `
    <section class="cdash-abschnitt" data-rohmaterial>
      ${abschnittKopfHtml('Rohmaterial', TEXT)}
      <div class="cdash-roh__upload">
        <div class="cdash-roh__felder">
          <label class="cdash-roh__feld">
            <span class="cdash-roh__label">Content-Stück</span>
            <select class="cdash-roh__eingabe" data-roh-stueck>${optionen}</select>
          </label>
          <label class="cdash-roh__feld">
            <span class="cdash-roh__label">Bezeichnung (optional)</span>
            <input type="text" class="cdash-roh__eingabe" data-roh-bezeichnung maxlength="60" placeholder="z. B. Küche, Outfit, B-Roll">
          </label>
          <p class="cdash-roh__name">Neuer Name: <span data-roh-name></span></p>
        </div>
        <div class="cdash-roh__ablage" data-roh-ablage>
          <span class="cdash-roh__icon">${icon('arrow-up-tray', { size: 20 })}</span>
          <span class="cdash-roh__text">
            <span class="cdash-upload__titel">Dateien hierher ziehen oder auswählen</span>
            <span class="cdash-upload__hinweis">${escapeHtml(HINWEIS)}</span>
          </span>
          <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-roh-waehlen>${icon('arrow-up-tray', { size: 14 })}<span>Dateien auswählen</span></button>
          <input type="file" multiple hidden data-roh-input accept="${escapeHtml(acceptVon('rohmaterial'))}">
        </div>
      </div>
      <p class="cdash-roh__listenkopf">Bereits hochgeladen <span data-roh-zahl>${daten.rohmaterial.length}</span></p>
      <div class="cdash-vtab cdash-rtab">
        <table class="cdash-vtab__tabelle">
          <thead><tr>
            <th class="cdash-vtab__kopf is-datei">Datei</th><th class="cdash-vtab__kopf is-stueck">Content-Stück</th>
            <th class="cdash-vtab__kopf is-groesse">Größe</th><th class="cdash-vtab__kopf is-datum">Hochgeladen</th>
            <th class="cdash-vtab__kopf is-status">Status</th><th class="cdash-vtab__kopf is-rueckmeldung">Rückmeldung</th>
            <th class="cdash-vtab__kopf is-aktion">Aktionen</th>
          </tr></thead>
          <tbody data-roh-liste>${daten.rohmaterial.length ? daten.rohmaterial.map(zeileHtml).join('') : leerHtml}</tbody>
        </table>
      </div>
    </section>`;
}

/** Zeile während des Uploads: Balken unter dem Namen, Status „Lädt · 64 %“, bei Fehler rot mit „Erneut versuchen“. */
function setzeStand(tr, stand) {
  const balken = tr.querySelector('[data-roh-balken]');
  const fehler = tr.querySelector('[data-roh-fehler]');
  const status = tr.querySelector('[data-roh-status]');
  const aktion = tr.querySelector('[data-roh-aktion]');
  if (stand.fehler) {
    balken.hidden = true;
    fehler.hidden = false;
    fehler.innerHTML = `${icon('exclamation-circle', { size: 14 })}<span>${escapeHtml(stand.fehler)}</span>`;
    status.innerHTML = '<span class="cdash-tag is-fehler">Fehlgeschlagen</span>';
    aktion.innerHTML = `<button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-roh-nochmal>${icon('arrow-path', { size: 14 })}<span>Erneut versuchen</span></button>`;
    return;
  }
  fehler.hidden = true;
  balken.hidden = false;
  balken.firstElementChild.style.width = `${stand.prozent}%`;
  status.innerHTML = `<span class="cdash-tag is-neutral">Lädt · ${stand.prozent} %</span>`;
  aktion.innerHTML = strich;
}

/**
 * @param {HTMLElement} bereich - [data-rohmaterial]
 * @param {object} daten - Antwort der Aktion `videos`
 * @param {{ hochladen: (ziel, file, extra, onProgress) => Promise<{ok, fehler?}>, onFertig: () => void }} opts
 */
export function bindeRohmaterial(bereich, daten, { hochladen, onFertig }) {
  const stueckWahl = bereich.querySelector('[data-roh-stueck]');
  const bezeichnung = bereich.querySelector('[data-roh-bezeichnung]');
  const vorschau = bereich.querySelector('[data-roh-name]');
  const ablage = bereich.querySelector('[data-roh-ablage]');
  const input = bereich.querySelector('[data-roh-input]');
  const liste = bereich.querySelector('[data-roh-liste]');
  const belegt = daten.rohmaterial.map((d) => ({ videoId: d.videoId, bezeichnung: d.bezeichnung, laufnummer: d.laufnummer }));
  const stueckZu = (id) => daten.stuecke.find((s) => s.id === id) || null;
  let offen = 0;

  const naechsterName = (videoId, bez) => rohName(daten.creatorName, stueckZu(videoId)?.nummer || null, bez, naechsteLaufnummer(belegt, videoId, bez));
  const zeigeVorschau = () => { vorschau.textContent = naechsterName(stueckWahl.value || null, bezeichnung.value); };
  stueckWahl.addEventListener('change', zeigeVorschau);
  bezeichnung.addEventListener('input', zeigeVorschau);
  zeigeVorschau();

  async function laden(tr, file, extra) {
    offen += 1;
    setzeStand(tr, { prozent: 0 });
    const problem = pruefeDatei('rohmaterial', file);
    const antwort = problem
      ? { ok: false, fehler: problem }
      : await hochladen(extra.assetId ? 'ersetzen' : 'rohmaterial', file, extra, ({ loaded, total }) => {
        setzeStand(tr, { prozent: Math.min(99, Math.round((loaded / total) * 100)) });
      });
    offen -= 1;
    if (!antwort.ok) {
      setzeStand(tr, { fehler: antwort.fehler || 'Fehlgeschlagen — bitte erneut versuchen' });
      tr.querySelector('[data-roh-nochmal]').addEventListener('click', () => laden(tr, file, extra), { once: true });
      return false;
    }
    if (!offen && !liste.querySelector('[data-roh-nochmal]')) onFertig();
    return true;
  }

  async function neueDateien(files) {
    if (!files.length) return;
    const videoId = stueckWahl.value || null;
    const bez = bezeichnung.value.trim();
    liste.querySelector('[data-roh-leer]')?.remove();
    const auftraege = files.map((file) => {
      const name = `${naechsterName(videoId, bez)}.${endung(file.name)}`;
      belegt.push({ videoId, bezeichnung: bez, laufnummer: naechsteLaufnummer(belegt, videoId, bez) });
      const s = stueckZu(videoId);
      liste.insertAdjacentHTML('afterbegin', zeileHtml({
        id: '', name, original: file.name, videoId, videoNummer: s?.nummer, videoTitel: s?.titel, groesse: file.size, am: new Date().toISOString(),
      }));
      return { tr: liste.firstElementChild, file };
    });
    zeigeVorschau();
    for (const a of auftraege) await laden(a.tr, a.file, { videoId, bezeichnung: bez || null });
  }

  bereich.querySelector('[data-roh-waehlen]').addEventListener('click', () => input.click());
  input.addEventListener('change', () => {
    const files = [...(input.files || [])];
    input.value = '';
    neueDateien(files);
  });
  ablage.addEventListener('dragover', (e) => { e.preventDefault(); ablage.classList.add('is-ziel'); });
  ablage.addEventListener('dragleave', () => ablage.classList.remove('is-ziel'));
  ablage.addEventListener('drop', (e) => {
    e.preventDefault();
    ablage.classList.remove('is-ziel');
    neueDateien([...(e.dataTransfer?.files || [])]);
  });

  liste.querySelectorAll('[data-roh-ersetzen]').forEach((knopf) => {
    const tr = knopf.closest('[data-roh-zeile]');
    const wahl = document.createElement('input');
    wahl.type = 'file';
    wahl.hidden = true;
    wahl.accept = acceptVon('ersetzen');
    tr.firstElementChild.appendChild(wahl);
    knopf.addEventListener('click', () => wahl.click());
    wahl.addEventListener('change', () => {
      const file = wahl.files?.[0];
      wahl.value = '';
      if (file) laden(tr, file, { assetId: tr.dataset.rohZeile });
    });
  });
}
