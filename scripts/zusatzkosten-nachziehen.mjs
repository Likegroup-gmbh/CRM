#!/usr/bin/env node
// scripts/zusatzkosten-nachziehen.mjs
// Nachlauf zu ADR 0100 (Netto gesamt fuer Creatorrechnungen). Setzt EK- und VK-Zusatzkosten
// jeder Kooperation auf die Summe der Zusatzkosten ihrer Rechnungen, Brutto voll, mit
// derselben Rechnung wie der Sync nach dem Speichern (src/core/budget/koopZusatzkosten.js).
// Kooperationen ohne Rechnungs-Zusatzkosten bleiben unberuehrt.
//
// Der Report zeigt je Kooperation die VK-Zusatzkosten alt/neu und je Auftrag die Summe der
// Differenzen: das ist der Betrag, der dem Kunden nachberechnet (oder gutgeschrieben) wird.
//
// Aufruf aus dem Repo-Root:
//   node scripts/zusatzkosten-nachziehen.mjs [--env .env] [--csv report.csv] [--apply]
//
//   ohne --apply  Dry-Run: Report, nichts wird geschrieben
//   --apply       schreibt EK/VK-Zusatzkosten samt USt und Gesamt
//
// Env: SUPABASE_URL (oder VITE_SUPABASE_URL) + SUPABASE_SERVICE_ROLE_KEY.

import { writeFileSync } from 'node:fs';
import { ladeEnv, argumente, supabaseService } from './medienablage/_env.mjs';
import {
  berechneKoopZusatzkosten,
  hatZusatzkosten,
  zusatzAusRechnungen,
} from '../src/core/budget/koopZusatzkosten.js';

const SEITE = 1000;
const PARALLEL = 8;
const KOOP_SELECT = 'id, name, kampagne_id, einkaufspreis_netto, einkaufspreis_zusatzkosten, '
  + 'einkaufspreis_ust, einkaufspreis_gesamt, verkaufspreis_netto, verkaufspreis_zusatzkosten, '
  + 'verkaufspreis_ust, verkaufspreis_gesamt, ksk_selbstzahler, ksk_betrag';
const FELDER = [
  'einkaufspreis_zusatzkosten', 'einkaufspreis_ust', 'einkaufspreis_gesamt',
  'verkaufspreis_zusatzkosten', 'verkaufspreis_ust', 'verkaufspreis_gesamt',
];

const zahl = (v) => parseFloat(v) || 0;
const r2 = (v) => Math.round(v * 100) / 100;
const fmt = (v) => r2(v).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function allePaginiert(query) {
  const rows = [];
  for (let von = 0; ; von += SEITE) {
    const { data, error } = await query().range(von, von + SEITE - 1);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < SEITE) return rows;
  }
}

async function inBloecken(supabase, tabelle, select, ids) {
  const rows = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from(tabelle).select(select).in('id', ids.slice(i, i + 200));
    if (error) throw new Error(`${tabelle}: ${error.message}`);
    rows.push(...data);
  }
  return rows;
}

function nachKoop(rechnungen) {
  const map = new Map();
  for (const r of rechnungen) {
    if (!map.has(r.kooperation_id)) map.set(r.kooperation_id, []);
    map.get(r.kooperation_id).push(r);
  }
  return map;
}

/** USt-Satz der juengsten Rechnung, wie beim Sync nach dem Speichern */
function juengsterUstSatz(rechnungen) {
  const sortiert = [...rechnungen].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  return sortiert[0]?.ust_prozent;
}

function weichtAb(koop, neu) {
  const werte = { ...neu.ek, ...neu.vk };
  return FELDER.some(f => Math.abs(zahl(koop[f]) - werte[f]) >= 0.005);
}

async function ladeKontext(supabase, koops) {
  const kampagnen = await inBloecken(supabase, 'kampagne', 'id, kampagnenname, eigener_name, auftrag_id',
    [...new Set(koops.map(k => k.kampagne_id).filter(Boolean))]);
  const auftraege = await inBloecken(supabase, 'auftrag', 'id, auftragsname, po, unternehmen_id',
    [...new Set(kampagnen.map(k => k.auftrag_id).filter(Boolean))]);
  const unternehmen = await inBloecken(supabase, 'unternehmen', 'id, firmenname',
    [...new Set(auftraege.map(a => a.unternehmen_id).filter(Boolean))]);
  return {
    kampagne: new Map(kampagnen.map(k => [k.id, k])),
    auftrag: new Map(auftraege.map(a => [a.id, a])),
    unternehmen: new Map(unternehmen.map(u => [u.id, u])),
  };
}

function csvZeile(werte) {
  return werte.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';');
}

async function schreibe(supabase, aenderungen) {
  const fehler = [];
  for (let i = 0; i < aenderungen.length; i += PARALLEL) {
    const block = aenderungen.slice(i, i + PARALLEL);
    const ergebnisse = await Promise.all(block.map(({ koop, neu }) => (
      supabase.from('kooperationen').update({ ...neu.ek, ...neu.vk }).eq('id', koop.id)
    )));
    ergebnisse.forEach(({ error }, j) => {
      if (error) fehler.push(`${block[j].koop.id}: ${error.message}`);
    });
  }
  return fehler;
}

const args = argumente();
ladeEnv(typeof args.env === 'string' ? args.env : '.env');
const supabase = supabaseService();
const apply = args.apply === true;

console.log(apply ? 'Schreibt die Zusatzkosten.' : 'Dry-Run, nichts wird geschrieben (--apply zum Schreiben).');

try {
  const rechnungen = await allePaginiert(() => supabase
    .from('rechnung')
    .select('id, kooperation_id, zusatzkosten, zusatzkosten_brutto, ust_prozent, created_at')
    .not('kooperation_id', 'is', null)
    .order('id'));
  const gruppen = nachKoop(rechnungen);
  const mitZusatz = [...gruppen].filter(([, rs]) => hatZusatzkosten(zusatzAusRechnungen(rs)));
  const koops = await inBloecken(supabase, 'kooperationen', KOOP_SELECT, mitZusatz.map(([id]) => id));
  const koopById = new Map(koops.map(k => [k.id, k]));

  const aenderungen = [];
  for (const [koopId, rs] of mitZusatz) {
    const koop = koopById.get(koopId);
    if (!koop) continue;
    const neu = berechneKoopZusatzkosten(koop, zusatzAusRechnungen(rs), juengsterUstSatz(rs));
    if (weichtAb(koop, neu)) aenderungen.push({ koop, neu, rechnungen: rs.length });
  }

  const ctx = await ladeKontext(supabase, aenderungen.map(a => a.koop));
  const zeilen = aenderungen.map(({ koop, neu, rechnungen: anzahl }) => {
    const kampagne = ctx.kampagne.get(koop.kampagne_id);
    const auftrag = ctx.auftrag.get(kampagne?.auftrag_id);
    const vkAlt = zahl(koop.verkaufspreis_zusatzkosten);
    const vkNeu = neu.vk.verkaufspreis_zusatzkosten;
    return {
      unternehmen: ctx.unternehmen.get(auftrag?.unternehmen_id)?.firmenname || '–',
      auftrag: auftrag?.auftragsname || '–',
      po: auftrag?.po || '',
      kooperation: koop.name || koop.id,
      rechnungen: anzahl,
      ek_alt: zahl(koop.einkaufspreis_zusatzkosten),
      ek_neu: neu.ek.einkaufspreis_zusatzkosten,
      vk_alt: vkAlt,
      vk_neu: vkNeu,
      vk_differenz: r2(vkNeu - vkAlt),
      kooperation_id: koop.id,
    };
  }).sort((a, b) => a.unternehmen.localeCompare(b.unternehmen) || a.auftrag.localeCompare(b.auftrag));

  const zusatzGeaendert = zeilen.filter(z => Math.abs(z.ek_neu - z.ek_alt) >= 0.005 || z.vk_differenz !== 0);
  console.log(`\n${rechnungen.length} Rechnungen, ${mitZusatz.length} Kooperationen mit Rechnungs-Zusatzkosten, `
    + `${aenderungen.length} weichen ab: ${zusatzGeaendert.length} bei den Zusatzkosten, `
    + `${aenderungen.length - zusatzGeaendert.length} nur bei USt/Gesamt (Rundung, alte Satz-Drift).`);
  console.table(zusatzGeaendert.map(z => ({
    Unternehmen: z.unternehmen, Auftrag: z.auftrag, Kooperation: z.kooperation,
    'EK alt': fmt(z.ek_alt), 'EK neu': fmt(z.ek_neu),
    'VK alt': fmt(z.vk_alt), 'VK neu': fmt(z.vk_neu), 'VK Diff': fmt(z.vk_differenz),
  })));

  const jeAuftrag = new Map();
  for (const z of zeilen) {
    const key = `${z.unternehmen} | ${z.auftrag}`;
    jeAuftrag.set(key, r2((jeAuftrag.get(key) || 0) + z.vk_differenz));
  }
  console.log('\nVK-Differenz je Auftrag (positiv = nachberechnen):');
  console.table([...jeAuftrag]
    .filter(([, diff]) => diff !== 0)
    .map(([key, diff]) => ({ 'Unternehmen | Auftrag': key, 'VK Diff': fmt(diff) })));

  if (typeof args.csv === 'string') {
    const kopf = Object.keys(zeilen[0] || { leer: '' });
    writeFileSync(args.csv, [csvZeile(kopf), ...zeilen.map(z => csvZeile(kopf.map(k => z[k])))].join('\n'));
    console.log(`CSV: ${args.csv}`);
  }

  if (apply && aenderungen.length) {
    const fehler = await schreibe(supabase, aenderungen);
    console.log(`geschrieben: ${aenderungen.length - fehler.length}, Fehler: ${fehler.length}`);
    for (const f of fehler.slice(0, 10)) console.error(`  ${f}`);
    if (fehler.length) process.exit(1);
  }
} catch (err) {
  console.error(`Abgebrochen: ${err.message}`);
  process.exit(1);
}
