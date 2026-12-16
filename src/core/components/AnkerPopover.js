// AnkerPopover.js
// Popover, das fixed 4 px unter seinem Knopf hängt, rechtsbündig (Vorlage: oeffneLeistenPopover aus
// kampagneKalenderPopover.js, aber ohne Pane). Folgt Scrollen und Resize, schließt bei Klick daneben
// und Escape, der Fokus geht dann zurück an den Knopf. Immer nur eines offen.
// Portale, die aus dem Popover heraus geöffnet werden (⋯-Menü, Auswahlliste, Bestätigung), zählen als innen.

const ABSTAND = 4;
const RAND = 8;
const PORTALE = '.actions-dropdown-portal, .table-select__portal, .modal.overlay-modal, .tag-suggestions, .toast-container';

let offen = null;

function platziere(el, anker) {
  const k = anker.getBoundingClientRect();
  const breite = el.offsetWidth;
  const rechts = Math.max(RAND, window.innerWidth - k.right);
  const links = window.innerWidth - rechts - breite;
  el.style.top = `${Math.round(k.bottom + ABSTAND)}px`;
  el.style.right = `${Math.round(links < RAND ? window.innerWidth - breite - RAND : rechts)}px`;
  el.style.maxHeight = `${Math.max(200, Math.round(window.innerHeight - k.bottom - ABSTAND - RAND))}px`;
}

/** Escape gehört zuerst offenen Menüs, Auswahllisten, Bestätigungen und Vorschlägen. */
function escapeGehoertAnderen(el) {
  if (document.querySelector('.actions-dropdown-portal:not([data-menu-state="closing"]), .table-select__portal, .modal.overlay-modal')) {
    return true;
  }
  // Felder mit eigenem Escape (z. B. Umbenennen) tragen data-escape-eigen
  if (el.contains(document.activeElement) && document.activeElement.closest('[data-escape-eigen]')) return true;
  return [...el.querySelectorAll('.tag-suggestions')].some((s) => s.style.display !== 'none');
}

/**
 * `aria: false`, wenn der Anker einem anderen Menü gehört (⋯-Knopf): dessen aria-expanded bleibt unberührt.
 * @param {{ anker: HTMLElement, klasse?: string, titelId: string, aria?: boolean, onZu?: () => void }} opts
 * @returns {{ el: HTMLElement, schliesse: (opts?: { fokus?: boolean }) => void, platziere: () => void }}
 */
export function oeffneAnkerPopover({ anker, klasse = '', titelId, aria = true, onZu }) {
  offen?.schliesse();
  const el = document.createElement('div');
  el.className = ['anker-popover', klasse].filter(Boolean).join(' ');
  el.id = `${titelId}-dialog`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-labelledby', titelId);
  document.body.appendChild(el);
  if (aria) {
    anker.setAttribute('aria-controls', el.id);
    anker.setAttribute('aria-expanded', 'true');
  }

  const ac = new AbortController();
  const { signal } = ac;
  const neuPlatzieren = () => {
    if (!anker.isConnected) {
      schliesse();
      return;
    }
    platziere(el, anker);
  };
  const schliesse = ({ fokus = false } = {}) => {
    if (signal.aborted) return;
    ac.abort();
    el.remove();
    if (aria) {
      anker.setAttribute('aria-expanded', 'false');
      anker.removeAttribute('aria-controls');
    }
    if (offen?.el === el) offen = null;
    if (fokus && anker.isConnected) anker.focus();
    onZu?.();
  };

  document.addEventListener('pointerdown', (e) => {
    const ziel = e.target;
    if (el.contains(ziel) || anker.contains(ziel) || ziel.closest?.(PORTALE)) return;
    schliesse();
  }, { signal, capture: true });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || escapeGehoertAnderen(el)) return;
    e.stopPropagation();
    schliesse({ fokus: true });
  }, { signal, capture: true });
  window.addEventListener('resize', neuPlatzieren, { signal });
  window.addEventListener('scroll', neuPlatzieren, { signal, capture: true, passive: true });

  const popover = { el, schliesse, platziere: neuPlatzieren };
  offen = popover;
  return popover;
}

/** Fokus auf das erste bedienbare Element im Popover. */
export function fokussiereErstes(el) {
  el.querySelector('input:not([disabled]), button:not([disabled]), [tabindex="0"]')?.focus({ preventScroll: true });
}
