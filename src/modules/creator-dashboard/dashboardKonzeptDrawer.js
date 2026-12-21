// dashboardKonzeptDrawer.js
// Drawer Konzepte (Paper 04 · Konzept einreichen): neues Konzept einreichen oder ein
// eingereichtes nur lesen („Ansehen“). Den Rahmen liefert dashboardDrawer.js.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { datumKurz } from './dashboardUebersicht.js';
import { drawerHtml, oeffneDrawer } from './dashboardDrawer.js';
import { ZUSTAND, ansichtAbschnitte, konzeptAbschnitte, pflichtErfuellt, urlFehler } from './dashboardKonzepteModell.js';

function feldHtml(f, stuecke) {
  const id = `cdash-konzept-${f.name}`;
  const attr = `id="${id}" name="${f.name}" class="cdash-kfeld__eingabe"`
    + (f.platzhalter ? ` placeholder="${escapeHtml(f.platzhalter)}"` : '');
  let eingabe;
  if (f.typ === 'textarea') {
    eingabe = `<textarea ${attr} rows="1" style="min-height:${f.hoehe}px"></textarea>`;
  } else if (f.typ === 'select') {
    eingabe = `
      <span class="cdash-kfeld__wahl">
        <select ${attr}>
          <option value="">${escapeHtml(f.platzhalter)}</option>
          ${stuecke.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.label)}</option>`).join('')}
        </select>
        ${icon('chevron-down', { size: 14 })}
      </span>`;
  } else {
    eingabe = `<input type="${f.typ}" ${attr}${f.max ? ` maxlength="${f.max}"` : ''}>`;
  }
  return `
    <div class="cdash-kfeld${f.typ === 'textarea' ? ' is-text' : ''}">
      <label for="${id}" class="cdash-kfeld__label">${escapeHtml(f.label)}</label>
      ${eingabe}
    </div>`;
}

function formularHtml(marke, stuecke) {
  return `
    <form class="cdash-kform" data-form novalidate>
      ${konzeptAbschnitte(marke).map((a) => `
        <section class="cdash-kabschnitt">
          <h3 class="cdash-kabschnitt__titel">${escapeHtml(a.titel)}</h3>
          ${a.felder.map((f) => (f.paar
            ? `<div class="cdash-kfeld__paar">${f.paar.map((p) => feldHtml(p, stuecke)).join('')}</div>`
            : f.name === 'kooperation_video_id' && !stuecke.length ? '' : feldHtml(f, stuecke))).join('')}
        </section>`).join('')}
    </form>`;
}

/**
 * @param {{ marke: string|null, contentStuecke: {id,label}[], senden: (formData) => Promise<{ fehler?: string }> }} opts
 */
export function oeffneEinreichen({ marke, contentStuecke, senden }) {
  const { el, schliessen } = oeffneDrawer(drawerHtml({
    titel: 'Konzept einreichen',
    sub: 'Deine Idee geht ans Team, nicht direkt an den Kunden.',
    inhalt: formularHtml(marke, contentStuecke || []),
    fuss: `
      <p class="cdash-drawer__fehler" data-fehler hidden></p>
      <button type="button" class="mdc-btn mdc-btn--cancel" data-schliessen>Abbrechen</button>
      <button type="button" class="mdc-btn" data-senden disabled>${icon('arrow-up', { size: 14 })}<span>Konzept einreichen</span></button>`,
  }));
  const form = el.querySelector('[data-form]');
  const knopf = el.querySelector('[data-senden]');
  const fehler = el.querySelector('[data-fehler]');
  const daten = () => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()]).filter(([, v]) => v));
  const zeigeFehler = (text) => { fehler.textContent = text || ''; fehler.hidden = !text; };
  let sendet = false;
  const pruefe = () => { knopf.disabled = sendet || !pflichtErfuellt(daten()); };
  form.addEventListener('input', pruefe);
  form.addEventListener('change', pruefe);
  form.querySelector('input')?.focus();

  knopf.addEventListener('click', async () => {
    const werte = daten();
    const falsch = urlFehler(werte);
    if (falsch) return zeigeFehler(falsch);
    zeigeFehler('');
    sendet = true;
    pruefe();
    knopf.querySelector('span').textContent = 'Wird eingereicht …';
    const antwort = await senden(werte);
    sendet = false;
    knopf.querySelector('span').textContent = 'Konzept einreichen';
    pruefe();
    if (antwort?.fehler) return zeigeFehler(antwort.fehler);
    schliessen();
    return undefined;
  });
  return schliessen;
}

function wertHtml(f) {
  if (f.link) {
    return `<a class="cdash-kansicht__link" href="${escapeHtml(f.wert)}" target="_blank" rel="noopener noreferrer">${escapeHtml(f.wert)}</a>`;
  }
  return `<p class="cdash-kansicht__text">${escapeHtml(f.wert)}</p>`;
}

/** Eingereichtes Konzept nur lesen. */
export function oeffneAnsicht(konzept, marke) {
  const zustand = ZUSTAND[konzept.zustand] || ZUSTAND.eingereicht;
  const rueckmeldung = konzept.rueckmeldung
    ? `<div class="cdash-kansicht__rueckmeldung"><span class="cdash-kansicht__label">Rückmeldung vom Team</span>${wertHtml({ wert: konzept.rueckmeldung })}</div>`
    : '';
  const { el, schliessen } = oeffneDrawer(drawerHtml({
    titel: konzept.titel || 'Konzept',
    sub: `<span class="cdash-tag ${zustand.klasse}">${zustand.label}</span><span>Eingereicht am ${escapeHtml(datumKurz(konzept.am))}</span>`,
    inhalt: `${rueckmeldung}${ansichtAbschnitte(konzept.sheet || {}, marke).map((a) => `
      <section class="cdash-kabschnitt">
        <h3 class="cdash-kabschnitt__titel">${escapeHtml(a.titel)}</h3>
        ${a.felder.map((f) => `<div class="cdash-kansicht__feld"><span class="cdash-kansicht__label">${escapeHtml(f.label)}</span>${wertHtml(f)}</div>`).join('')}
      </section>`).join('')}`,
    fuss: '<button type="button" class="mdc-btn mdc-btn--cancel" data-schliessen>Schließen</button>',
  }));
  el.querySelector('.cdash-drawer__sub')?.classList.add('is-zeile');
  el.querySelector('.cdash-drawer__panel').focus();
  return schliessen;
}
