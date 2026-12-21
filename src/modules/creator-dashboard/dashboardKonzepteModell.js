// dashboardKonzepteModell.js
// Kooperation · Konzepte, ohne DOM: Zustände, Felder des Drawers „Konzept einreichen“ (Paper 04 · Konzept
// einreichen) und was „Ansehen“ zeigt. Pflicht wie in der Edge Function: Arbeitstitel, Idee, Hook, Ablauf.

import { KONZEPT_FELD } from '../einladung/konzeptSheet.js';

export const ZUSTAND = Object.freeze({
  eingereicht: { label: 'Eingereicht', klasse: 'is-info' },
  abstimmung: { label: 'In Abstimmung', klasse: 'is-warnung' },
  freigegeben: { label: 'Freigegeben', klasse: 'is-erfolg' },
  abgelehnt: { label: 'Abgelehnt', klasse: 'is-fehler' },
});

export const EINLEITUNG = 'Reiche Ideen für dein Video ein. Das Team stimmt sie mit dem Kunden ab und meldet sich hier.';

const markeFrage = (marke) => `Wie kommt ${marke || 'die Marke'} vor?`;

/** Abschnitte des Drawers. `paar` legt zwei Felder nebeneinander, `hoehe` ist die Mindesthöhe in px. */
export function konzeptAbschnitte(marke) {
  return [
    { titel: '01 · Idee', felder: [
      { name: 'arbeitstitel', label: 'Arbeitstitel', typ: 'text', pflicht: true, max: 200 },
      { name: 'idee', label: 'Worum geht es?', typ: 'textarea', hoehe: 64, pflicht: true },
    ] },
    { titel: '02 · Einstieg / Hook', felder: [
      { name: 'hook', label: 'Hook', typ: 'textarea', hoehe: 64, pflicht: true },
      { name: 'hook_alternative_1', label: 'Hook-Alternative 1', typ: 'textarea', hoehe: 44, platzhalter: 'Ein anderer Einstieg für dasselbe Video' },
      { name: 'hook_alternative_2', label: 'Hook-Alternative 2', typ: 'textarea', hoehe: 44, platzhalter: 'Noch ein Einstieg zur Auswahl' },
    ] },
    { titel: '03 · Ablauf mit CTA', felder: [
      { name: 'ablauf', label: 'Ablauf', typ: 'textarea', hoehe: 84, pflicht: true, platzhalter: 'Was passiert im Video? Wie endet es (CTA)?' },
    ] },
    { titel: '04 · Marke (optional)', felder: [
      { name: 'marke_integration', label: markeFrage(marke), typ: 'text', platzhalter: 'z. B. Voiceover am Ende' },
      { paar: [
        { name: 'eigenes_video_url', label: 'Eigenes Video (optional)', typ: 'url', platzhalter: 'Link zu einem Video von dir' },
        { name: 'referenz_video_url', label: 'Referenzvideo (optional)', typ: 'url', platzhalter: 'Link' },
      ] },
      { name: 'alternative_idee', label: 'Alternative Idee (optional)', typ: 'text', platzhalter: 'Falls die erste nicht passt' },
      { name: 'kooperation_video_id', label: 'Content-Stück (optional)', typ: 'select', platzhalter: 'Content-Stück wählen' },
    ] },
  ];
}

const PFLICHT_MIN = { arbeitstitel: 2, idee: 3, hook: 3, ablauf: 3 };
const URL_MUSTER = /^https?:\/\/\S+\.\S+/i;

export const pflichtErfuellt = (daten) =>
  Object.entries(PFLICHT_MIN).every(([name, min]) => String(daten[name] || '').trim().length >= min);

export function urlFehler(daten) {
  const falsch = ['eigenes_video_url', 'referenz_video_url'].find((n) => daten[n] && !URL_MUSTER.test(daten[n]));
  return falsch ? 'Bitte einen gültigen Link mit https:// eintragen.' : null;
}

/** Felder aus Einreichungen über das Webformular, die der Drawer nicht abfragt. */
const NUR_WEBFORMULAR = {
  eigenes_video_url: 'eigenes_video_relevanz',
  referenz_video_url: 'referenz_aufgreifen',
};

/** „Ansehen“: Abschnitte wie im Drawer, nur gefüllte Felder, Content-Stück als Text. */
export function ansichtAbschnitte(sheet, marke) {
  const eintrag = (f) => {
    if (f.name === 'kooperation_video_id') {
      return sheet.content_stueck ? [{ label: 'Content-Stück', wert: sheet.content_stueck }] : [];
    }
    const zeilen = sheet[f.name] ? [{ label: f.label.replace(' (optional)', ''), wert: sheet[f.name], link: f.typ === 'url' }] : [];
    const extra = NUR_WEBFORMULAR[f.name];
    if (extra && sheet[extra]) zeilen.push({ label: KONZEPT_FELD[extra].label, wert: sheet[extra] });
    return zeilen;
  };
  return konzeptAbschnitte(marke)
    .map((a) => ({
      titel: a.titel.replace(' (optional)', ''),
      felder: a.felder.flatMap((f) => (f.paar ? f.paar.flatMap(eintrag) : eintrag(f))),
    }))
    .filter((a) => a.felder.length);
}
