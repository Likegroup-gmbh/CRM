// dashboardMeineDatenHtml.js
// Markup der Seite „Meine Daten“ wie in Paper (Creator-Dashboard · Meine Daten): Kopf, Abschnitte
// mit Titel links und Feldern rechts, Token-Felder für Branchen und Besitz, Speicherleiste.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { handleNormalisieren } from '../../../supabase/functions/_shared/stammdaten/pruefen.ts';
import { datumFuerEingabe, SEITE_TEXT } from './dashboardMeineDatenModell.js';

const SCHMAL = '120px';

const adresse = (p) => [
  [{ s: `${p}_strasse`, label: 'Straße', auto: 'address-line1' }, { s: `${p}_hausnummer`, label: 'Hausnr.', breite: SCHMAL }],
  [
    { s: `${p}_plz`, label: 'PLZ', breite: SCHMAL, auto: 'postal-code' },
    { s: `${p}_stadt`, label: 'Stadt', auto: 'address-level2' },
    { s: `${p}_land`, label: 'Land', auto: 'country-name' },
  ],
];

const KONTAKT = [[
  { s: 'mail', label: 'E-Mail', typ: 'email', auto: 'email' },
  { s: 'telefonnummer', label: 'Telefon', typ: 'tel', auto: 'tel' },
]];

const KANAELE = [[
  { s: 'instagram', label: 'Instagram', platzhalter: '@handle', handle: true },
  { s: 'tiktok', label: 'TikTok', platzhalter: '@handle', handle: true },
]];

function hinweis() {
  return '<p class="cdash-dfeld__hinweis" data-hinweis hidden></p>';
}

function eingabeWert(f, werte) {
  const wert = werte[f.s];
  if (f.s === 'geburtsdatum') return datumFuerEingabe(wert);
  if (f.handle) {
    const handle = handleNormalisieren(wert);
    return handle ? `@${handle}` : '';
  }
  return wert ?? '';
}

function feldHtml(f, werte) {
  const id = `md-${f.s}`;
  return `
    <div class="cdash-dfeld" data-feld="${f.s}"${f.breite ? ` style="flex: 0 0 ${f.breite}"` : ''}>
      <label class="cdash-kfeld__label" for="${id}">${escapeHtml(f.label)}</label>
      <input id="${id}" class="cdash-kfeld__eingabe" type="${f.typ || 'text'}" data-spalte="${f.s}"
        value="${escapeHtml(eingabeWert(f, werte))}"${f.platzhalter ? ` placeholder="${escapeHtml(f.platzhalter)}"` : ''}
        ${f.auto ? `autocomplete="${f.auto}"` : 'autocomplete="off"'} maxlength="${f.max || 120}">
      ${hinweis()}
    </div>`;
}

function zeilenHtml(zeilen, werte) {
  return zeilen.map((z) => `<div class="cdash-dzeile">${z.map((f) => feldHtml(f, werte)).join('')}</div>`).join('');
}

function segmentHtml(spalte, label, wert) {
  const knopf = (w, text) => `
    <button type="button" role="radio" class="cdash-segment__knopf${wert === w ? ' is-aktiv' : ''}"
      aria-checked="${wert === w}" data-wert="${w}">${text}</button>`;
  return `
    <div class="cdash-dfeld" data-feld="${spalte}">
      <span class="cdash-kfeld__label" id="md-${spalte}-label">${escapeHtml(label)}</span>
      <div class="cdash-segment" role="radiogroup" aria-labelledby="md-${spalte}-label" data-segment="${spalte}">
        ${knopf(true, 'Ja')}${knopf(false, 'Nein')}
      </div>
      ${hinweis()}
    </div>`;
}

export function tokensHtml(liste, optionen, gewaehlt, neu = []) {
  const name = new Map(optionen.map((o) => [o.id, o]));
  const token = (text, eigener, attr) => `
    <span class="cdash-token">${escapeHtml(text)}${eigener ? '<span class="cdash-token__eigener">eigener</span>' : ''}
      <button type="button" class="cdash-token__weg" ${attr} aria-label="${escapeHtml(text)} entfernen">${icon('x-mark', { size: 12 })}</button>
    </span>`;
  return [
    ...gewaehlt.filter((id) => name.has(id)).map((id) => token(name.get(id).name, liste === 'besitz' && name.get(id).eigener, `data-weg="${escapeHtml(id)}"`)),
    ...neu.map((n) => token(n, true, `data-weg-neu="${escapeHtml(n)}"`)),
  ].join('');
}

function tokenFeldHtml(liste, { label, platzhalter, info }) {
  return `
    <div class="cdash-dfeld" data-feld="${liste}">
      <span class="cdash-kfeld__label" id="md-${liste}-label">${escapeHtml(label)}</span>
      <div class="cdash-tokenfeld" data-tokenfeld="${liste}" aria-labelledby="md-${liste}-label">
        <span class="cdash-tokenfeld__tokens" data-tokens></span>
        <span class="cdash-tokenfeld__host" data-host>
          <button type="button" class="cdash-tokenfeld__platzhalter" data-oeffnen>${escapeHtml(platzhalter)}</button>
        </span>
      </div>
      <p class="cdash-dfeld__info">${escapeHtml(info)}</p>
      ${hinweis()}
    </div>`;
}

function abschnitt(titel, sub, inhalt) {
  return `
    <section class="cdash-dabschnitt">
      <div class="cdash-dabschnitt__kopf">
        <h2 class="cdash-dabschnitt__titel">${escapeHtml(titel)}</h2>
        <p class="cdash-dabschnitt__sub">${escapeHtml(sub)}</p>
      </div>
      <div class="cdash-dabschnitt__felder">${inhalt}</div>
    </section>`;
}

function rechnungHtml(werte) {
  const abweichend = werte.rechnungsadresse_abweichend === true;
  return `
    <label class="cdash-dcheck" data-feld="rechnungsadresse_abweichend">
      <input type="checkbox" data-gleich${abweichend ? '' : ' checked'}>
      <span>Gleich wie Lieferadresse</span>
    </label>
    <div class="cdash-dgruppe" data-rechnung${abweichend ? '' : ' hidden'}>${zeilenHtml(adresse('rechnungsadresse'), werte)}</div>`;
}

function ueberDichHtml(werte, optionen) {
  const beschreibung = (spalte, label, ja) => `
    <div class="cdash-dgruppe" data-beschreibung="${spalte}"${ja ? '' : ' hidden'}>
      ${feldHtml({ s: spalte, label, max: 200 }, werte)}
    </div>`;
  return `
    ${zeilenHtml([[{ s: 'geburtsdatum', label: 'Geburtsdatum (freiwillig)', platzhalter: 'TT.MM.JJJJ', auto: 'bday', max: 10 }]], werte)}
    ${tokenFeldHtml('branchen', {
      label: 'Branchen',
      platzhalter: 'Branche wählen',
      info: `Auswahl aus ${optionen.branchen.length} festen Branchen`,
    })}
    <div class="cdash-dzeile">
      ${segmentHtml('hat_kinder', 'Kinder', werte.hat_kinder)}
      ${segmentHtml('hat_haustier', 'Haustier', werte.hat_haustier)}
    </div>
    ${beschreibung('kinder_beschreibung', 'Wie alt sind deine Kinder?', werte.hat_kinder === true)}
    ${beschreibung('haustier_beschreibung', 'Welches Haustier?', werte.hat_haustier === true)}
    ${tokenFeldHtml('besitz', {
      label: 'Besitz',
      platzhalter: 'Hinzufügen …',
      info: 'Wähl aus Vorschlägen oder tipp ein, was du hast. Enter fügt hinzu.',
    })}`;
}

export function meineDatenHtml({ creatorName, werte, optionen }) {
  return `
    <article class="cdash-seite cdash-daten">
      <div class="cdash-seite__kopf">
        <button type="button" class="cdash-zurueck" data-zurueck>${icon('chevron-left', { size: 14 })}Alle Kooperationen</button>
        <p class="cdash-seite__kicker">${escapeHtml(creatorName)}</p>
        <h1 class="cdash-seite__titel">Meine Daten</h1>
        <p class="cdash-daten__text">${escapeHtml(SEITE_TEXT)}</p>
      </div>
      <form class="cdash-daten__stapel" data-form novalidate>
        <div class="cdash-daten__formular">
          ${abschnitt('Kontakt', 'So erreichen wir dich.', zeilenHtml(KONTAKT, werte))}
          ${abschnitt('Lieferadresse', 'Hierhin schicken wir Produkte.', zeilenHtml(adresse('lieferadresse'), werte))}
          ${abschnitt('Rechnungsadresse', 'Steht auf deinen Rechnungen.', rechnungHtml(werte))}
          ${abschnitt('Über dich', 'Hilft uns, passende Kooperationen zu finden.', ueberDichHtml(werte, optionen))}
          ${abschnitt('Kanäle', 'Deine Profile für Kooperationen.', zeilenHtml(KANAELE, werte))}
        </div>
        <div class="cdash-speicherleiste" data-leiste hidden>
          <p class="cdash-speicherleiste__status" data-status role="status"></p>
          <span class="cdash-speicherleiste__knoepfe">
            <button type="button" class="mdc-btn mdc-btn--cancel" data-verwerfen>Verwerfen</button>
            <button type="submit" class="mdc-btn" data-speichern>Speichern</button>
          </span>
        </div>
      </form>
    </article>`;
}

export function statusHtml(art, text) {
  if (art === 'gespeichert') return `${icon('check-circle', { size: 16 })}<span>${escapeHtml(text)}</span>`;
  return `<span class="cdash-speicherleiste__punkt"></span><span>${escapeHtml(text)}</span>`;
}
