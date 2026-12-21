// dashboardApi.js
// Schnittstelle des Creator-Dashboards zur Edge Function `creator-dashboard` (ADR 0105).
// Kein Konto: Zugriff über Token + Code und eine Sitzung (30 Tage), die an genau einen
// Dashboard-Zugang gebunden ist. Die Sitzung liegt im localStorage dieses Geräts.

function sitzungKey(token) {
  return `cj24.dashboard.${token}`;
}

export function ladeSitzung(token, jetzt = Date.now()) {
  try {
    const gespeichert = JSON.parse(localStorage.getItem(sitzungKey(token)) || 'null');
    if (!gespeichert?.sitzung) return null;
    if (gespeichert.bis && gespeichert.bis < jetzt) {
      loescheSitzung(token);
      return null;
    }
    return gespeichert;
  } catch {
    return null;
  }
}

export function speichereSitzung(token, { sitzung, name, ablaufSekunden }, jetzt = Date.now()) {
  const daten = { sitzung, name, bis: jetzt + (Number(ablaufSekunden) || 0) * 1000 };
  try {
    localStorage.setItem(sitzungKey(token), JSON.stringify(daten));
  } catch { /* ohne Speicher muss der Code beim Neuladen erneut eingegeben werden */ }
  return daten;
}

export function loescheSitzung(token) {
  try {
    localStorage.removeItem(sitzungKey(token));
  } catch { /* ignore */ }
}

async function lesFehler(error) {
  try {
    if (error?.context && typeof error.context.json === 'function') return await error.context.json();
  } catch { /* ignore */ }
  return null;
}

/**
 * Ruft eine Aktion der Edge Function auf.
 * Rückgabe: { ok, data, fehler, sitzungAbgelaufen, widerrufen, ungueltig, zuVieleVersuche, nichtSichtbar, felder }
 * (felder: Fehlertext je Feld, z. B. beim Speichern von „Meine Daten“)
 */
export async function dashboardAufruf(action, body = {}) {
  const { data, error } = await window.supabase.functions.invoke('creator-dashboard', {
    body: { action, ...body }
  });
  if (!error && data && !data.error) return { ok: true, data };

  const antwort = data?.error ? data : await lesFehler(error);
  return {
    ok: false,
    data: null,
    fehler: antwort?.error || 'Die Verbindung ist fehlgeschlagen. Bitte versuche es erneut.',
    sitzungAbgelaufen: antwort?.sitzungAbgelaufen === true,
    widerrufen: antwort?.widerrufen === true,
    ungueltig: antwort?.ungueltig === true,
    zuVieleVersuche: antwort?.zuVieleVersuche === true,
    nichtSichtbar: antwort?.nichtSichtbar === true,
    felder: antwort?.felder && typeof antwort.felder === 'object' ? antwort.felder : null
  };
}
