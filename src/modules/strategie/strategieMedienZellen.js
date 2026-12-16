// strategieMedienZellen.js
// Bild- und Plattform-Zelle der Konzept-Tabelle. Seit Entwurf O4 standardmäßig
// ausgeblendet, über „Spalten“ weiter einblendbar.

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';

/** Klartext zu verarbeitung_step fuer die Fortschrittsanzeige in der Zeile. */
export const VERARBEITUNG_LABELS = {
  browser: 'Browser startet...',
  screenshot: 'Screenshot...',
  navigation: 'Seite laden...',
  captions: 'Untertitel...',
  download: 'Video laden...',
  whisper: 'Transkription...',
  description: 'Beschreibung...',
  adaption: 'Kundenadaption...',
  done: 'Fertig'
};

export function getPlatformIcon(platform) {
  // Nur das Icon der gewuenschten Plattform bauen, sonst meldet das IconSystem
  // bei jedem Aufruf die uebrigen (z. B. das fehlende youtube-Icon).
  if (!['youtube', 'tiktok', 'instagram'].includes(platform)) return '';
  return icon(platform, { className: 'icon-20' });
}

/**
 * Bild-Zelle: Screenshot, Ideen-Platzhalter oder der Stand der Verarbeitung.
 * Der Screenshot wird noch vor dem Transkript geschrieben, deshalb kann hier
 * schon das Bild stehen, waehrend Whisper laeuft.
 */
export function renderBildCell(item) {
  const isIdea = !item.video_link;
  const status = item.verarbeitung_status;
  const laeuft = status === 'processing' || status === 'pending';

  const bild = isIdea
    ? `<div class="idea-placeholder">${icon('videoidee')}<span>Idee</span></div>`
    : item.screenshot_url
      ? `<img src="${escapeAttr(item.screenshot_url)}" alt="Screenshot" class="strategie-screenshot" onclick="window.open('${escapeAttr(item.screenshot_url)}', '_blank')">`
      : `<div class="strategie-screenshot-placeholder"><span>${laeuft ? 'Lädt...' : 'Kein Bild'}</span></div>`;

  if (laeuft) {
    const label = status === 'pending'
      ? 'In der Warteschlange'
      : (VERARBEITUNG_LABELS[item.verarbeitung_step] || 'Verarbeitung läuft...');
    return `
      <td class="col-bild">
        ${bild}
        <div class="verarbeitung-status verarbeitung-status--laeuft">
          <svg class="mdc-spinner" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50" width="12" height="12">
            <circle class="mdc-spinner-path" cx="25" cy="25" r="20" fill="none" stroke-width="5"/>
          </svg>
          <span>${escapeHtml(label)}</span>
        </div>
      </td>
    `;
  }

  if (status === 'error') {
    const fehler = item.verarbeitung_fehler || 'Unbekannter Fehler';
    return `
      <td class="col-bild">
        ${bild}
        <div class="verarbeitung-status verarbeitung-status--fehler" title="${escapeAttr(fehler)}">
          <span>Verarbeitung fehlgeschlagen</span>
          <span class="verarbeitung-fehler-text">${escapeHtml(fehler)}</span>
        </div>
      </td>
    `;
  }

  if (status === 'done' && item.verarbeitung_fehler) {
    return `
      <td class="col-bild">
        ${bild}
        <div class="verarbeitung-status verarbeitung-status--hinweis">${escapeHtml(item.verarbeitung_fehler)}</div>
      </td>
    `;
  }

  return `<td class="col-bild">${bild}</td>`;
}

export function renderPlatformCell(item) {
  const platformIcon = getPlatformIcon(item.plattform);
  if (item.video_link) {
    const mark = platformIcon || icon('external-link', { className: 'icon-20' });
    return `
      <td class="col-plattform u-text-center">
        <a href="${escapeAttr(item.video_link)}" target="_blank" rel="noopener noreferrer"
           class="strategie-platform-link" title="${escapeAttr(item.video_link)}">${mark}</a>
      </td>
    `;
  }

  if (platformIcon) {
    return `<td class="col-plattform u-text-center">${platformIcon}</td>`;
  }

  return `<td class="col-plattform u-text-center"><span class="strategie-cell-muted">-</span></td>`;
}
