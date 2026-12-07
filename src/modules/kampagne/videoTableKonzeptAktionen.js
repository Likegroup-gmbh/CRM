// videoTableKonzeptAktionen.js
// Konzept- und Skript-Spalte: Konzept freigeben, Videoidee verknüpfen, Skript anlegen.
// "Skript verknüpfen" und der Schalter "Skript freigegeben" laufen über die bestehenden Wege
// (VideoTableEventBinder: link-skript, grid-checkbox skript_freigegeben).

import { setSkriptFreigabe } from '../strategie/service/strategieFreigabe.js';
import { openSkriptCreateDrawer } from '../skripte/SkriptCreateDrawer.js';
import { openLinkVideoideeDrawer } from './LinkVideoideeDrawer.js';
import { ideeVon, kannKonzeptFreigeben } from './videoTableKonzeptSkriptZellen.js';
import { findeVideo, markiereEigeneAenderung, patchVideo } from './videoTableStorePatch.js';

/** Alle Content-Stücke mit dieser Videoidee bekommen den neuen Stand. */
function patchIdee(t, ideeId, patch) {
  for (const list of Object.values(t.videos || {})) {
    for (const video of list || []) {
      if (ideeVon(video)?.id === ideeId) patchVideo(t, video.id, { strategie_item: { ...video.strategie_item, ...patch } });
    }
  }
}

async function konzeptFreigabe(t, input) {
  const ideeId = input.dataset.ideeId;
  const an = input.checked;
  input.disabled = true;
  try {
    const produkt = await setSkriptFreigabe(ideeId, an);
    patchIdee(t, ideeId, { skript_freigabe: an, ...(produkt ? { produkt: { id: produkt.id, name: produkt.name } } : {}) });
    t.refilter();
  } catch (error) {
    console.error('Konzept-Freigabe nicht gespeichert:', error);
    input.checked = !an;
    input.disabled = false;
    window.toastSystem?.show(error.message || 'Konzept-Freigabe konnte nicht gespeichert werden', 'error');
  }
}

function videoideeVerknuepfen(t, btn) {
  const treffer = findeVideo(t, btn.dataset.videoId);
  if (!treffer) return;
  openLinkVideoideeDrawer({
    video: treffer.video,
    kampagneId: t.kampagneId,
    produktionId: t.produktionId || null,
    briefingId: t.briefingId || null,
    kannFreigeben: kannKonzeptFreigeben(),
    onFreigabe: (idee) => {
      patchIdee(t, idee.id, { skript_freigabe: true, ...(idee.produkt ? { produkt: idee.produkt } : {}) });
      t.refilter();
    },
    onDone: (idee) => {
      markiereEigeneAenderung(t, treffer.video.id);
      patchVideo(t, treffer.video.id, {
        strategie_item_id: idee.id,
        strategie_item: {
          id: idee.id,
          beschreibung: idee.beschreibung,
          strategie_id: idee.strategie_id,
          skript_freigabe: idee.skript_freigabe === true,
          produkt: idee.produkt || null
        }
      });
      t.refilter();
    }
  });
}

function skriptAnlegen(t, btn) {
  if (btn.dataset.gesperrt === 'true') {
    window.toastSystem?.show('Erst das Konzept freigeben, dann das Skript anlegen.', 'info');
    return;
  }
  const treffer = findeVideo(t, btn.dataset.videoId);
  const koop = t.kooperationen.find(k => k.id === btn.dataset.kooperationId);
  const idee = ideeVon(treffer?.video);
  const unternehmen = koop?.kampagne?.unternehmen;
  if (!idee || !unternehmen?.id) {
    window.toastSystem?.show('Videoidee oder Unternehmen fehlt', 'error');
    return;
  }
  openSkriptCreateDrawer({
    unternehmen_id: unternehmen.id,
    unternehmenName: unternehmen.firmenname || '',
    konzept_id: idee.strategie_id || null,
    soft: true,
    kampagne_id: t.kampagneId,
    produktion_id: t.produktionId || koop.produktion_id || null,
    briefing_id: koop.briefing_id || null
  });
}

/** @returns {boolean} ob der Klick zur Konzept- oder Skript-Spalte gehörte */
export function konzeptKlick(t, e) {
  const link = e.target.closest('[data-action="link-videoidee"]');
  if (link) {
    e.preventDefault();
    videoideeVerknuepfen(t, link);
    return true;
  }
  const anlegen = e.target.closest('[data-action="skript-anlegen"]');
  if (anlegen) {
    e.preventDefault();
    skriptAnlegen(t, anlegen);
    return true;
  }
  return false;
}

/** @returns {boolean} ob die Änderung der Schalter "Konzept freigegeben" war */
export function konzeptAenderung(t, e) {
  if (e.target.dataset?.action !== 'konzept-freigabe') return false;
  void konzeptFreigabe(t, e.target);
  return true;
}
