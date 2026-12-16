// LinkZugangApp.js
// Link-Zugang ohne Code: /l#<token>. Der Token steht im Fragment, geht also nie an einen Server-Log.
//
// Ablauf:
//  1. Token aus dem Hash lesen (48 Hex-Zeichen), sonst Fehlermeldung
//  2. share-view lesen: nur die Liste, kein JWT, keine Supabase-Sitzung, kein Router
//     → { codeNoetig } (Zugang hat nachträglich einen Code): weiter auf /share/<token>
//  3. Login auf dem Gerät, das die Liste per RLS sieht? → ins Konto (kontoPfad)
//  4. Sonst eine eigenständige Seite mit Kopf und Tabelle. Kein Weg in andere Bereiche der App.

import { CONFIG } from '../../core/ConfigSystem.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { beginAccountLogin, listVisible } from './accountReturn.js';
import { detectAccountSession } from './guestAccountEntry.js';
import { renderMessage } from './guestMessage.js';
import { ART_TEXT, linkZugangTabelleHtml, profilbildFehlerAbfangen } from './linkZugangTabelle.js';

const UNGUELTIG = 'Dieser Link ist ungültig oder wurde widerrufen.';

export function linkTokenAusHash(hash) {
  const match = String(hash || '').match(/^#?([0-9a-f]{48})$/i);
  return match ? match[1].toLowerCase() : null;
}

/**
 * @returns {Promise<{ liste?: object, kontoPfad?: string|null, codeNoetig?: boolean, fehler?: string }>}
 */
export async function ladeLinkListe(token, { fetchImpl = globalThis.fetch, url = CONFIG.SUPABASE.URL, key = CONFIG.SUPABASE.KEY } = {}) {
  let res;
  try {
    res = await fetchImpl(`${url}/functions/v1/share-view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ action: 'read', token }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
    });
  } catch {
    return { fehler: 'Die Liste konnte nicht geladen werden. Bitte später erneut versuchen.' };
  }
  let body = null;
  try {
    body = await res.json();
  } catch { /* kein JSON */ }
  if (!res.ok || !body) return { fehler: body?.error || UNGUELTIG };
  if (body.codeNoetig) return { codeNoetig: true };
  if (!body.liste) return { fehler: UNGUELTIG };
  return { liste: body.liste, kontoPfad: body.kontoPfad || null };
}

/** Kein Referer und kein Index für diese Seite, auch wenn der Server-Header fehlt. */
function setzeMeta() {
  const meta = (name, content) => {
    let el = document.head.querySelector(`meta[name="${name}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute('name', name);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };
  meta('referrer', 'no-referrer');
  meta('robots', 'noindex, nofollow');
}

/** Konto-Login nur, wo es eine Kundenansicht gibt (Casting); die Masterliste hat keine. */
function kontoKnopfHtml(liste, kontoPfad) {
  if (!kontoPfad || liste.art !== 'sourcing') return '';
  return '<button type="button" class="mdc-btn mdc-btn--secondary" data-link-konto>Mit Kundenkonto anmelden</button>';
}

export function linkZugangSeiteHtml(liste, kontoPfad) {
  const sub = [`Geteilte ${ART_TEXT[liste.art] || 'Liste'}`, liste.unternehmen].filter(Boolean).join(' · ');
  return `
    <div class="link-zugang">
      <div class="link-zugang__panel">
        <header class="link-zugang__kopf">
          <img src="/assets/background/Logo-Icon-gray.svg" alt="" class="link-zugang__logo">
          <div class="link-zugang__kopf-text">
            <div class="link-zugang__titelzeile">
              <h1 class="link-zugang__titel">${escapeHtml(liste.titel)}</h1>
              <span class="link-zugang__nur-ansehen">${icon('eye')}Nur ansehen</span>
            </div>
            <p class="link-zugang__sub">${escapeHtml(sub)}</p>
          </div>
          ${kontoKnopfHtml(liste, kontoPfad)}
        </header>
        <main class="link-zugang__inhalt">${linkZugangTabelleHtml(liste)}</main>
      </div>
    </div>`;
}

export async function initLinkZugang(hash = window.location.hash) {
  const loginRoot = document.getElementById('login-root');
  const appRoot = document.getElementById('app-root');
  if (appRoot) appRoot.style.display = 'none';
  if (loginRoot) loginRoot.style.display = '';
  setzeMeta();
  // Ein anderer Link im selben Tab ändert nur den Hash: neu laden statt alte Liste zeigen.
  window.addEventListener('hashchange', () => window.location.reload(), { once: true });

  const token = linkTokenAusHash(hash);
  if (!token) {
    renderMessage(loginRoot, UNGUELTIG, true);
    return;
  }

  renderMessage(loginRoot, 'Liste wird geladen …');
  const res = await ladeLinkListe(token);
  if (res.codeNoetig) {
    window.location.replace(`/share/${token}`);
    return;
  }
  if (res.fehler) {
    renderMessage(loginRoot, res.fehler, true);
    return;
  }

  if (res.kontoPfad && await detectAccountSession() && (await listVisible(window.supabase, res.kontoPfad)) === true) {
    window.location.replace(res.kontoPfad);
    return;
  }

  document.title = `${res.liste.titel} · Geteilt`;
  loginRoot.innerHTML = linkZugangSeiteHtml(res.liste, res.kontoPfad);
  profilbildFehlerAbfangen(loginRoot);
  loginRoot.querySelector('[data-link-konto]')?.addEventListener('click', () => {
    beginAccountLogin({ back: `/l#${token}`, after: 'list' });
    window.location.href = res.kontoPfad;
  });
}
