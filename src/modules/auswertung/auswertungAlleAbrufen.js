// auswertungAlleAbrufen.js
// „Alle Videos neu abrufen“ (nur Team, Paper „Button SM / Ghost + Icon · Neu abrufen“): holt die Zahlen
// aller Posts mit abrufbarem Link bei Instagram und TikTok noch einmal, derselbe Weg wie „Neu abrufen“
// am einzelnen Post (rufeLinkAb). Von Hand erfasste Posts bleiben unberührt, ein Abruf würde ihre Werte
// überschreiben. Gleichzeitig läuft nur ein Abruf; der Stand steht an jedem Button der Seite.

import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { rufeLinkAb } from './auswertungPostsSpeichern.js';
import { abrufGrund } from './auswertungQuellen.js';
import { plural } from './auswertungFormat.js';

export const ALLE_ABRUFEN_ATTR = 'data-auswertung-alle-abrufen';
const LABEL = 'Alle Videos neu abrufen';
const TITEL = 'Zahlen aller Videos mit Link bei Instagram und TikTok noch einmal abrufen';
// Meta und Apify vertragen ein paar Abrufe gleichzeitig; mehr belastet das Limit mehr, als es spart
const PARALLEL = 3;

// Läuft gerade ein Abruf: { gesamt, erledigt }. Gilt für die ganze Seite, damit ein neu gezeichneter Button weiß, was läuft.
let lauf = null;

const toast = (text, typ = 'info') => window.toastSystem?.show(text, typ);
const laufText = ({ gesamt, erledigt }) => `Ruft ab · ${erledigt} von ${gesamt}`;

/** Post, dessen Zahlen sich neu abrufen lassen: Link da und abrufbar, nicht von Hand erfasst, keine KI am Lesen. */
export const istNeuAbrufbar = (post) => Boolean(post?.link)
  && post.source !== 'manuell'
  && post.kiStatus !== 'laeuft'
  && !abrufGrund(post.link);

/** Button der Werkzeugleiste, im Lauf mit Stand und gesperrt. `versteckt`: im leeren Report (kein Post) nicht zu sehen. */
export function renderAlleAbrufen({ versteckt = false } = {}) {
  return renderSeitenButton({
    icon: 'refresh',
    label: lauf ? laufText(lauf) : LABEL,
    title: lauf ? '' : TITEL,
    disabled: Boolean(lauf),
    klasse: `auswertung-alle-abrufen${lauf ? ' is-laeuft' : ''}`,
    attrs: { [ALLE_ABRUFEN_ATTR]: '', ...(versteckt ? { hidden: '' } : {}) }
  });
}

/** Alle Buttons der Seite ein- oder ausblenden, wenn der Report leer wird oder den ersten Post bekommt. */
export function zeigeAlleAbrufen(sichtbar) {
  document.querySelectorAll(`[${ALLE_ABRUFEN_ATTR}]`).forEach((knopf) => { knopf.hidden = !sichtbar; });
}

/** Alle Buttons der Seite dem Lauf angleichen. */
function zeichneKnoepfe() {
  document.querySelectorAll(`[${ALLE_ABRUFEN_ATTR}]`).forEach((knopf) => {
    knopf.disabled = Boolean(lauf);
    knopf.setAttribute('aria-disabled', String(Boolean(lauf)));
    knopf.classList.toggle('is-laeuft', Boolean(lauf));
    if (lauf) knopf.removeAttribute('title');
    else knopf.setAttribute('title', TITEL);
    const text = knopf.querySelector('span');
    if (text) text.textContent = lauf ? laufText(lauf) : LABEL;
  });
}

/**
 * Posts nacheinander in kleinen Gruppen abrufen. Ein gescheiterter Abruf stoppt die anderen nicht.
 * @param {object[]} posts - schon gefiltert (istNeuAbrufbar)
 * @param {{ onFortschritt?: (erledigt: number) => void, abruf?: (postId: string) => Promise<object> }} [opts]
 * @returns {Promise<{ aktualisiert: object[], fehler: Array<{ post: object, error: Error }> }>}
 */
export async function rufeAlleAb(posts, { onFortschritt, abruf = rufeLinkAb } = {}) {
  const ergebnis = { aktualisiert: [], fehler: [] };
  let naechster = 0;
  let erledigt = 0;
  const arbeite = async () => {
    while (naechster < posts.length) {
      const post = posts[naechster++];
      try {
        ergebnis.aktualisiert.push(await abruf(post.id));
      } catch (error) {
        console.warn(`Auswertung: Neu abrufen gescheitert (${post.id})`, error?.message || error);
        ergebnis.fehler.push({ post, error });
      }
      erledigt += 1;
      onFortschritt?.(erledigt);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, posts.length) }, arbeite));
  return ergebnis;
}

function melde({ aktualisiert, fehler }, uebersprungen) {
  const gesamt = aktualisiert.length + fehler.length;
  const rest = uebersprungen ? ` ${plural(uebersprungen, 'Video', 'Videos')} übersprungen: kein abrufbarer Link oder von Hand erfasst.` : '';
  if (!fehler.length) {
    toast(`${plural(aktualisiert.length, 'Video', 'Videos')} neu abgerufen.${rest}`, 'success');
  } else if (!aktualisiert.length) {
    toast(`Kein Abruf hat geklappt: ${fehler[0].error?.message || 'Abruf fehlgeschlagen'}`, 'error');
  } else {
    toast(`${aktualisiert.length} von ${plural(gesamt, 'Video', 'Videos')} neu abgerufen, ${plural(fehler.length, 'Abruf', 'Abrufe')} fehlgeschlagen.${rest}`, 'warning');
  }
}

async function starte({ posts, nachher }) {
  if (lauf) return;
  const liste = posts.filter(istNeuAbrufbar);
  if (!liste.length) {
    toast('Kein Video mit abrufbarem Link, das sich neu abrufen lässt.');
    return;
  }
  lauf = { gesamt: liste.length, erledigt: 0 };
  zeichneKnoepfe();
  toast(`${plural(liste.length, 'Video', 'Videos')} werden abgerufen. Das kann einige Minuten dauern.`);
  let ergebnis;
  try {
    ergebnis = await rufeAlleAb(liste, {
      onFortschritt: (erledigt) => { lauf = { gesamt: liste.length, erledigt }; zeichneKnoepfe(); }
    });
  } finally {
    lauf = null;
    zeichneKnoepfe();
  }
  try {
    if (ergebnis.aktualisiert.length) await nachher(ergebnis.aktualisiert);
  } catch (error) {
    console.error('Auswertung: Zahlen nach dem Abruf nicht übernommen', error);
  }
  melde(ergebnis, posts.length - liste.length);
}

/**
 * Klick auf den Button in `huelle` (Delegation) startet den Abruf.
 * @param {HTMLElement} huelle - Element, das den Button enthält
 * @param {{ posts: () => object[], nachher: (aktualisiert: object[]) => void|Promise<void> }} opts
 *   posts: Posts im Blick (Ebene), nachher: bekommt die frischen Posts und zeichnet neu
 * @returns {() => void} cleanup
 */
export function bindeAlleAbrufen(huelle, { posts, nachher }) {
  if (!huelle) return () => {};
  const onClick = (event) => {
    if (event.target.closest?.(`[${ALLE_ABRUFEN_ATTR}]`)) void starte({ posts: posts(), nachher });
  };
  huelle.addEventListener('click', onClick);
  return () => huelle.removeEventListener('click', onClick);
}
