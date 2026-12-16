// Tabelle eines Link-Zugangs (ohne Code): Masterliste oder Casting, nur lesen.
// Die Zeilen kommen bereits gekürzt aus share-view (Name, Profile, Follower, Engagement, Ort, Branchen).
// Profil-Links sind dort schon auf https Instagram/TikTok geprüft; hier noch einmal, bevor ein href entsteht.

import { escapeHtml } from '../../core/format.js';
import { formatFollowerShort } from '../creator/creatorProfil.js';
import { formatEngagement } from '../creator-auswahl/castingEngagement.js';

const PROFIL_HOSTS = new Set(['www.instagram.com', 'www.tiktok.com']);
const LINK_ATTR = 'target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer"';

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
  if (!url) return zahl ? `<span class="link-zugang__zahl">${escapeHtml(zahl)}</span>` : '<span class="link-zugang__leer">–</span>';
  return `
    <a class="link-zugang__profil" href="${escapeHtml(url)}" ${LINK_ATTR}>@${escapeHtml(profil.handle)}</a>
    ${zahl ? `<span class="link-zugang__zahl">${escapeHtml(zahl)}</span>` : ''}`;
}

function zeileHtml(zeile) {
  const branchen = (zeile.branchen || []).slice(0, 3);
  return `
    <tr>
      <td class="link-zugang__name">${escapeHtml(zeile.name || 'Creator')}</td>
      <td>${profilHtml(zeile.instagram, zeile.followerInstagram)}</td>
      <td>${profilHtml(zeile.tiktok, zeile.followerTiktok)}</td>
      <td>${escapeHtml(formatEngagement(zeile.engagement) || '–')}</td>
      <td>${escapeHtml(zeile.ort || '–')}</td>
      <td>${branchen.length ? branchen.map((b) => `<span class="link-zugang__tag">${escapeHtml(b)}</span>`).join('') : '–'}</td>
    </tr>`;
}

/** @param {{ art: string, titel: string, beschreibung?: string|null, unternehmen?: string|null, zeilen: object[] }} liste */
export function linkZugangTabelleHtml(liste) {
  const zeilen = Array.isArray(liste?.zeilen) ? liste.zeilen : [];
  const anzahl = zeilen.length === 1 ? '1 Creator' : `${zeilen.length} Creator`;
  return `
    ${liste?.beschreibung ? `<p class="link-zugang__beschreibung">${escapeHtml(liste.beschreibung)}</p>` : ''}
    <p class="link-zugang__anzahl">${anzahl}</p>
    <div class="link-zugang__tabelle-wrap">
      <table class="data-table link-zugang__tabelle">
        <thead>
          <tr><th>Name</th><th>Instagram</th><th>TikTok</th><th>Engagement</th><th>Ort</th><th>Branchen</th></tr>
        </thead>
        <tbody>
          ${zeilen.length
            ? zeilen.map(zeileHtml).join('')
            : '<tr><td colspan="6" class="link-zugang__leer">Diese Liste ist noch leer.</td></tr>'}
        </tbody>
      </table>
    </div>`;
}
