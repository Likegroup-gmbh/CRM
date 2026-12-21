// dashboardMeineDatenModell.js
// Zustand der Seite „Meine Daten“: Startwerte, Eingaben, was sich geändert hat und was beim
// Speichern an die Edge Function geht. Ohne DOM, damit es testbar bleibt.

import { PROTOKOLL_FELDER, STAMMDATEN_SPALTEN } from '../../../supabase/functions/_shared/stammdaten/felder.ts';

export const SEITE_TEXT = 'Diese Angaben nutzen wir für Verträge, Produktversand und passende Kooperationen. Jede Änderung wird gespeichert, wenn du auf „Speichern“ klickst.';

const LISTEN = ['branchen', 'besitz'];

/** ISO-Datum (JJJJ-MM-TT) für das Eingabefeld als TT.MM.JJJJ. */
export function datumFuerEingabe(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}

/** TT.MM.JJJJ (auch T.M.JJJJ) als ISO-Datum; Unlesbares bleibt stehen und fällt in der Prüfung auf. */
export function datumAusEingabe(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t);
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : t;
}

function normal(wert) {
  if (wert === true || wert === false) return wert;
  const t = wert == null ? '' : String(wert).trim();
  return t === '' ? null : t;
}

/** Zustand aus der Antwort von meineDaten. */
export function zustandAus(daten) {
  const werte = {};
  for (const spalte of STAMMDATEN_SPALTEN) werte[spalte] = normal(daten?.werte?.[spalte]);
  werte.rechnungsadresse_abweichend = werte.rechnungsadresse_abweichend === true;
  return {
    werte,
    branchen: [...(daten?.branchen || [])],
    besitz: [...(daten?.besitz || [])],
    besitzNeu: [],
  };
}

function gleicheListe(a, b) {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((x) => s.has(x));
}

/** Spalten, deren Eingabe vom gespeicherten Stand abweicht. Versteckte Rechnungsadresse zählt nicht. */
export function geaenderteSpalten(start, jetzt) {
  const versteckt = (s) => jetzt.werte.rechnungsadresse_abweichend !== true
    && s.startsWith('rechnungsadresse_') && s !== 'rechnungsadresse_abweichend';
  return STAMMDATEN_SPALTEN.filter((s) => !versteckt(s) && normal(start.werte[s]) !== normal(jetzt.werte[s]));
}

export function listeGeaendert(start, jetzt, liste) {
  if (liste === 'besitz' && jetzt.besitzNeu.length) return true;
  return !gleicheListe(start[liste], jetzt[liste]);
}

/** Protokollfelder mit Änderung (eine Adresse zählt als ein Feld). */
export function geaenderteFelder(start, jetzt) {
  const spalten = new Set(geaenderteSpalten(start, jetzt));
  return PROTOKOLL_FELDER
    .filter((f) => (f.liste ? listeGeaendert(start, jetzt, f.key) : f.spalten.some((s) => spalten.has(s))))
    .map((f) => f.key);
}

export function hatAenderungen(start, jetzt) {
  return geaenderteFelder(start, jetzt).length > 0;
}

/**
 * Nutzlast für meineDatenSpeichern: je geändertem Feld alle seine Spalten (Adresse, Kinder, Haustier
 * gehen immer vollständig mit), Listen nur, wenn sie sich geändert haben.
 */
export function speichernNutzlast(start, jetzt) {
  const felder = new Set(geaenderteFelder(start, jetzt));
  const werte = {};
  for (const f of PROTOKOLL_FELDER) {
    if (f.liste || !felder.has(f.key)) continue;
    for (const s of f.spalten) werte[s] = jetzt.werte[s];
  }
  const nutzlast = { werte };
  for (const liste of LISTEN) if (felder.has(liste)) nutzlast[liste] = [...jetzt[liste]];
  if (felder.has('besitz') && jetzt.besitzNeu.length) nutzlast.besitzNeu = [...jetzt.besitzNeu];
  return nutzlast;
}

/** Neuer Besitz-Eintrag: vorhandenen Namen (ohne Groß/klein) wiederverwenden, sonst merken. */
export function besitzHinzufuegen(zustand, optionen, text) {
  const name = String(text || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!name) return zustand;
  const vorhanden = optionen.find((o) => o.name.toLowerCase() === name.toLowerCase());
  if (vorhanden) {
    return zustand.besitz.includes(vorhanden.id) ? zustand : { ...zustand, besitz: [...zustand.besitz, vorhanden.id] };
  }
  if (zustand.besitzNeu.some((n) => n.toLowerCase() === name.toLowerCase())) return zustand;
  return { ...zustand, besitzNeu: [...zustand.besitzNeu, name] };
}

/** Vorschläge für ein Token-Feld: passende, noch nicht gewählte Einträge. */
export function vorschlaege(optionen, gewaehlt, suche, max = 8) {
  const q = String(suche || '').trim().toLowerCase();
  const schon = new Set(gewaehlt);
  return optionen
    .filter((o) => !schon.has(o.id) && (!q || o.name.toLowerCase().includes(q)))
    .slice(0, max);
}

/** Zeitpunkt „09.12.2026, 16:12“ für die Speicherleiste. */
export function gespeichertText(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const zwei = (n) => String(n).padStart(2, '0');
  return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}, ${zwei(d.getHours())}:${zwei(d.getMinutes())}`;
}
