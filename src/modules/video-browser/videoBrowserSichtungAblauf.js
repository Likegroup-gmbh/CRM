// videoBrowserSichtungAblauf.js
// Klicks der Sichtung in der Liste: Annehmen (ein Klick), Zurück an Creator und Rückmeldung
// schreiben (je ein Drawer). Danach lädt der Videos-Tab neu, damit Status und Ordner stimmen.

import { ladeSchleifenInfo, rueckmeldungSenden, sichtungAnnehmen, zurueckAnCreator } from './videoBrowserSichtungAktionen.js';
import { oeffneRueckmeldungDrawer, oeffneZurueckDrawer } from './videoBrowserSichtungDrawer.js';
import { plural } from './videoBrowserFormat.js';

export async function annehmen(vb, button, z) {
  if (!z || button.getAttribute('aria-busy') === 'true') return;
  button.setAttribute('aria-busy', 'true');
  button.disabled = true;
  try {
    const n = await sichtungAnnehmen(z.id);
    if (vb.destroyed) return;
    vb.toast('success', n ? `${plural(n, 'Datei', 'Dateien')} angenommen.` : 'Es lag keine Datei mehr in Sichtung.');
    await vb.reload();
  } catch (err) {
    console.error('Sichtung: Annehmen fehlgeschlagen', err);
    if (!vb.destroyed) vb.toast('error', 'Annehmen hat nicht geklappt.');
    button.removeAttribute('aria-busy');
    button.disabled = false;
  }
}

export function zurueck(vb, z) {
  if (!z?.sichtung?.length) return;
  oeffneZurueckDrawer({
    z,
    dateien: z.sichtung,
    senden: async (gewaehlt, text) => {
      const { zurueck: ok, fehler } = await zurueckAnCreator(z.id, gewaehlt, text);
      if (vb.destroyed) return true;
      if (fehler.length) {
        vb.toast(ok.length ? 'warning' : 'error', `${plural(fehler.length, 'Datei konnte', 'Dateien konnten')} nicht zurückgegeben werden: ${fehler.join(', ')}`);
      } else {
        vb.toast('success', `${plural(ok.length, 'Datei', 'Dateien')} zurück an ${z.koop?.vorname || 'den Creator'}.`);
      }
      if (ok.length) await vb.reload();
      return !fehler.length;
    }
  });
}

export function rueckmeldung(vb, z) {
  if (!z) return;
  oeffneRueckmeldungDrawer({
    z,
    info: ladeSchleifenInfo(z.id, z.koop?.id),
    senden: async (text, ueberarbeitung) => {
      await rueckmeldungSenden(z.id, text, ueberarbeitung);
      if (!vb.destroyed) vb.toast('success', `Rückmeldung an ${z.koop?.vorname || 'den Creator'} gesendet.`);
      return true;
    }
  });
}
