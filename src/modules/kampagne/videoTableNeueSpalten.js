// videoTableNeueSpalten.js
// Zell-Renderer der Spalten aus der neuen Kooperationstabelle (ADR 0088 bis 0091).
// Überschreibt im VideoTableRenderer die bisherigen Renderer gleicher ID.

import { renderProduktZelle } from './videoTableProduktZelle.js';
import { renderAnzahlStepper, renderContentFormatInner } from './videoTableFormatZellen.js';
import { renderEkInner, renderExtraKostenEingabe, renderKostenInner } from './videoTableKostenZellen.js';
import { renderKonzeptZelle, renderSkriptZelle } from './videoTableKonzeptSkriptZellen.js';
import { renderUploadFeedbackZelle } from './videoTableUploadFeedbackZelle.js';
import { renderFreigabeZelle } from './videoTableFreigabeZelle.js';
import { liveLinkOptionen, postsDesVideos, renderLivePostsInner } from './videoTablePostCells.js';

const MITTE = 'video-stack-cell video-stack-cell--center';

/** @param {import('./VideoTableRenderer.js').VideoTableRenderer} r */
export function neueSpaltenRenderer(r) {
  return {
    'col-produkt': (c) => r._td(c, 'col-produkt', renderProduktZelle(c), 'cell-centered'),
    'col-content-format': (c) => r._stackTd(c, 'col-content-format', (video) => renderContentFormatInner(c, video), MITTE),
    'col-anzahl-videos': (c) => r._td(c, 'col-anzahl-videos', renderAnzahlStepper(c), 'cell-centered'),
    'col-ek-video': (c) => r._stackTd(c, 'col-ek-video', (video) => renderEkInner(video)),
    'col-vk-video': (c) => r._stackTd(c, 'col-vk-video', (video) => renderKostenInner(c, video)),
    'col-extra-kosten': (c) => r._td(c, 'col-extra-kosten', renderExtraKostenEingabe(c), 'koop-eingabe-cell'),
    'col-idee-strategie': (c) => r._stackTd(c, 'col-idee-strategie', (video) => renderKonzeptZelle(c, video), MITTE),
    'col-skript': (c) => r._stackTd(c, 'col-skript', (video) => renderSkriptZelle(c, video), MITTE),
    'col-upload-feedback': (c) => r._stackTd(c, 'col-upload-feedback', (video) => renderUploadFeedbackZelle(c, video), 'video-stack-cell wide-field'),
    'col-freigabe': (c) => r._stackTd(c, 'col-freigabe', (video) => renderFreigabeZelle(c, video), MITTE),
    'col-link-live': (c) => r._stackTd(c, 'col-link-live', (video) => renderLivePostsInner(postsDesVideos(c.t.store, video.id), c.koop, liveLinkOptionen(video.id)), 'video-stack-cell')
  };
}
