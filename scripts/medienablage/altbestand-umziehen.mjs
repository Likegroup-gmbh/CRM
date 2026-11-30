#!/usr/bin/env node
// altbestand-umziehen.mjs
// Altbestand nach SharePoint (ADR 0085): Upload-Spalten, Medien und Dokumente, die noch als
// Dropbox-, OneDrive- oder Storage-Link im CRM stehen. Spalten-Dateien landen in
// <Kooperation>/<Spaltenname>/ wie neue Uploads. Dropbox wird nicht angefasst.
// Standard ist der Trockenlauf; geschrieben wird nur mit --ausfuehren. Beliebig oft startbar.
//
//   node scripts/medienablage/altbestand-umziehen.mjs [--env .env]
//     [--typ spalte,video,story,still,roh,vertrag,vertrag_unterschrieben,rechnung,beleg,auftragsdokument]
//     [--id <uuid>,<uuid>] [--spalte <custom_column_id>] [--limit N]
//     [--links]        Trockenlauf: Dropbox-Links anfragen (Groesse, tote Links)
//     [--ausfuehren]   wirklich umziehen
//     [--parallel N]   N Dateien gleichzeitig (Standard 1)
//     [--bericht <datei>]  Standard: reports/altbestand-umzug/<Zeit>-<trocken|lauf>.json

import path from 'node:path';
import { ladeEnv, argumente, require } from './_env.mjs';
import { createLauf, ALLE_TYPEN } from './altbestand/lauf.mjs';
import { createBericht, berichtSchreiben, zeile } from './altbestand/bericht.mjs';
import { dropboxSucheAusEnv } from './altbestand/dropboxSuche.mjs';

const args = argumente();
ladeEnv(args.env || '.env');

const { serviceClient } = require('../../netlify/functions/_shared/ablage/konfig.js');
const { ablageAusEnv } = require('../../netlify/functions/_shared/ablage/index.js');

const liste = (v) => (typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : null);
const MIB = 1024 * 1024;

async function main() {
  const trocken = !args.ausfuehren;
  const typen = liste(args.typ) || ALLE_TYPEN;
  const unbekannt = typen.filter((t) => !ALLE_TYPEN.includes(t));
  if (unbekannt.length) throw new Error(`Unbekannter Typ: ${unbekannt.join(', ')} (erlaubt: ${ALLE_TYPEN.join(', ')})`);

  const ablage = trocken ? null : ablageAusEnv();
  if (!trocken && !ablage) throw new Error('SharePoint nicht konfiguriert (MS_*, SP_* und SUPABASE_SERVICE_ROLE_KEY in der Env-Datei)');
  const supabase = ablage?.supabase || serviceClient();
  if (!supabase) throw new Error('SUPABASE_URL und SUPABASE_SERVICE_ROLE_KEY fehlen');

  const bericht = createBericht({ trocken });
  const stempel = new Date().toISOString().replace(/[:.]/g, '-');
  const datei = path.resolve(args.bericht || `reports/altbestand-umzug/${stempel}-${trocken ? 'trocken' : 'lauf'}.json`);

  console.log(trocken ? 'TROCKENLAUF (nichts wird geschrieben, --ausfuehren zum Umziehen)' : 'UMZUG nach SharePoint');
  const dropboxSuche = trocken ? null : dropboxSucheAusEnv();
  if (!trocken) console.log(dropboxSuche ? 'Tote Dropbox-Links: Suche ueber die Dropbox-API aktiv' : 'Ohne DROPBOX_*: tote Dropbox-Links bleiben Fehler');
  const { offen, bearbeitet } = await createLauf({ supabase, ablage, dropboxSuche }).lauf({
    trocken,
    links: !!args.links,
    limit: Number(args.limit) || 0,
    parallel: Number(args.parallel) || 1,
    typen,
    ids: liste(args.id),
    spalte: typeof args.spalte === 'string' ? args.spalte : null,
    melden: (e, r) => {
      bericht.eintragen(e, r);
      console.log(zeile(e, r));
      // Zwischenstand sichern: ein Abbruch verliert keinen Report
      if (!trocken && bericht.eintraege.length % 25 === 0) berichtSchreiben(datei, bericht);
    },
  });

  berichtSchreiben(datei, bericht);
  console.log(`\nOffen: ${offen}, bearbeitet: ${bearbeitet}`);
  for (const [typ, z] of Object.entries(bericht.zusammenfassung())) {
    const teile = ['geplant', 'fertig', 'uebersprungen', 'fehler'].filter((k) => z[k]).map((k) => `${k} ${z[k]}`);
    console.log(`  ${typ}: ${teile.join(', ')}${z.bytes ? `, ${(z.bytes / MIB).toFixed(1)} MB` : ''}`);
  }
  const gruende = Object.entries(bericht.gruende());
  if (gruende.length) {
    console.log('Gruende:');
    for (const [g, n] of gruende.sort((a, b) => b[1] - a[1])) console.log(`  ${g}: ${n}`);
  }
  console.log(`Bericht: ${path.relative(process.cwd(), datei)}`);
  if (!trocken && bericht.eintraege.some((x) => x.status === 'fehler')) process.exitCode = 2;
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
