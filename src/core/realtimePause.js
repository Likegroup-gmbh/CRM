// Realtime in versteckten Tabs pausieren. Jeder offene Tab hält sonst Channels, für die die
// Datenbank bei jedem Write pro Abonnent die RLS prüft, auch wenn niemand hinschaut.
// Nach PAUSE_NACH_MS im Hintergrund melden sich alle Teilnehmer ab; beim Zurückkehren
// verbinden sie neu und holen nach, was in der Pause passiert ist.

export const PAUSE_NACH_MS = 2 * 60 * 1000;

const teilnehmer = new Set();
let gebunden = false;
let pauseTimer = null;
let pausiertSeit = null;

function aufrufen(fn, arg) {
  try {
    fn?.(arg);
  } catch (err) {
    console.warn('REALTIME: Pause-Teilnehmer fehlgeschlagen:', err);
  }
}

function pausieren() {
  pauseTimer = null;
  pausiertSeit = Date.now();
  for (const t of [...teilnehmer]) {
    if (t.pausiert) continue;
    t.pausiert = true;
    aufrufen(t.pausieren);
  }
}

function fortsetzen() {
  const seit = pausiertSeit;
  pausiertSeit = null;
  if (seit == null) return;
  for (const t of [...teilnehmer]) {
    if (!t.pausiert) continue;
    t.pausiert = false;
    aufrufen(t.fortsetzen, { pausiertSeit: seit });
  }
}

function onVisibilityChange() {
  if (document.visibilityState === 'hidden') {
    if (!pauseTimer && pausiertSeit == null) pauseTimer = setTimeout(pausieren, PAUSE_NACH_MS);
    return;
  }
  clearTimeout(pauseTimer);
  pauseTimer = null;
  fortsetzen();
}

function binden() {
  if (gebunden || typeof document === 'undefined') return;
  document.addEventListener('visibilitychange', onVisibilityChange);
  gebunden = true;
  if (document.visibilityState === 'hidden') onVisibilityChange();
}

function loesen() {
  if (!gebunden) return;
  document.removeEventListener('visibilitychange', onVisibilityChange);
  gebunden = false;
  clearTimeout(pauseTimer);
  pauseTimer = null;
  pausiertSeit = null;
}

/** true, solange der Tab pausiert ist. Wer sich dann anmeldet, verbindet erst beim Fortsetzen. */
export function realtimePausiert() {
  return pausiertSeit != null;
}

/**
 * Meldet einen Realtime-Teilnehmer an. `fortsetzen({ pausiertSeit })` kommt nur für
 * Teilnehmer, die vorher pausiert wurden (oder sich während der Pause angemeldet haben).
 * Gibt die Abmeldung zurück.
 */
export function beiPause({ pausieren: beimPausieren, fortsetzen: beimFortsetzen }) {
  const t = { pausieren: beimPausieren, fortsetzen: beimFortsetzen, pausiert: realtimePausiert() };
  teilnehmer.add(t);
  binden();
  return () => {
    teilnehmer.delete(t);
    if (teilnehmer.size === 0) loesen();
  };
}

export function __resetRealtimePause() {
  teilnehmer.clear();
  loesen();
}
