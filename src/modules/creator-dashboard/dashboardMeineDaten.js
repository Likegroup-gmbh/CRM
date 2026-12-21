// dashboardMeineDaten.js
// Seite „Meine Daten“: Eingaben merken, geänderte Felder markieren („Noch nicht gespeichert“),
// Speichern und Verwerfen über die Speicherleiste. Gespeichert wird nur, was sich geändert hat;
// das Änderungsprotokoll im CRM schreibt die Datenbank.

import { TagCombobox } from '../../core/components/TagCombobox.js';
import { handleNormalisieren, stammdatenPruefen } from '../../../supabase/functions/_shared/stammdaten/pruefen.ts';
import {
  besitzHinzufuegen, datumAusEingabe, geaenderteSpalten, gespeichertText, hatAenderungen,
  listeGeaendert, speichernNutzlast, vorschlaege, zustandAus,
} from './dashboardMeineDatenModell.js';
import { meineDatenHtml, statusHtml, tokensHtml } from './dashboardMeineDatenHtml.js';

const FEHLER_ALLGEMEIN = 'Nicht gespeichert. Bitte prüf das markierte Feld.';
const BESCHREIBUNG = { hat_kinder: 'kinder_beschreibung', hat_haustier: 'haustier_beschreibung' };

function kopie(z) {
  return { werte: { ...z.werte }, branchen: [...z.branchen], besitz: [...z.besitz], besitzNeu: [...z.besitzNeu] };
}

/**
 * @param {HTMLElement} inhalt
 * @param {object} daten Antwort von meineDaten
 * @param {{ speichern: (nutzlast) => Promise<{ ok, data, fehler, felder }>, onZurueck: () => void }} opts
 */
export function zeigeMeineDaten(inhalt, daten, { speichern, onZurueck }) {
  const creator = daten.creator;
  let optionen = daten.optionen;
  let start = zustandAus(daten);
  let jetzt = kopie(start);
  let fehler = {};
  let fehlerText = '';
  let gespeichertAm = null;
  let laeuft = false;
  let comboboxen = [];

  const feld = (key) => inhalt.querySelector(`[data-feld="${key}"]`);

  function markiere(key, geaendert) {
    const el = feld(key);
    if (!el) return;
    const text = fehler[key] || (geaendert ? 'Noch nicht gespeichert' : '');
    el.classList.toggle('is-geaendert', geaendert && !fehler[key]);
    el.classList.toggle('is-fehler', Boolean(fehler[key]));
    const hinweis = el.querySelector('[data-hinweis]');
    if (!hinweis) return;
    hinweis.textContent = text;
    hinweis.hidden = !text;
  }

  function leiste() {
    const el = inhalt.querySelector('[data-leiste]');
    const status = inhalt.querySelector('[data-status]');
    const offen = hatAenderungen(start, jetzt);
    const knopfSpeichern = inhalt.querySelector('[data-speichern]');
    const knopfVerwerfen = inhalt.querySelector('[data-verwerfen]');
    el.classList.remove('is-fehler', 'is-gespeichert');
    if (fehlerText) {
      el.classList.add('is-fehler');
      status.innerHTML = statusHtml('fehler', fehlerText);
    } else if (offen) {
      status.innerHTML = statusHtml('offen', 'Ungespeicherte Änderungen');
    } else if (gespeichertAm) {
      el.classList.add('is-gespeichert');
      status.innerHTML = statusHtml('gespeichert', `Alle Änderungen gespeichert · ${gespeichertText(gespeichertAm)}`);
    }
    el.hidden = !fehlerText && !offen && !gespeichertAm;
    knopfSpeichern.disabled = laeuft || !offen;
    knopfVerwerfen.disabled = laeuft || !offen;
    knopfSpeichern.textContent = laeuft ? 'Speichert …' : 'Speichern';
  }

  function aktualisiere() {
    const spalten = new Set(geaenderteSpalten(start, jetzt));
    inhalt.querySelectorAll('[data-feld]').forEach((el) => {
      const key = el.dataset.feld;
      markiere(key, key === 'branchen' || key === 'besitz' ? listeGeaendert(start, jetzt, key) : spalten.has(key));
    });
    leiste();
  }

  function zeichneTokens(liste) {
    const ziel = inhalt.querySelector(`[data-tokenfeld="${liste}"] [data-tokens]`);
    ziel.innerHTML = tokensHtml(liste, optionen[liste], jetzt[liste], liste === 'besitz' ? jetzt.besitzNeu : []);
  }

  function aendere(neu) {
    jetzt = neu;
    fehlerText = '';
    aktualisiere();
  }

  function comboFuer(liste) {
    const host = inhalt.querySelector(`[data-tokenfeld="${liste}"] [data-host]`);
    const platzhalter = host.innerHTML;
    const istBesitz = liste === 'besitz';
    const combo = new TagCombobox({
      host,
      label: istBesitz ? 'Besitz hinzufügen' : 'Branche wählen',
      placeholder: istBesitz ? 'Hinzufügen …' : 'Branche wählen',
      getOptions: (suche) => {
        const items = vorschlaege(optionen[liste], jetzt[liste], suche, istBesitz ? 8 : 50)
          .map((o) => ({ id: o.id, label: o.name }));
        const text = String(suche || '').trim();
        const gibtEs = optionen[liste].some((o) => o.name.toLowerCase() === text.toLowerCase())
          || jetzt.besitzNeu.some((n) => n.toLowerCase() === text.toLowerCase());
        return {
          groups: [{ label: istBesitz ? 'Vorschläge' : 'Branchen', items }],
          create: istBesitz && text && !gibtEs ? text : null,
          emptyText: istBesitz ? 'Tipp ein, was du hast.' : 'Keine passende Branche.',
        };
      },
      createLabel: (text) => `+ „${text}“ als eigenen Eintrag hinzufügen`,
      onSelect: (item) => {
        aendere({ ...jetzt, [liste]: [...jetzt[liste], item.id] });
        zeichneTokens(liste);
      },
      onCreate: (text) => {
        aendere(besitzHinzufuegen(jetzt, optionen.besitz, text));
        zeichneTokens(liste);
      },
      onRemoveLast: () => {
        if (istBesitz && jetzt.besitzNeu.length) aendere({ ...jetzt, besitzNeu: jetzt.besitzNeu.slice(0, -1) });
        else if (jetzt[liste].length) aendere({ ...jetzt, [liste]: jetzt[liste].slice(0, -1) });
        zeichneTokens(liste);
        combo.refresh();
      },
      onClose: () => { host.innerHTML = platzhalter; },
    });
    return combo;
  }

  function zeichne() {
    comboboxen.forEach((c) => c.destroy());
    inhalt.innerHTML = meineDatenHtml({ creatorName: creator.name, werte: jetzt.werte, optionen });
    zeichneTokens('branchen');
    zeichneTokens('besitz');
    comboboxen = ['branchen', 'besitz'].map((liste) => {
      const combo = comboFuer(liste);
      inhalt.querySelector(`[data-tokenfeld="${liste}"]`).addEventListener('click', (e) => {
        if (e.target.closest('.cdash-token') || e.target.closest('.tag-combo')) return;
        combo.open();
      });
      return combo;
    });
    aktualisiere();
  }

  function zeigeFehler(felder, text = FEHLER_ALLGEMEIN) {
    fehler = felder || {};
    fehlerText = text;
    aktualisiere();
    const erstes = inhalt.querySelector('.cdash-dfeld.is-fehler');
    erstes?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    erstes?.querySelector('input')?.focus({ preventScroll: true });
  }

  async function speichereJetzt() {
    if (laeuft || !hatAenderungen(start, jetzt)) return true;
    const nutzlast = speichernNutzlast(start, jetzt);
    const pruefung = stammdatenPruefen(nutzlast.werte);
    if (Object.keys(pruefung.fehler).length) {
      zeigeFehler(pruefung.fehler);
      return false;
    }
    laeuft = true;
    leiste();
    const antwort = await speichern({ creatorId: creator.id, ...nutzlast });
    laeuft = false;
    if (!antwort.ok) {
      if (antwort.felder) zeigeFehler(antwort.felder);
      else zeigeFehler({}, antwort.fehler || 'Speichern hat nicht geklappt. Bitte versuch es noch einmal.');
      return false;
    }
    optionen = antwort.data.optionen;
    start = zustandAus(antwort.data);
    jetzt = kopie(start);
    fehler = {};
    fehlerText = '';
    gespeichertAm = antwort.data.gespeichertAm || new Date().toISOString();
    zeichne();
    return true;
  }

  function verwerfen() {
    jetzt = kopie(start);
    fehler = {};
    fehlerText = '';
    zeichne();
  }

  const beiEingabe = (e) => {
    const el = e.target.closest('[data-spalte]');
    if (!el) return;
    const spalte = el.dataset.spalte;
    let wert = el.value;
    if (spalte === 'geburtsdatum') wert = datumAusEingabe(wert);
    else if (spalte === 'instagram' || spalte === 'tiktok') wert = handleNormalisieren(wert);
    delete fehler[spalte];
    aendere({ ...jetzt, werte: { ...jetzt.werte, [spalte]: wert } });
  };

  const beiKlick = (e) => {
    if (e.target.closest('[data-zurueck]')) return onZurueck();
    if (e.target.closest('[data-verwerfen]')) return verwerfen();
    const weg = e.target.closest('[data-weg], [data-weg-neu]');
    if (weg) {
      const liste = weg.closest('[data-tokenfeld]').dataset.tokenfeld;
      if (weg.dataset.wegNeu != null) aendere({ ...jetzt, besitzNeu: jetzt.besitzNeu.filter((n) => n !== weg.dataset.wegNeu) });
      else aendere({ ...jetzt, [liste]: jetzt[liste].filter((id) => id !== weg.dataset.weg) });
      zeichneTokens(liste);
      return;
    }
    const knopf = e.target.closest('[data-segment] [data-wert]');
    if (knopf) {
      const spalte = knopf.closest('[data-segment]').dataset.segment;
      const ja = knopf.dataset.wert === 'true';
      knopf.parentElement.querySelectorAll('[data-wert]').forEach((k) => {
        const aktiv = k === knopf;
        k.classList.toggle('is-aktiv', aktiv);
        k.setAttribute('aria-checked', String(aktiv));
      });
      inhalt.querySelector(`[data-beschreibung="${BESCHREIBUNG[spalte]}"]`).hidden = !ja;
      aendere({ ...jetzt, werte: { ...jetzt.werte, [spalte]: ja } });
    }
  };

  const beiAenderung = (e) => {
    if (!e.target.matches('[data-gleich]')) return;
    const abweichend = !e.target.checked;
    inhalt.querySelector('[data-rechnung]').hidden = !abweichend;
    aendere({ ...jetzt, werte: { ...jetzt.werte, rechnungsadresse_abweichend: abweichend } });
  };

  const beiSenden = (e) => {
    if (!e.target.matches('[data-form]')) return;
    e.preventDefault();
    speichereJetzt();
  };

  inhalt.addEventListener('input', beiEingabe);
  inhalt.addEventListener('click', beiKlick);
  inhalt.addEventListener('change', beiAenderung);
  inhalt.addEventListener('submit', beiSenden);
  zeichne();

  return {
    hatAenderungen: () => hatAenderungen(start, jetzt),
    speichern: speichereJetzt,
    aufraeumen: () => {
      comboboxen.forEach((c) => c.destroy());
      inhalt.removeEventListener('input', beiEingabe);
      inhalt.removeEventListener('click', beiKlick);
      inhalt.removeEventListener('change', beiAenderung);
      inhalt.removeEventListener('submit', beiSenden);
    },
  };
}
