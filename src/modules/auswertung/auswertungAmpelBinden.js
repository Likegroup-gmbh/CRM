// auswertungAmpelBinden.js
// Verhalten von „Ampel anpassen“ (ADR 0104): Popover rechtsbündig 4 px unter dem Knopf, darin ein
// Entwurf der vier Grenzen. Minus und Plus gehen 1 € weiter (gedrückt halten wiederholt), das Feld
// ist tippbar, Pfeil hoch und runter gehen 1 €, mit Shift 5 €. Jede Grenze bleibt zwischen ihren
// Nachbarn. Erst „Speichern“ schreibt in die Kampagne und stößt die Bewegung im Report an;
// Abbrechen, Escape und Klick daneben verwerfen den Entwurf.

import { gsap, prefersReducedMotion } from '../../core/animation/gsap.js';
import { oeffneLeistenPopover } from '../kampagne/kampagneKalenderPopover.js';
import {
  STANDARD_GRENZEN, bereichText, grenzenSpanne, istStandard, schritt, setzeGrenze, zaehleAenderungen
} from './auswertungAmpel.js';
import { AMPEL_KNOPF, AMPEL_TITEL_ID, aenderungenText, renderAmpelPopover } from './auswertungAmpelPopover.js';

const WIEDERHOLEN_AB_MS = 380;
const WIEDERHOLEN_MS = 70;

const toast = (text, typ) => window.toastSystem?.show?.(text, typ);

function blendeEin(el) {
  if (prefersReducedMotion()) return;
  gsap.timeline()
    .fromTo(el, { autoAlpha: 0, y: -6 }, { autoAlpha: 1, y: 0, duration: 0.2, ease: 'power2.out' })
    .fromTo(el.querySelectorAll('tbody tr'), { opacity: 0, y: -6 },
      { opacity: 1, y: 0, duration: 0.3, stagger: 0.035, ease: 'power3.out', clearProps: 'opacity,transform' }, 0.04);
}

function blendeAus(el) {
  if (prefersReducedMotion()) { el.remove(); return; }
  el.style.pointerEvents = 'none';
  gsap.to(el, { autoAlpha: 0, y: -4, duration: 0.14, ease: 'power1.in', onComplete: () => el.remove() });
}

/** Feldwert von `von` auf `bis` zählen (countTo schreibt textContent, ein Input braucht value). */
function zaehleFeld(input, bis) {
  gsap.killTweensOf(input);
  const von = Number(input.value);
  if (prefersReducedMotion() || !Number.isFinite(von) || von === bis) { input.value = String(bis); return; }
  const proxy = { v: von };
  gsap.to(proxy, {
    v: bis, duration: 0.45, ease: 'power3.out',
    onUpdate: () => { input.value = String(Math.round(proxy.v)); },
    onComplete: () => { input.value = String(bis); }
  });
}

/**
 * @param {HTMLElement} root - [data-auswertung]; das Popover hängt daran
 * @param {{ grenzen: () => number[], speichere: (grenzen: number[]) => Promise<number[]>,
 *   nachher: (grenzen: number[]) => void }} opts - `grenzen`: gespeicherte Grenzen der Kampagne,
 *   `nachher`: nach erfolgreichem Speichern mit den gespeicherten Grenzen
 * @returns {() => void} cleanup
 */
export function bindeAmpel(root, { grenzen, speichere, nachher }) {
  const abort = new AbortController();
  let pop = null;

  const oeffne = (knopf) => {
    const gespeichert = [...grenzen()];
    let entwurf = [...gespeichert];
    let speichert = false;
    let wiederholung = null;
    const ac = new AbortController();
    const { signal } = ac;

    pop = oeffneLeistenPopover({
      pane: root,
      knopf,
      klasse: 'auswertung-ampel',
      titelId: AMPEL_TITEL_ID,
      html: renderAmpelPopover(entwurf, gespeichert),
      ausrichtung: 'rechts',
      entferne: blendeAus,
      onZu: () => { ac.abort(); stoppeWiederholung(); pop = null; }
    });
    const { el } = pop;
    blendeEin(el);

    const feld = (i) => el.querySelector(`[data-ampel-eingabe="${i}"]`);

    const aktualisiere = ({ felder = true } = {}) => {
      entwurf.forEach((wert, i) => {
        const { min, max } = grenzenSpanne(entwurf, i);
        const stepper = el.querySelector(`[data-ampel-stepper="${i}"]`);
        stepper.querySelector('[data-ampel-schritt="-1"]').disabled = wert <= min;
        stepper.querySelector('[data-ampel-schritt="1"]').disabled = wert >= max;
        if (felder) feld(i).value = String(wert);
      });
      el.querySelectorAll('[data-ampel-bereich]').forEach((zelle) => {
        zelle.textContent = bereichText(entwurf, Number(zelle.dataset.ampelBereich));
      });
      const n = zaehleAenderungen(entwurf, gespeichert);
      el.querySelector('[data-ampel-zaehler]').textContent = n ? aenderungenText(n) : '';
      el.querySelector('[data-ampel-speichern]').disabled = !n || speichert;
      el.querySelector('[data-ampel-standard]').disabled = istStandard(entwurf) || speichert;
    };

    const setze = (neu, opts) => {
      entwurf = neu;
      aktualisiere(opts);
    };

    const stoppeWiederholung = () => {
      clearTimeout(wiederholung?.start);
      clearInterval(wiederholung?.takt);
      wiederholung = null;
    };

    const schrittVon = (knopfSchritt) => {
      const i = Number(knopfSchritt.closest('[data-ampel-stepper]').dataset.ampelStepper);
      setze(schritt(entwurf, i, Number(knopfSchritt.dataset.ampelSchritt)));
      if (knopfSchritt.disabled) stoppeWiederholung();
    };

    // Maus und Touch: sofort ein Schritt, gedrückt halten wiederholt; die Tastatur kommt als click
    el.addEventListener('pointerdown', (e) => {
      const knopfSchritt = e.target.closest('[data-ampel-schritt]');
      if (!knopfSchritt || knopfSchritt.disabled || e.button !== 0) return;
      e.preventDefault();
      schrittVon(knopfSchritt);
      stoppeWiederholung();
      wiederholung = {
        start: setTimeout(() => {
          wiederholung.takt = setInterval(() => schrittVon(knopfSchritt), WIEDERHOLEN_MS);
        }, WIEDERHOLEN_AB_MS)
      };
    }, { signal });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(typ => el.addEventListener(typ, stoppeWiederholung, { signal }));

    const commit = (input) => setze(setzeGrenze(entwurf, Number(input.dataset.ampelEingabe), input.value));

    el.addEventListener('input', (e) => {
      const input = e.target.closest('[data-ampel-eingabe]');
      if (input) input.value = input.value.replace(/\D/g, '').slice(0, 3);
    }, { signal });
    el.addEventListener('change', (e) => {
      const input = e.target.closest('[data-ampel-eingabe]');
      if (input) commit(input);
    }, { signal });
    el.addEventListener('keydown', (e) => {
      const input = e.target.closest('[data-ampel-eingabe]');
      if (!input) return;
      if (e.key === 'Enter') { e.preventDefault(); commit(input); return; }
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const i = Number(input.dataset.ampelEingabe);
      const basis = setzeGrenze(entwurf, i, input.value);
      setze(schritt(basis, i, (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 5 : 1)));
    }, { signal });

    el.addEventListener('click', async (e) => {
      const knopfSchritt = e.target.closest('[data-ampel-schritt]');
      if (knopfSchritt) {
        if (e.detail === 0 && !knopfSchritt.disabled) schrittVon(knopfSchritt);
        return;
      }
      if (e.target.closest('[data-ampel-standard]')) {
        const ziel = [...STANDARD_GRENZEN];
        ziel.forEach((wert, i) => zaehleFeld(feld(i), wert));
        setze(ziel, { felder: false });
        return;
      }
      if (e.target.closest('[data-ampel-abbrechen]')) { pop?.schliesse({ fokus: true }); return; }
      const knopfSpeichern = e.target.closest('[data-ampel-speichern]');
      if (!knopfSpeichern || knopfSpeichern.disabled) return;
      speichert = true;
      knopfSpeichern.textContent = 'Speichert …';
      knopfSpeichern.setAttribute('aria-busy', 'true');
      aktualisiere({ felder: false });
      try {
        const neu = await speichere([...entwurf]);
        pop?.schliesse({ fokus: true });
        nachher(neu);
      } catch (error) {
        console.error('Auswertung: Ampel nicht gespeichert', error);
        toast(`Ampel nicht gespeichert: ${error?.message || 'Unbekannt'}`, 'error');
        if (!el.isConnected) return;
        speichert = false;
        knopfSpeichern.textContent = 'Speichern';
        knopfSpeichern.removeAttribute('aria-busy');
        aktualisiere({ felder: false });
      }
    }, { signal });
  };

  root.addEventListener('click', (e) => {
    const knopf = e.target.closest(`[${AMPEL_KNOPF}]`);
    if (!knopf) return;
    if (pop) pop.schliesse();
    else oeffne(knopf);
  }, { signal: abort.signal });

  return () => {
    abort.abort();
    pop?.schliesse();
  };
}
