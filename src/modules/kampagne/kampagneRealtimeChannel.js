// kampagneRealtimeChannel.js
// Ein gemeinsamer Realtime-Channel pro Kampagne fuer Videotabelle und Video-Browser.
//
// Warum: Jeder Wechsel Tabelle/Kanban und jede Navigation hat den Channel samt
// 8 Subscriptions ab- und neu aufgebaut (realtime.subscription: tausende
// Deletes, dazu je Aufbau eine Tabellenpruefung). Hier bleibt der Channel
// ueber kurze Unterbrechungen bestehen:
//  - Listener melden sich an/ab, der Channel lebt per Referenzzaehler.
//  - Nach dem letzten Abmelden wartet er GRACE_MS, bevor er abgebaut wird.
//  - Pro Tabelle ein Event '*' statt je INSERT/UPDATE/DELETE.
//  - Reconnect mit Backoff. Nach Reconnect bekommen die Listener onResync, damit
//    verpasste Events nachgeladen werden (Realtime liefert hoechstens einmal,
//    nichts wird nachgeliefert).
//  - Im Hintergrund-Tab pausiert (realtimePause.js): Channels zu, beim Zurueckkehren
//    neu verbinden und sofort nachholen. Mit onNachholen kommt nur das Delta seit der
//    Pause (eine RPC statt der ganzen Tabelle), sonst wie gehabt onResync.
//  - Zwei Channels (Teile) mit eigenem Reconnect: Ein abgelehntes Abo (z. B.
//    Tabelle fehlt in der Publikation) laesst den ganzen Channel scheitern.
//    Der Medien-Stand ist neu und darf Videos und Kommentare nicht mitreissen.
//  - Ein Resync laedt die ganze Kampagnen-Tabelle (rund 40 Requests). Nach einem
//    Realtime-Aussetzer reconnecten alle Tabs gleichzeitig; ohne Streuung und
//    Mindestabstand ueberrollen die Resyncs die Datenbank und loesen den naechsten
//    Aussetzer aus. Reconnects und Resyncs sind deshalb gestreut und zusammengefasst.
//  - Abonniert wird erst mit Nutzer-Token (realtimeAuth.js), nicht als anon.

import { realtimeAuthAktiv, ensureRealtimeAuth, refreshRealtimeAuth, beiSession } from '../../core/realtimeAuth.js';
import { beiPause, realtimePausiert } from '../../core/realtimePause.js';
import { ladeKampagneAenderungen } from './kampagneAenderungenSeit.js';

export const GRACE_MS = 30000;
export const RECONNECT_BASE_MS = 2000;
export const RECONNECT_MAX_MS = 30000;
// Nur noch der Fehlerpfad (Realtime-Aussetzer trifft alle Tabs zugleich): breit streuen.
export const RESYNC_JITTER_MS = 30000;
export const RESYNC_MIN_GAP_MS = 60000;
// Laengere Pausen laden komplett neu: das Delta waere dann kaum kleiner.
export const NACHHOLEN_MAX_MS = 30 * 60 * 1000;
// Puffer fuer Uhrabweichung zwischen Browser und Datenbank. Doppelte Zeilen sind harmlos.
export const NACHHOLEN_PUFFER_MS = 2 * 60 * 1000;

const registry = new Map();

function notifyResync(entry) {
  for (const listener of [...entry.listeners]) {
    try {
      listener.onResync?.();
    } catch (err) {
      console.warn('REALTIME: onResync fehlgeschlagen:', err);
    }
  }
}

/** Ein Resync je Kampagne, gestreut und mit Mindestabstand zum letzten. */
function planResync(entry) {
  if (entry.resyncTimer) return;
  const frei = entry.lastResyncAt == null ? 0 : entry.lastResyncAt + RESYNC_MIN_GAP_MS - Date.now();
  const delay = Math.max(frei, Math.random() * RESYNC_JITTER_MS);
  entry.resyncTimer = setTimeout(() => {
    entry.resyncTimer = null;
    if (entry.listeners.size === 0) return;
    entry.lastResyncAt = Date.now();
    notifyResync(entry);
  }, delay);
}

function pausieren(entry) {
  clearTimeout(entry.resyncTimer);
  entry.resyncTimer = null;
  entry.pausiert = true;
  disconnect(entry);
}

// Kein Jitter: die Tabs kehren einzeln zurueck, nicht alle im selben Moment.
function fortsetzen(entry, pausiertSeit) {
  entry.pausiert = false;
  if (!istAktiv(entry)) return;
  for (const teil of entry.teile) teil.needsResync = false;
  connect(entry);
  nachholen(entry, pausiertSeit);
}

// Wird der Tab waehrend der RPC wieder versteckt, bleibt `nachholenAb` stehen und das
// naechste Fortsetzen holt ab dem frueheren Zeitpunkt nach.
async function nachholen(entry, pausiertSeit) {
  const seit = Math.min(pausiertSeit, entry.nachholenAb ?? Infinity);
  entry.nachholenAb = seit;
  entry.lastResyncAt = Date.now();
  const mitDelta = [...entry.listeners].some(l => l.onNachholen);
  let aenderungen = null;
  if (mitDelta && Date.now() - seit <= NACHHOLEN_MAX_MS) {
    try {
      aenderungen = await ladeKampagneAenderungen(entry.kampagneId, seit - NACHHOLEN_PUFFER_MS);
    } catch (err) {
      console.warn('REALTIME: Delta nicht geladen, lade komplett neu:', err);
    }
  }
  if (!istAktiv(entry)) return;
  entry.nachholenAb = null;
  for (const listener of [...entry.listeners]) {
    try {
      if (aenderungen && listener.onNachholen) listener.onNachholen(aenderungen);
      else listener.onResync?.();
    } catch (err) {
      console.warn('REALTIME: Nachholen fehlgeschlagen:', err);
    }
  }
}

function dispatch(entry, table, payload) {
  for (const listener of [...entry.listeners]) {
    try {
      listener.onChange?.(table, payload);
    } catch (err) {
      console.warn('REALTIME: Listener-Fehler:', err);
    }
  }
}

function bindKern(channel, kampagneId, route) {
  return channel
    // Videos, Kommentare und Werte eigener Spalten lassen sich nicht nach
    // Kampagne filtern. Die Listener pruefen die Zugehoerigkeit selbst.
    .on('postgres_changes', { event: '*', schema: 'public', table: 'kooperation_videos' }, route('kooperation_videos'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'kooperation_video_comment' }, route('kooperation_video_comment'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'kooperation_video_zeitkommentar' }, route('kooperation_video_zeitkommentar'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'kooperation_still_comment' }, route('kooperation_still_comment'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'custom_column_values' }, route('custom_column_values'))
    // INSERT/UPDATE serverseitig auf die Kampagne filtern: Realtime prueft sonst
    // jede Aenderung aller Kampagnen per RLS pro Subscriber.
    .on('postgres_changes', {
      event: '*', schema: 'public', table: 'kooperationen',
      filter: `kampagne_id=eq.${kampagneId}`
    }, route('kooperationen'))
    // DELETE kann nicht nach Nicht-PK-Spalten filtern und bleibt ungefiltert.
    // Doppelte Zustellung ist harmlos, das Entfernen ist idempotent.
    .on('postgres_changes', {
      event: 'DELETE', schema: 'public', table: 'kooperationen'
    }, route('kooperationen'));
}

// Eine Zeile pro Kooperation, ein Trigger auf den Asset-Tabellen setzt sie:
// neue, geaenderte oder geloeschte Medien (auch aus SharePoint).
function bindMedien(channel, kampagneId, route) {
  return channel.on('postgres_changes', {
    event: '*', schema: 'public', table: 'kooperation_medien_stand',
    filter: `kampagne_id=eq.${kampagneId}`
  }, route('kooperation_medien_stand'));
}

const TEILE = [
  { key: 'kern', name: (id) => `kampagne-koops-videos-${id}`, bind: bindKern },
  { key: 'medien', name: (id) => `kampagne-medien-${id}`, bind: bindMedien }
];

function buildChannel(entry, teil) {
  const { kampagneId } = entry;
  const route = (table) => (payload) => dispatch(entry, table, payload);
  const channel = window.supabase.channel(teil.def.name(kampagneId), {
    config: { broadcast: { self: false } }
  });
  return teil.def.bind(channel, kampagneId, route);
}

function istAktiv(entry) {
  return registry.get(entry.kampagneId) === entry && entry.listeners.size > 0 && !entry.pausiert;
}

function connect(entry) {
  if (entry.pausiert) return;
  for (const teil of entry.teile) connectTeil(entry, teil);
}

function connectTeil(entry, teil) {
  if (teil.channel || teil.authLaeuft || teil.sessionAbmelden || !window.supabase?.channel) return;
  if (!realtimeAuthAktiv()) {
    subscribeTeil(entry, teil);
    return;
  }

  teil.authLaeuft = true;
  const auth = teil.authErneuern ? refreshRealtimeAuth() : ensureRealtimeAuth();
  teil.authErneuern = false;
  auth.then((ok) => {
    teil.authLaeuft = false;
    if (!istAktiv(entry) || teil.channel) return;
    if (ok) {
      subscribeTeil(entry, teil);
      return;
    }
    // Ohne Session (Gast, abgemeldet) kein Abo und kein Retry-Takt: erst die naechste Session
    teil.sessionAbmelden = beiSession(() => {
      teil.sessionAbmelden = null;
      if (istAktiv(entry)) connectTeil(entry, teil);
    });
  });
}

function subscribeTeil(entry, teil) {
  const channel = buildChannel(entry, teil);
  teil.channel = channel;

  channel.subscribe((status, err) => {
    // Status eines bereits ersetzten oder abgebauten Channels ignorieren.
    if (teil.channel !== channel) return;

    if (status === 'SUBSCRIBED') {
      teil.attempt = 0;
      teil.fehlerGemeldet = false;
      if (teil.needsResync) {
        teil.needsResync = false;
        planResync(entry);
      }
      return;
    }

    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
      // Ein abgelehntes Abo scheitert bei jedem Versuch: nur einmal bis zum naechsten Erfolg melden
      if (status === 'CHANNEL_ERROR' && !teil.fehlerGemeldet) {
        teil.fehlerGemeldet = true;
        console.error(`REALTIME: Channel Error (${teil.def.key}):`, err);
      }
      // Als anon abonniert (Token abgelaufen): vor dem naechsten Versuch die Session erneuern
      if (/invalid column for filter/i.test(String(err?.message || err || ''))) teil.authErneuern = true;
      teil.needsResync = true;
      scheduleReconnect(entry, teil);
    }
  });
}

function disconnect(entry) {
  for (const teil of entry.teile) disconnectTeil(teil);
}

function disconnectTeil(teil) {
  clearTimeout(teil.reconnectTimer);
  teil.reconnectTimer = null;
  teil.sessionAbmelden?.();
  teil.sessionAbmelden = null;
  const channel = teil.channel;
  teil.channel = null;
  if (channel) window.supabase?.removeChannel?.(channel);
}

function clearReconnects(entry) {
  for (const teil of entry.teile) {
    clearTimeout(teil.reconnectTimer);
    teil.reconnectTimer = null;
  }
}

function scheduleReconnect(entry, teil) {
  if (teil.reconnectTimer || entry.listeners.size === 0) return;
  // Streuung +-50 %: alle Tabs verlieren die Verbindung im selben Moment
  const basis = Math.min(RECONNECT_BASE_MS * 2 ** teil.attempt, RECONNECT_MAX_MS);
  const delay = basis * (0.5 + Math.random());
  teil.attempt += 1;
  teil.reconnectTimer = setTimeout(() => {
    teil.reconnectTimer = null;
    if (!istAktiv(entry)) return;
    disconnectTeil(teil);
    connectTeil(entry, teil);
  }, delay);
}

function teardown(entry) {
  clearTimeout(entry.graceTimer);
  entry.graceTimer = null;
  clearTimeout(entry.resyncTimer);
  entry.resyncTimer = null;
  disconnect(entry);
  entry.pauseAbmelden?.();
  entry.pauseAbmelden = null;
  if (registry.get(entry.kampagneId) === entry) registry.delete(entry.kampagneId);
}

/**
 * Meldet einen Listener am Kampagnen-Channel an.
 * listener = { onChange(table, payload), onResync(), onNachholen?(aenderungen) }
 * onNachholen bekommt nach einer Pause das Delta aus kampagneAenderungenSeit.js;
 * ohne onNachholen (oder wenn das Delta scheitert) kommt onResync.
 * Gibt eine Funktion zum Abmelden zurueck.
 */
export function acquireKampagneChannel(kampagneId, listener) {
  if (!kampagneId || !listener) return () => {};

  let entry = registry.get(kampagneId);
  if (!entry) {
    entry = {
      kampagneId,
      listeners: new Set(),
      teile: TEILE.map((def) => ({
        def,
        channel: null,
        reconnectTimer: null,
        attempt: 0,
        needsResync: false,
        fehlerGemeldet: false,
        authLaeuft: false,
        authErneuern: false,
        sessionAbmelden: null
      })),
      graceTimer: null,
      resyncTimer: null,
      lastResyncAt: null,
      pausiert: realtimePausiert(),
      pauseAbmelden: null,
      nachholenAb: null
    };
    const neu = entry;
    neu.pauseAbmelden = beiPause({
      pausieren: () => pausieren(neu),
      fortsetzen: ({ pausiertSeit }) => fortsetzen(neu, pausiertSeit)
    });
    registry.set(kampagneId, entry);
  }

  clearTimeout(entry.graceTimer);
  entry.graceTimer = null;
  entry.listeners.add(listener);
  connect(entry);

  let released = false;
  return function release() {
    if (released) return;
    released = true;
    entry.listeners.delete(listener);
    if (entry.listeners.size > 0) return;
    clearReconnects(entry);
    clearTimeout(entry.graceTimer);
    entry.graceTimer = setTimeout(() => teardown(entry), GRACE_MS);
  };
}

// Nur fuer Tests: alles sofort abbauen.
export function __resetKampagneChannels() {
  for (const entry of [...registry.values()]) teardown(entry);
  registry.clear();
}
