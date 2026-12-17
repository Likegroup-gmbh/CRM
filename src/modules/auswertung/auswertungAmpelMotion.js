// auswertungAmpelMotion.js
// Bewegung nach „Ampel anpassen“ (ADR 0104): Tabelle und Kennzahl werden nicht neu gezeichnet,
// sondern an Ort und Stelle umgestellt, alles gleichzeitig. Der Punkt jeder Skala gleitet an seine
// neue Lage, wechselt die Stufe, rollt das Wort aus und das neue ein, die Segmente blenden per CSS
// über, die Grenzen unter der Kennzahl zählen auf ihren neuen Wert, der Status-Tag im Gruppenkopf
// und „Standard-Ampel“ rollen mit. Grundlage sind die data-cpm-*-Attribute aus auswertungCpmZelle.js.

import { gsap, prefersReducedMotion } from '../../core/animation/gsap.js';
import { countTo } from '../../core/animation/countTo.js';
import { cpmStufe } from './auswertungCpm.js';
import { aktiveGrenzen, cpmAriaLabel, cpmStatus, kennzahlLage, punktLinks } from './auswertungCpmZelle.js';
import { ampelLabelText } from './auswertungAmpelPopover.js';

const DAUER = 0.6;
const EASE = 'power3.inOut';
const RAUS = 0.16;
const REIN = 0.3;
const TOENE = ['info', 'erfolg', 'warnung', 'fehler'];
const STUFEN_KEYS = ['top', 'guenstig', 'ueblich', 'teuer', 'sehr-teuer'];

/** Laufende Timeline je Report-Root. */
const laeufe = new WeakMap();

/** Laufende Bewegung beenden; ihr Endstand bleibt stehen. */
export function stoppeAmpel(root) {
  const lauf = laeufe.get(root);
  if (!lauf) return;
  lauf.progress(1).kill();
  laeufe.delete(root);
}

/** Innerer Span, der rollt; reiner Text wird beim ersten Mal darin eingepackt. */
function innen(huelle) {
  if (huelle.firstElementChild) return huelle.firstElementChild;
  const span = document.createElement('span');
  span.textContent = huelle.textContent;
  huelle.replaceChildren(span);
  return span;
}

/**
 * Text in `huelle` tauschen: alter rollt nach oben raus, neuer von unten rein. `umstellen` (Klassen)
 * läuft, während nichts zu sehen ist. Ohne Textwechsel nur `umstellen`.
 */
function rolle(tl, huelle, text, umstellen = () => {}) {
  const span = innen(huelle);
  if (span.textContent === text) { umstellen(); return; }
  if (!tl) { span.textContent = text; umstellen(); return; }
  tl.to(span, {
    yPercent: -100, opacity: 0, duration: RAUS, ease: 'power2.in',
    onComplete: () => { span.textContent = text; umstellen(); }
  }, 0);
  tl.fromTo(span, { yPercent: 100, opacity: 0 }, {
    yPercent: 0, opacity: 1, duration: REIN, ease: 'power3.out', immediateRender: false, clearProps: 'transform,opacity'
  }, RAUS);
}

function setzeSegmente(skala, index) {
  skala?.querySelectorAll('.auswertung-cpm__segment').forEach((seg, i) => seg.classList.toggle('auswertung-cpm__segment--aktiv', i === index));
}

function setzeWortKlasse(wort, key) {
  STUFEN_KEYS.forEach(k => wort.classList.toggle(`auswertung-cpm__wort--${k}`, k === key));
}

function gleite(tl, punkt, ziel) {
  if (!punkt) return;
  // autoRound aus: ganze Pixel lassen den Punkt bei langsamen Strecken sichtbar ruckeln
  if (tl) { tl.to(punkt, { ...ziel, duration: DAUER, ease: EASE, overwrite: 'auto', autoRound: false }, 0); return; }
  Object.entries(ziel).forEach(([prop, wert]) => {
    if (prop.startsWith('--')) punkt.style.setProperty(prop, wert);
    else punkt.style[prop] = wert;
  });
}

/** Zelle der Post-Tabelle: Wort, Segmente, Punkt. */
function zelle(tl, el, wert, stufen) {
  const stufe = cpmStufe(wert, stufen);
  const index = stufen.indexOf(stufe);
  el.setAttribute('aria-label', cpmAriaLabel(wert, stufen));
  setzeSegmente(el.querySelector('.auswertung-cpm__skala'), index);
  gleite(tl, el.querySelector('[data-cpm-punkt]'), { left: `${punktLinks(wert, stufen).toFixed(1)}px` });
  const wort = el.querySelector('[data-cpm-wort]');
  if (wort) rolle(tl, wort, stufe.label, () => setzeWortKlasse(wort, stufe.key));
}

/** Kennzahl „Kosten pro 1.000 Aufrufe“: Segmente, Punkt, Grenzen; dazu der Status-Tag der Gruppe. */
function kennzahl(tl, el, wert, stufen) {
  const stufe = cpmStufe(wert, stufen);
  const index = stufen.indexOf(stufe);
  el.setAttribute('aria-label', cpmAriaLabel(wert, stufen));
  setzeSegmente(el.querySelector('.auswertung-cpm__skala'), index);
  const { lage, luecken } = kennzahlLage(wert, stufen);
  gleite(tl, el.querySelector('[data-cpm-punkt]'), { '--cpm-lage': lage.toFixed(4), '--cpm-luecken': `${luecken}px` });

  const aktiv = aktiveGrenzen(stufen, stufe);
  el.querySelectorAll('[data-cpm-grenze]').forEach((grenze) => {
    const i = Number(grenze.dataset.cpmGrenze);
    grenze.classList.toggle('auswertung-cpm__grenze--aktiv', aktiv.has(i));
    const zahl = grenze.querySelector('[data-cpm-grenze-zahl]');
    const bis = stufen[i]?.bis;
    if (zahl && Number.isFinite(bis)) countTo(zahl, bis, { duration: DAUER * 1.4, ease: 'power3.out', format: v => String(Math.round(v)) });
  });

  const status = el.closest('.kennzahl-gruppe, .auswertung-stat')?.querySelector('.kennzahl-gruppe__status');
  const neu = cpmStatus(wert, stufen);
  if (status && neu) {
    rolle(tl, status, neu.text, () => TOENE.forEach(t => status.classList.toggle(`kennzahl-gruppe__status--${t}`, t === neu.ton)));
  }
}

/**
 * Alle Ist-CPM-Anzeigen unter `root` auf neue Stufen stellen.
 * @param {HTMLElement} root - [data-auswertung]
 * @param {object[]} stufen - cpmStufen der neuen Ampel
 * @param {{ eigen?: boolean }} [opts] - `eigen`: „Eigene Ampel“ statt „Standard-Ampel“
 */
export function spieleAmpel(root, stufen, { eigen = false } = {}) {
  if (!root) return;
  stoppeAmpel(root);
  const tl = prefersReducedMotion() ? null : gsap.timeline({ onComplete: () => laeufe.delete(root) });
  root.querySelectorAll('[data-cpm-wert]').forEach((el) => {
    const wert = parseFloat(el.dataset.cpmWert);
    if (!Number.isFinite(wert)) return;
    if (el.classList.contains('auswertung-cpm-kennzahl')) kennzahl(tl, el, wert, stufen);
    else zelle(tl, el, wert, stufen);
  });
  root.querySelectorAll('[data-cpm-ampel-label]').forEach(label => rolle(tl, label, ampelLabelText(eigen)));
  if (tl) laeufe.set(root, tl);
}
