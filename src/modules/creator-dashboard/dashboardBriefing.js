// dashboardBriefing.js
// Kooperation · Briefing im Creator-Dashboard (Paper: Kooperation · Briefing, alle Sektionen offen).
// Eckdaten als Band, "Das Wichtigste in Kürze", dann die drei Sektionen mit Label/Wert-Zeilen.
// Links ein Inhaltsverzeichnis, das beim Scrollen den aktuellen Abschnitt markiert.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { dashboardBriefing } from './dashboardBriefingModell.js';
import { zustandHtml } from './dashboardRahmen.js';

function eckdatenHtml(eckdaten) {
  return `
    <div class="cdash-eckdaten">
      ${eckdaten.map(e => `
        <div class="cdash-eckdaten__zelle">
          <span class="cdash-eckdaten__label">${icon(e.iconKey, { size: 14 })}${escapeHtml(e.label)}</span>
          <span class="cdash-eckdaten__wert">${e.wert ? `<span class="cdash-eckdaten__text" title="${escapeHtml(e.wert)}">${escapeHtml(e.wert)}</span>` : '<span class="cdash-leer">–</span>'}</span>
        </div>`).join('')}
    </div>`;
}

function sektionsKopf(titel, untertitel, klappbar = true) {
  const text = `
    <span>
      <span class="cdash-sektion__titel">${escapeHtml(titel)}</span>
      ${untertitel ? `<span class="cdash-sektion__untertitel">${escapeHtml(untertitel)}</span>` : ''}
    </span>`;
  if (!klappbar) return `<div class="cdash-sektion__kopf">${text}</div>`;
  return `
    <button type="button" class="cdash-sektion__kopf" data-sektion-toggle aria-expanded="true">
      ${text}
      ${icon('chevron-down', { size: 16, className: 'cdash-sektion__pfeil' })}
    </button>`;
}

function wichtigHtml(w) {
  return `
    <section class="cdash-sektion" id="cdash-${w.id}" data-sektion>
      ${sektionsKopf(w.titel, w.untertitel, false)}
      <div class="cdash-sektion__inhalt cdash-wichtig">
        <p class="cdash-wichtig__einleitung">Das muss rein:</p>
        <ol class="cdash-wichtig__liste">${w.punkte.map(p => `<li>${escapeHtml(p)}</li>`).join('')}</ol>
      </div>
    </section>`;
}

function produktZeilen(e) {
  const kopf = `
    <div class="cdash-zeile">
      <span class="cdash-zeile__label">Produkt</span>
      <div class="cdash-zeile__wert cdash-produkt">
        <div class="cdash-produkt__kopf">
          <span>
            <span class="cdash-produkt__name">${escapeHtml(e.name)}</span>
            ${e.url ? `<span class="cdash-produkt__url">${escapeHtml(e.url.replace(/^https?:\/\//, ''))}</span>` : ''}
          </span>
          ${e.url ? `<a class="mdc-btn mdc-btn--cancel mdc-btn--sm" href="${escapeHtml(e.url)}" target="_blank" rel="noopener noreferrer">
            ${icon('arrow-up-right', { size: 14 })}<span>Zur Produktseite</span></a>` : ''}
        </div>
      </div>
    </div>`;
  const rest = e.zeilen.map(z => `
    <div class="cdash-zeile">
      <span class="cdash-zeile__label">${escapeHtml(z.label)}</span>
      <div class="cdash-zeile__wert">${z.html}</div>
    </div>`).join('');
  return kopf + rest;
}

function eintragHtml(e) {
  if (e.art === 'produkt') return produktZeilen(e);
  return `
    <div class="cdash-zeile">
      <span class="cdash-zeile__label">${escapeHtml(e.label || '')}</span>
      <div class="cdash-zeile__wert">${e.html}</div>
    </div>`;
}

function sektionHtml(s) {
  return `
    <section class="cdash-sektion" id="cdash-${escapeHtml(s.id)}" data-sektion>
      ${sektionsKopf(s.titel, s.untertitel)}
      <div class="cdash-sektion__inhalt">${s.eintraege.map(eintragHtml).join('')}</div>
    </section>`;
}

function inhaltsverzeichnis(abschnitte) {
  return `
    <nav class="cdash-toc" aria-label="Auf dieser Seite">
      <p class="cdash-toc__titel">Auf dieser Seite</p>
      ${abschnitte.map((a, i) => `
        <a href="#cdash-${escapeHtml(a.id)}" class="cdash-toc__link${i === 0 ? ' is-aktiv' : ''}" data-toc="${escapeHtml(a.id)}">${escapeHtml(a.titel)}</a>`).join('')}
    </nav>`;
}

function bindeSektionen(ziel) {
  ziel.querySelectorAll('[data-sektion-toggle]').forEach((knopf) => {
    knopf.addEventListener('click', () => {
      const offen = knopf.getAttribute('aria-expanded') !== 'true';
      knopf.setAttribute('aria-expanded', String(offen));
      knopf.closest('[data-sektion]').classList.toggle('is-zu', !offen);
    });
  });
}

function bindeToc(ziel, links) {
  const toc = Array.from(links.querySelectorAll('[data-toc]'));
  if (!toc.length) return () => {};
  const markiere = (id) => toc.forEach(a => a.classList.toggle('is-aktiv', a.dataset.toc === id));

  toc.forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      const sektion = ziel.querySelector(`#cdash-${CSS.escape(a.dataset.toc)}`);
      if (!sektion) return;
      sektion.classList.remove('is-zu');
      sektion.querySelector('[data-sektion-toggle]')?.setAttribute('aria-expanded', 'true');
      sektion.scrollIntoView({ behavior: 'smooth', block: 'start' });
      markiere(a.dataset.toc);
    });
  });

  if (typeof IntersectionObserver === 'undefined') return () => {};
  const beobachter = new IntersectionObserver((eintraege) => {
    const sichtbar = eintraege.filter(e => e.isIntersecting)
      .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
    if (sichtbar) markiere(sichtbar.target.id.replace(/^cdash-/, ''));
  }, { rootMargin: '0px 0px -60% 0px' });
  ziel.querySelectorAll('[data-sektion]').forEach(s => beobachter.observe(s));
  return () => beobachter.disconnect();
}

async function ladePdf(knopf, detail) {
  knopf.disabled = true;
  try {
    const { createBriefingPdf } = await import('../briefing/BriefingPdf.js');
    const { blob, dateiname } = await createBriefingPdf(detail);
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: dateiname });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    console.error('Briefing-PDF fehlgeschlagen:', err);
    alert('Das PDF konnte nicht erstellt werden. Bitte versuche es erneut.');
  } finally {
    knopf.disabled = false;
  }
}

/**
 * @param {{ inhalt: HTMLElement, links: HTMLElement }} rahmen
 * @param {object} koop - Antwort der Aktion `kooperation`
 * @param {{ onZurueck: Function }} opts
 * @returns {() => void} Aufräumen (Scroll-Beobachter)
 */
export function renderBriefing(rahmen, koop, { onZurueck }) {
  const { inhalt: ziel, links } = rahmen;
  const modell = dashboardBriefing(koop);
  const kicker = [koop.unternehmen, koop.creatorName].filter(Boolean).join(' · ');
  const abschnitte = [modell.wichtig, ...modell.sektionen].filter(Boolean);

  const koerper = koop.briefing
    ? `${modell.wichtig ? wichtigHtml(modell.wichtig) : ''}${modell.sektionen.map(sektionHtml).join('')}`
    : zustandHtml({
      iconKey: 'clipboard-check',
      titel: 'Das Briefing ist noch nicht fertig',
      text: 'Sobald das LikeGroup-Team das Briefing freigibt, findest du es hier.'
    });

  ziel.innerHTML = `
    <article class="cdash-seite cdash-briefing">
      <div class="cdash-seite__kopf">
        <button type="button" class="cdash-zurueck" data-zurueck>${icon('chevron-left', { size: 14 })}Alle Kooperationen</button>
        ${kicker ? `<p class="cdash-seite__kicker">${escapeHtml(kicker)}</p>` : ''}
        <div class="cdash-seite__titelzeile">
          <h1 class="cdash-seite__titel">${escapeHtml(koop.titel)}</h1>
          ${koop.briefing ? `<button type="button" class="mdc-btn mdc-btn--create mdc-btn--sm" data-pdf>
            ${icon('arrow-down-tray', { size: 14 })}<span>Briefing als PDF</span></button>` : ''}
        </div>
      </div>
      ${eckdatenHtml(modell.eckdaten)}
      ${koerper}
    </article>`;
  links.innerHTML = koop.briefing && abschnitte.length ? inhaltsverzeichnis(abschnitte) : '';

  ziel.querySelector('[data-zurueck]').addEventListener('click', onZurueck);
  const pdf = ziel.querySelector('[data-pdf]');
  pdf?.addEventListener('click', () => ladePdf(pdf, modell.detail));
  bindeSektionen(ziel);
  return bindeToc(ziel, links);
}
