// Scrollleiste.js
// Schmale, eingerückte Scrollleiste für kleine scrollende Flächen (Menüs, Popover, Listen).
// Blendet die native Leiste aus und legt einen 4 px Griff über den Inhalt; Mausrad, Touch
// und Tastatur scrollen weiter nativ, der Griff lässt sich ziehen. Optik in scrollleiste.css.
//
//   const leiste = bindScrollleiste(element);   // element hat overflow-y: auto und eine Höhe
//   leiste.aktualisiere();                       // nach Änderungen, die kein Observer sieht
//   leiste.destroy();

const MIN_GRIFF = 24;

/**
 * @param {HTMLElement} element  scrollender Bereich
 * @param {{ abstand?: number }} [optionen]  Abstand des Griffs oben und unten in px
 * @returns {{ aktualisiere: () => void, destroy: () => void }}
 */
export function bindScrollleiste(element, { abstand = 6 } = {}) {
  if (!element) return { aktualisiere() {}, destroy() {} };

  const griff = document.createElement('div');
  griff.className = 'scrollleiste__griff';
  griff.setAttribute('aria-hidden', 'true');
  element.classList.add('scrollleiste');
  element.appendChild(griff);

  let geplant = 0;
  let zug = null;

  const messen = () => {
    geplant = 0;
    const { scrollHeight, clientHeight, scrollTop } = element;
    const weite = scrollHeight - clientHeight;
    const spur = clientHeight - 2 * abstand;
    if (weite <= 1 || spur <= MIN_GRIFF) {
      griff.hidden = true;
      return;
    }
    griff.hidden = false;
    const hoehe = Math.max(MIN_GRIFF, Math.round(spur * clientHeight / scrollHeight));
    const oben = scrollTop + abstand + (Math.min(scrollTop, weite) / weite) * (spur - hoehe);
    griff.style.height = `${hoehe}px`;
    griff.style.transform = `translateY(${oben}px)`;
  };

  const aktualisiere = () => {
    if (geplant) return;
    geplant = requestAnimationFrame(messen);
  };

  const ziehen = (e) => {
    if (!zug) return;
    const { scrollHeight, clientHeight } = element;
    const spur = clientHeight - 2 * abstand - griff.offsetHeight;
    if (spur <= 0) return;
    element.scrollTop = zug.start + (e.clientY - zug.y) * (scrollHeight - clientHeight) / spur;
  };

  const loslassen = (e) => {
    if (!zug) return;
    zug = null;
    griff.classList.remove('is-gezogen');
    griff.releasePointerCapture?.(e.pointerId);
  };

  const greifen = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    zug = { y: e.clientY, start: element.scrollTop };
    griff.classList.add('is-gezogen');
    griff.setPointerCapture?.(e.pointerId);
  };

  element.addEventListener('scroll', aktualisiere, { passive: true });
  griff.addEventListener('pointerdown', greifen);
  griff.addEventListener('pointermove', ziehen);
  griff.addEventListener('pointerup', loslassen);
  griff.addEventListener('pointercancel', loslassen);

  const groesse = typeof ResizeObserver === 'function' ? new ResizeObserver(aktualisiere) : null;
  groesse?.observe(element);
  // Inhalt wächst oder schrumpft (Zeilen dazu, Text umgebrochen); der eigene Griff zählt nicht
  const inhalt = new MutationObserver((eintraege) => {
    if (eintraege.some(e => e.target !== griff)) aktualisiere();
  });
  inhalt.observe(element, { childList: true, subtree: true, characterData: true });

  messen();

  return {
    aktualisiere,
    destroy() {
      if (geplant) cancelAnimationFrame(geplant);
      groesse?.disconnect();
      inhalt.disconnect();
      element.removeEventListener('scroll', aktualisiere);
      griff.remove();
      element.classList.remove('scrollleiste');
    }
  };
}
