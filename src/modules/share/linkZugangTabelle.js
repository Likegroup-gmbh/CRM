// Tabelle eines Link-Zugangs (ohne Code): Masterliste oder Casting, nur lesen.
// Die Zeilen kommen bereits gekürzt aus share-view (Name, Profilbild, Profile, Follower, Engagement, Ort, Branchen).
// Profil-Links sind dort schon auf https Instagram/TikTok geprüft; hier noch einmal, bevor ein href entsteht.

import { escapeHtml } from '../../core/format.js';
import { renderTableAvatar } from '../../core/format/tableIdentity.js';
import { formatFollowerShort } from '../creator/creatorProfil.js';
import { formatEngagement } from '../creator-auswahl/castingEngagement.js';

const PROFIL_HOSTS = new Set(['www.instagram.com', 'www.tiktok.com']);
const LINK_ATTR = 'target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer"';
const LEER = '<span class="link-zugang__leer">–</span>';

export const ART_TEXT = { creator_list: 'Masterliste', sourcing: 'Casting' };

/** Nur https-Links auf die beiden Profil-Hosts, sonst null. */
export function sichereProfilUrl(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && PROFIL_HOSTS.has(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

function profilHtml(profil, follower) {
  const zahl = formatFollowerShort(follower);
  const url = sichereProfilUrl(profil?.url);
  const zahlHtml = zahl ? `<span class="link-zugang__zahl">${escapeHtml(zahl)}</span>` : '';
  if (!url) return zahlHtml || LEER;
  return `<a class="link-zugang__profil" href="${escapeHtml(url)}" ${LINK_ATTR}>@${escapeHtml(profil.handle)}</a>${zahlHtml}`;
}

function nameHtml(zeile) {
  const name = zeile.name || 'Creator';
  return `
    <div class="link-zugang__identitaet">
      ${renderTableAvatar({ url: zeile.profilbild, name })}
      <span class="link-zugang__name-text">${escapeHtml(name)}</span>
    </div>`;
}

function textHtml(wert) {
  return wert ? `<span class="link-zugang__text">${escapeHtml(wert)}</span>` : LEER;
}

function zeileHtml(zeile, feedbackHtml) {
  const branchen = (zeile.branchen || []).slice(0, 3);
  return `
    <tr>
      <td class="link-zugang__name">${nameHtml(zeile)}</td>
      <td><div class="link-zugang__plattform">${profilHtml(zeile.instagram, zeile.followerInstagram)}</div></td>
      <td><div class="link-zugang__plattform">${profilHtml(zeile.tiktok, zeile.followerTiktok)}</div></td>
      <td>${textHtml(formatEngagement(zeile.engagement))}</td>
      <td>${textHtml(zeile.ort)}</td>
      <td class="link-zugang__branchen">${branchen.length
    ? `<div class="link-zugang__tags">${branchen.map((b) => `<span class="link-zugang__tag">${escapeHtml(b)}</span>`).join('')}</div>`
    : LEER}</td>
      ${feedbackHtml ? `<td class="link-zugang__feedback">${feedbackHtml(zeile)}</td>` : ''}
    </tr>`;
}

/** Nicht ladbare Profilbilder (abgelaufene CDN-Links) durch das Initial ersetzen. error bubbelt nicht, daher capture. */
export function profilbildFehlerAbfangen(root) {
  root?.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.matches('.link-zugang__identitaet .table-avatar-img')) return;
    const name = img.parentElement.querySelector('.link-zugang__name-text')?.textContent || '';
    img.outerHTML = renderTableAvatar({ name });
  }, true);
}

/**
 * @param {{ art: string, titel: string, beschreibung?: string|null, unternehmen?: string|null, zeilen: object[] }} liste
 * @param {{ feedbackHtml?: (zeile: object) => string }} [optionen] feedbackHtml: Inhalt der Spalte „Kundenfeedback“
 *   (nur der Code-Zugang der Masterliste mit Feedback-Recht; der Link-Zugang ruft ohne Optionen auf).
 */
export function linkZugangTabelleHtml(liste, { feedbackHtml = null } = {}) {
  const zeilen = Array.isArray(liste?.zeilen) ? liste.zeilen : [];
  const anzahl = zeilen.length === 1 ? '1 Creator' : `${zeilen.length} Creator`;
  return `
    <div class="link-zugang__intro">
      ${liste?.beschreibung ? `<p class="link-zugang__beschreibung">${escapeHtml(liste.beschreibung)}</p>` : ''}
      <p class="link-zugang__anzahl">${anzahl}</p>
    </div>
    <div class="link-zugang__tabelle-wrap">
      <table class="link-zugang__tabelle">
        <thead>
          <tr>
            <th class="link-zugang__col-name">Name</th>
            <th class="link-zugang__col-plattform">Instagram</th>
            <th class="link-zugang__col-plattform">TikTok</th>
            <th class="link-zugang__col-engagement">Engagement</th>
            <th class="link-zugang__col-ort">Ort</th>
            <th>Branchen</th>
            ${feedbackHtml ? '<th class="link-zugang__col-feedback">Kundenfeedback</th>' : ''}
          </tr>
        </thead>
        <tbody>
          ${zeilen.length
    ? zeilen.map((zeile) => zeileHtml(zeile, feedbackHtml)).join('')
    : `<tr><td colspan="${feedbackHtml ? 7 : 6}" class="link-zugang__leer-zeile">Diese Liste ist noch leer.</td></tr>`}
        </tbody>
      </table>
    </div>`;
}
