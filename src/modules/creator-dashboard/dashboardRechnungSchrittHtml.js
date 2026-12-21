// dashboardRechnungSchrittHtml.js
// Schritt 2 „PDF hochladen“ der Rechnungen (Paper 07 · Rechnungen): Ablage, Liky liest, Gelesen,
// Korrigieren und Gesperrt. Nur HTML, den Ablauf steuert dashboardRechnungSchritt.js.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { datumKurz } from './dashboardUebersicht.js';
import { SPERRE, angabenZeilen, dateiGroesse, faelligkeit, leseHinweis, vollstaendig } from './dashboardRechnungenModell.js';

const LADE_ZEILEN = [['Rechnungsnummer', 120], ['Rechnungsdatum', 96], ['Nettobetrag', 80], ['Umsatzsteuer', 200], ['PO-Nummer', 220]];
const UST_WAHL = [[19, '19 %'], [7, '7 %'], [0, 'Keine, Hinweis nach § 19 UStG']];

export function schrittKopfHtml(nummer, titel, text, { aus = false } = {}) {
  return `
    <div class="cdash-rschritt__kopf">
      <span class="cdash-rschritt__nummer${aus ? ' is-aus' : ''}">${nummer}</span>
      <span class="cdash-rschritt__titelblock">
        <span class="cdash-rschritt__titel">${escapeHtml(titel)}</span>
        <span class="cdash-rschritt__text">${escapeHtml(text)}</span>
      </span>
    </div>`;
}

function gesperrtHtml(sperre) {
  const s = SPERRE[sperre];
  return `
    ${schrittKopfHtml(2, 'PDF hochladen', 'Noch nicht möglich.', { aus: true })}
    <div class="cdash-rsperre">
      <span class="cdash-rsperre__icon">${icon('lock-closed', { size: 20 })}</span>
      <span class="cdash-rsperre__titel">${escapeHtml(s.titel)}</span>
      <span class="cdash-rsperre__text">${escapeHtml(s.text)}</span>
      <button type="button" class="mdc-btn mdc-btn--cancel" data-sperre-tab="${escapeHtml(s.tab)}">
        ${icon('chevron-right', { size: 16 })}<span>${escapeHtml(s.knopf)}</span>
      </button>
    </div>`;
}

function fussHtml(text, { aktiv = false } = {}) {
  return `
    <div class="cdash-rschritt__fuss">
      <span class="cdash-rschritt__fusstext">${escapeHtml(text)}</span>
      <button type="button" class="mdc-btn mdc-btn--create" data-einreichen${aktiv ? '' : ' disabled'}>
        ${icon('send', { size: 16 })}<span>Rechnung einreichen</span>
      </button>
    </div>`;
}

function ablageHtml() {
  return `
    <div class="cdash-rablage" data-ablage>
      <span class="cdash-rablage__icon">${icon('arrow-up-tray', { size: 20 })}</span>
      <span class="cdash-rablage__titel">Rechnung als PDF ablegen</span>
      <span class="cdash-rablage__text">Liky liest Rechnungsnummer, Datum, Beträge und Steuer aus. Du prüfst nur noch.</span>
      <button type="button" class="mdc-btn mdc-btn--cancel" data-pdf-waehlen>
        ${icon('arrow-up-tray', { size: 16 })}<span>PDF auswählen</span>
      </button>
    </div>`;
}

function dateiHtml(file, { andere }) {
  return `
    <div class="cdash-rdatei">
      <span class="cdash-rdatei__icon">${icon('icon-document', { size: 20 })}</span>
      <span class="cdash-rdatei__text">
        <span class="cdash-rdatei__name">${escapeHtml(file.name)}</span>
        <span class="cdash-rdatei__groesse">${escapeHtml(dateiGroesse(file.size))}</span>
      </span>
      ${andere ? '<button type="button" class="cdash-textknopf" data-pdf-waehlen>Andere PDF</button>' : ''}
    </div>`;
}

function ladeHtml() {
  return `
    <div class="cdash-rstatus"><span class="cdash-rstatus__punkt"></span>Liky liest deine Rechnung …</div>
    <div class="cdash-rangaben">
      ${LADE_ZEILEN.map(([label, breite]) => `
        <div class="cdash-rangabe">
          <span class="cdash-rangabe__platzhalter is-rund"></span>
          <span class="cdash-rangabe__inhalt">
            <span class="cdash-rangabe__label">${escapeHtml(label)}</span>
            <span class="cdash-rangabe__platzhalter" style="width:${breite}px"></span>
          </span>
        </div>`).join('')}
    </div>`;
}

function eingabeHtml(key, werte) {
  if (key === 'ust_prozent') {
    const aktuell = werte.ust_prozent === null || werte.ust_prozent === undefined ? '' : Number(werte.ust_prozent);
    return `<select class="cdash-reingabe" data-eingabe>${UST_WAHL.map(([wert, text]) => `
      <option value="${wert}"${aktuell === wert ? ' selected' : ''}>${escapeHtml(text)}</option>`).join('')}</select>`;
  }
  if (key === 'zusatz') {
    const zusatz = Number(werte.zusatzkosten) > 0 ? String(werte.zusatzkosten).replace('.', ',') : '';
    return `
      <input class="cdash-reingabe" data-eingabe inputmode="decimal" placeholder="Zusatzkosten in €" value="${escapeHtml(zusatz)}">
      <label class="cdash-rhaken"><input type="checkbox" data-skonto${werte.skonto ? ' checked' : ''}>3 % Skonto</label>`;
  }
  if (key === 'rechnungsdatum') {
    return `<input class="cdash-reingabe" data-eingabe type="date" value="${escapeHtml(werte.rechnungsdatum || '')}">`;
  }
  const wert = key === 'nettobetrag'
    ? (Number(werte.nettobetrag) > 0 ? String(werte.nettobetrag).replace('.', ',') : '')
    : (werte[key] || '');
  return `<input class="cdash-reingabe" data-eingabe${key === 'nettobetrag' ? ' inputmode="decimal"' : ''} value="${escapeHtml(wert)}">`;
}

function gelesenText(key, gelesen) {
  if (!gelesen) return null;
  if (key === 'rechnungsdatum') return gelesen.rechnungsdatum ? datumKurz(gelesen.rechnungsdatum) : null;
  if (key === 'zusatz' || key === 'ust_prozent') return null;
  const wert = gelesen[key];
  return wert === null || wert === undefined || wert === '' ? null : String(wert);
}

function bearbeitenHtml(zeile, st) {
  const gelesen = gelesenText(zeile.key, st.gelesen);
  return `
    <div class="cdash-rangabe is-bearbeiten" data-zeile="${escapeHtml(zeile.key)}">
      <span class="cdash-rangabe__icon">${icon('pencil-square', { size: 14 })}</span>
      <span class="cdash-rangabe__inhalt is-weit">
        <span class="cdash-rangabe__label">${escapeHtml(zeile.label)}</span>
        ${gelesen ? `<span class="cdash-rangabe__hinweis">Liky hat „${escapeHtml(gelesen)}“ gelesen</span>` : ''}
        <span class="cdash-rangabe__eingabe">
          ${eingabeHtml(zeile.key, st.werte)}
          <button type="button" class="mdc-btn mdc-btn--cancel mdc-btn--sm" data-abbrechen>Abbrechen</button>
          <button type="button" class="mdc-btn mdc-btn--create mdc-btn--sm" data-uebernehmen>Übernehmen</button>
        </span>
        <span class="cdash-rangabe__hinweis">Korrigier nur, was Liky falsch gelesen hat. Steht es falsch auf der Rechnung, lade eine neue PDF hoch.</span>
      </span>
    </div>`;
}

function zeileHtml(zeile, st) {
  if (st.bearbeiten === zeile.key) return bearbeitenHtml(zeile, st);
  const aktion = zeile.aktion === 'korrigieren' ? '<button type="button" class="cdash-textknopf" data-korrigieren>Korrigieren</button>'
    : zeile.aktion === 'neue_pdf' ? '<button type="button" class="cdash-textknopf" data-pdf-waehlen>Neue PDF</button>' : '';
  const warnung = zeile.ton === 'warnung';
  return `
    <div class="cdash-rangabe" data-zeile="${escapeHtml(zeile.key)}">
      <span class="cdash-rangabe__icon${warnung ? ' is-warnung' : ' is-ok'}">${icon(warnung ? 'exclamation-circle' : 'check-circle', { size: 14 })}</span>
      <span class="cdash-rangabe__inhalt">
        <span class="cdash-rangabe__label">${escapeHtml(zeile.label)}</span>
        <span class="cdash-rangabe__wert">${escapeHtml(zeile.wert)}</span>
        ${zeile.hinweis ? `<span class="cdash-rangabe__hinweis${zeile.hinweisTon === 'warnung' ? ' is-warnung' : ''}">${escapeHtml(zeile.hinweis)}</span>` : ''}
      </span>
      ${aktion}
    </div>`;
}

function gelesenHtml(st, tage) {
  const zeilen = angabenZeilen(st.werte, st.gelesen, st.erwartet);
  const hinweis = leseHinweis(zeilen, st.likyFehler);
  const faellig = faelligkeit(st.werte, tage);
  const bereit = vollstaendig(st.werte) && !st.bearbeiten && st.phase !== 'sendet';
  return `
    ${hinweis ? `<div class="cdash-rwarnung">${icon('information-circle', { size: 16 })}<span>${escapeHtml(hinweis)}</span></div>` : ''}
    <div class="cdash-rangaben">${zeilen.map((z) => zeileHtml(z, st)).join('')}</div>
    ${faellig ? `
      <div class="cdash-rfaellig">
        ${icon('calendar', { size: 16 })}
        <span class="cdash-rfaellig__text">
          <span class="cdash-rfaellig__titel">${escapeHtml(faellig.titel)}</span>
          <span class="cdash-rfaellig__unterzeile">${escapeHtml(faellig.text)}</span>
        </span>
      </div>` : ''}
    ${fussHtml('Du kannst trotzdem einreichen, das Team prüft jede Rechnung.', { aktiv: bereit })}`;
}

/**
 * @param {object} st - Zustand aus dashboardRechnungSchritt.js
 * @param {{ sperre: string|null, tage: number|null }} daten
 */
export function schritt2Html(st, { sperre, tage }) {
  if (sperre && SPERRE[sperre]) return gesperrtHtml(sperre);
  const text = st.ersetzen ? `Neue PDF für ${st.ersetzen.nummer || 'deine Rechnung'}.` : 'Wir lesen die Angaben aus deiner Rechnung.';
  const kopf = schrittKopfHtml(2, 'PDF hochladen', text);
  const input = '<input type="file" accept="application/pdf,.pdf" data-pdf-input hidden>';
  const fehler = `<p class="cdash-hinweis-fehler" data-schritt-fehler${st.fehler ? '' : ' hidden'}>${escapeHtml(st.fehler || '')}</p>`;
  if (st.phase === 'leer') return `${kopf}${input}${ablageHtml()}${fehler}${fussHtml('Nur PDF, bis 10 MB')}`;
  if (st.phase === 'liest') {
    return `${kopf}${input}${dateiHtml(st.file, { andere: false })}${ladeHtml()}${fussHtml('Dauert meist nur ein paar Sekunden.')}`;
  }
  return `${kopf}${input}${dateiHtml(st.file, { andere: st.phase !== 'sendet' })}${gelesenHtml(st, tage)}${fehler}`;
}
