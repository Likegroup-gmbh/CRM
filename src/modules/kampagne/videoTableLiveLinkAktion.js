// videoTableLiveLinkAktion.js
// Live-Link aus der Kooperationstabelle erfassen (ADR 0078): der Link wird ein Post am Content-Stück.
// Instagram-Reels und -Posts sowie TikTok-Videos holen ihre Zahlen sofort (TikTok braucht einen
// Apify-Lauf und dauert länger); YouTube und Stories liefern keine, ihr Post gilt mit dem Link als
// erfasst. Zahlen ergänzt die Auswertung.

import { plattformAusLink } from '../auswertung/auswertungKonfig.js';
import { abrufGrund } from '../auswertung/auswertungQuellen.js';
import { bestaetigePost, legePostAn, rufeLinkAb } from '../auswertung/auswertungPostsSpeichern.js';
import { mitLivePost } from './kampagneLivePerformance.js';
import { liveLinkEingabe, liveLinkHinzufuegenPill } from './videoTablePostCells.js';

function linkFehler(link) {
  if (!/^https?:\/\/\S+$/i.test(link)) return 'Der Link muss mit https:// beginnen.';
  if (!plattformAusLink(link, 'video')) return 'Nur Links von Instagram, TikTok oder YouTube.';
  return null;
}

function uebernimm(t, post) {
  if (t.store?.setLivePosts) t.store.setLivePosts(mitLivePost(t.store.livePosts, post));
}

async function erfasse(t, input) {
  const link = input.value.trim();
  if (!link) return;
  const fehler = linkFehler(link);
  if (fehler) {
    window.toastSystem?.show(fehler, 'warning');
    return;
  }
  input.disabled = true;
  try {
    const plattform = plattformAusLink(link, 'video');
    let post = await legePostAn({ einheitId: `video:${input.dataset.videoId}`, plattform, link });
    if (!abrufGrund(link)) {
      if (plattform === 'tiktok') window.toastSystem?.show('TikTok wird abgerufen, das kann bis zu einer halben Minute dauern.', 'info');
      try {
        post = await rufeLinkAb(post.id);
      } catch (error) {
        console.warn('Zahlen zum Link nicht abgerufen:', error);
        window.toastSystem?.show('Link gespeichert, Zahlen bitte in der Auswertung ergänzen', 'warning');
      }
    } else {
      post = await bestaetigePost(post, {});
    }
    input.value = '';
    uebernimm(t, post);
  } catch (error) {
    console.error('Live-Link nicht gespeichert:', error);
    window.toastSystem?.show(error.message || 'Live-Link konnte nicht gespeichert werden', 'error');
  } finally {
    input.disabled = false;
  }
}

/** @returns {boolean} ob die Änderung ein Live-Link war */
export function liveLinkAenderung(t, e) {
  if (e.target.dataset?.action !== 'live-link') return false;
  void erfasse(t, e.target);
  return true;
}

/** Pill „Link hinzufügen“ wird zur Inline-Eingabe, nur für diesen einen Link. */
export function liveLinkKlick(t, e) {
  const pill = e.target.closest('[data-action="live-link-oeffnen"]');
  const platz = pill?.closest('.live-link-neu');
  if (!platz) return false;
  e.preventDefault();
  platz.innerHTML = liveLinkEingabe(pill.dataset.videoId);
  platz.querySelector('input')?.focus();
  t._rowHeightSync?.schedule();
  return true;
}

function schliesse(input) {
  const platz = input.closest('.live-link-neu');
  if (platz) platz.innerHTML = liveLinkHinzufuegenPill(input.dataset.videoId);
}

/** Leer verlassen oder Escape: zurück zur Pill. Mit Inhalt speichert das change-Event. */
export function liveLinkVerlassen(e) {
  const input = e.target;
  if (input.dataset?.action !== 'live-link' || input.disabled) return false;
  if (e.type === 'keydown' && e.key !== 'Escape') return false;
  if (e.type === 'focusout' && input.value.trim()) return false;
  schliesse(input);
  return true;
}
