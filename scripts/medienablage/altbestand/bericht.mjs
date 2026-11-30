// altbestand/bericht.mjs
// Ergebnis je Zeile und Report des Altbestand-Umzugs (altbestand-umziehen.mjs).
// Status: geplant (Trockenlauf), fertig, uebersprungen (bleibt Link, z. B. Waise), fehler (naechster Lauf).

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export class AltbestandFehler extends Error {
  constructor(grund, { ueberspringen = false } = {}) {
    super(grund);
    this.grund = grund;
    this.ueberspringen = ueberspringen;
  }
}

/** Zeile ohne gueltigen Bezug (Kooperation, Video, Spalte geloescht): bleibt Link. */
export const waise = (grund) => new AltbestandFehler(grund, { ueberspringen: true });

export function ergebnisAusFehler(err) {
  if (err instanceof AltbestandFehler) return { status: err.ueberspringen ? 'uebersprungen' : 'fehler', grund: err.grund };
  return { status: 'fehler', grund: String(err?.message || err).slice(0, 300) };
}

export function createBericht({ trocken }) {
  const eintraege = [];
  const start = new Date().toISOString();

  function eintragen(e, r) {
    const url = e.row.file_url ?? e.quelle?.url ?? null;
    eintraege.push({
      typ: e.typ,
      tabelle: e.tabelle,
      id: e.row.id,
      name: e.name || null,
      quelle: e.quelle?.art || null,
      ...(url ? { url } : {}),
      ...r,
    });
  }

  function zusammenfassung() {
    const je = {};
    for (const x of eintraege) {
      const z = (je[x.typ] ||= { geplant: 0, fertig: 0, uebersprungen: 0, fehler: 0, bytes: 0 });
      z[x.status] = (z[x.status] || 0) + 1;
      z.bytes += x.bytes || 0;
    }
    return je;
  }

  function gruende() {
    const je = {};
    for (const x of eintraege) {
      if (!x.grund) continue;
      const k = `${x.status}:${x.grund}`;
      je[k] = (je[k] || 0) + 1;
    }
    return je;
  }

  return {
    eintraege,
    eintragen,
    zusammenfassung,
    gruende,
    alsJson: () => ({ trocken, start, ende: new Date().toISOString(), zusammenfassung: zusammenfassung(), gruende: gruende(), eintraege }),
  };
}

/** Eine Konsolenzeile je Eintrag. */
export function zeile(e, r) {
  const kurz = String(e.row.id).slice(0, 8);
  const ziel = r.pfad || r.ziel || '';
  const grund = r.grund ? ` (${r.grund})` : '';
  return `[${r.status}] ${e.typ} ${kurz} ${e.name || ''}${ziel ? ` -> ${ziel}` : ''}${grund}`;
}

export function berichtSchreiben(datei, bericht) {
  mkdirSync(path.dirname(datei), { recursive: true });
  writeFileSync(datei, `${JSON.stringify(bericht.alsJson(), null, 2)}\n`, { mode: 0o600 });
  return datei;
}
