// auswertungPane.js
// Tab „Auswertung“ der Produktion. Rendert über den generischen Pane-Lader (renderAuswertungPane),
// bindet danach Ansicht und Ebenen-Umschalter „Linie | Produktion | Gesamte Kampagne“ rechts in der
// Werkzeugleiste. Welche Linie, wählt das Linien-Dropdown; es steht nur auf Ebene Linie da.
// Ansicht, Ebene und Kategorie stehen in der URL (?ansicht=erfassen, ?ebene=linie|kampagne,
// ?kategorie=instagram|tiktok|stories), Standardwerte fehlen dort. ?post= wählt einmalig einen Post.
// Das Team sieht live und erfasst. Der Kunde liest denselben Report (nur bestätigte Posts), ohne Erfassen,
// Abrufen und Freigabe, mit PDF-Export (auswertungRolle.js). Gast und alle anderen sehen den Platzhalter.

import { renderEmptyState } from '../../core/components/EmptyState.js';
import { OVERFLOW_ICON, renderToolbarMenu } from '../../core/components/ToolbarMenu.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { bindSegmentSwitches, renderSegmentSwitch } from '../../core/components/SegmentSwitch.js';
import { effectiveLinie, placeListenSwitch } from '../kampagne/linienScope.js';
import { selectionToSearch } from '../video-browser/videoBrowserSelection.js';
import { FINAL_ID } from '../video-browser/videoBrowserFormat.js';
import { ladeAuswertung, vergiss } from './auswertungDaten.js';
import { baueModell } from './auswertungModell.js';
import { STANDARD_KATEGORIE, kategorieWert } from './auswertungKategorien.js';
import { ANSICHTEN, aktualisiereStand, belebeAnsicht, bindeAnsicht, ersetzeInhalt, neuerZustand, renderAnsicht } from './auswertungAnsicht.js';
import { bindeErfassen } from './auswertungErfassen.js';
import { bindeErfassenHoehe } from './auswertungErfassenHoehe.js';
import { wirdGeloescht } from './auswertungErfassenAktionen.js';
import { bindeAlleAbrufen, renderAlleAbrufen, zeigeAlleAbrufen } from './auswertungAlleAbrufen.js';
import { reportLeer } from './auswertungReport.js';
import { darfAuswertungLesen, darfErfassen, darfKostenSehen, zeigtAuswertung } from './auswertungRolle.js';
import { legeSpiegelungAn } from './auswertungPostsSpeichern.js';
import { mitLivePost } from '../kampagne/kampagneLivePerformance.js';

const EBENEN = [
  { value: 'linie', label: 'Linie' },
  { value: 'produktion', label: 'Produktion' },
  { value: 'kampagne', label: 'Gesamte Kampagne' }
];
const EBENE_ATTR = 'data-auswertung-ebene-seg';
const BODY = '.kampagne-detail-body[data-workflow]';
const TAB = 'auswertung';

// Bis zur echten Report-Freigabe ohne Funktion.
const FREIGABE_HINWEIS = 'Folgt mit der Report-Freigabe';

// Slot rechts in der Werkzeugleiste für den Ebenen-Umschalter, vor der Freigabe
const EBENE_SLOT_ID = 'kampagne-auswertung-ebene';

/** Rechte Seite der Werkzeugleiste: Ebenen-Umschalter (Slot) und, nur im Team, Primär „Für Kunden freigeben“. */
export function renderAuswertungAktion() {
  if (!darfAuswertungLesen()) return '';
  const freigabe = zeigtAuswertung()
    ? `<button type="button" class="mdc-btn" disabled title="${FREIGABE_HINWEIS}">Für Kunden freigeben</button>`
    : '';
  return `<div class="kampagne-tab-slot" id="${EBENE_SLOT_ID}"></div>${freigabe}`;
}

/** Ebenen-Umschalter setzen ('' leert). Ohne Werkzeugleiste (Tests, alte Seiten) im Slot der Tab-Zeile. */
function platziereEbene(html) {
  const eigener = document.getElementById(EBENE_SLOT_ID);
  if (!eigener) return placeListenSwitch(html, 'auswertung-ebene', TAB).slot;
  eigener.innerHTML = html;
  return eigener;
}

/** Teilen als Ghost-Button der Topbar. */
export function renderAuswertungSeitenAktionen() {
  if (!zeigtAuswertung()) return '';
  return renderSeitenButton({ icon: 'teilen', label: 'Teilen', title: FREIGABE_HINWEIS, disabled: true });
}

/** CSV-Export im ⋯-Menü der Topbar; „PDF-Export“ sitzt rechts neben den Filtern der Posts. */
export function renderAuswertungMenu() {
  if (!zeigtAuswertung()) return '';
  const eintrag = (label) => `<button type="button" class="action-item action-disabled" role="menuitem" disabled title="${FREIGABE_HINWEIS}">${label}</button>`;
  return renderToolbarMenu({ toggleIcon: OVERFLOW_ICON, sektion: 'Auswertung', itemsHtml: eintrag('CSV') });
}

/** Mit nur einer Linie ist die Linie die Produktion, dann gibt es die Ebene nicht. */
const ebenenVon = (detail) => EBENEN.filter(e => e.value !== 'linie' || (detail.linien || []).length > 1);

/** Geladen wird je Produktion oder Kampagne; die Linie filtert erst das Modell. */
const datenEbene = (ebene) => (ebene === 'kampagne' ? 'kampagne' : 'produktion');

function zustandAusUrl() {
  const params = new URLSearchParams(window.location.search);
  const ansicht = params.get('ansicht');
  const ebene = params.get('ebene');
  const post = params.get('post');
  return neuerZustand({
    // Erfassen gibt es nur im Team; ein Link mit ?ansicht=erfassen öffnet beim Kunden den Report
    ansicht: zeigtAuswertung() && ANSICHTEN.includes(ansicht) ? ansicht : 'report',
    ebene: EBENEN.some(e => e.value === ebene) ? ebene : 'produktion',
    kategorie: kategorieWert(params.get('kategorie')),
    ziel: post ? { postId: post } : null
  });
}

/**
 * Erfasst wird je Linie oder Produktion, nie über die ganze Kampagne. Fällt die zweite Linie weg
 * (Briefing gelöscht), wird aus Linie die Produktion.
 */
function ordneEbene(detail) {
  const z = detail._auswertung.zustand;
  if (z.ansicht === 'erfassen' && z.ebene === 'kampagne') z.ebene = 'produktion';
  if (!ebenenVon(detail).some(e => e.value === z.ebene)) z.ebene = 'produktion';
}

function syncUrl(zustand) {
  if (!window.history?.replaceState) return;
  const url = new URL(window.location.href);
  if (zustand && zustand.ansicht !== 'report') url.searchParams.set('ansicht', zustand.ansicht);
  else url.searchParams.delete('ansicht');
  if (zustand && zustand.ebene !== 'produktion') url.searchParams.set('ebene', zustand.ebene);
  else url.searchParams.delete('ebene');
  if (zustand && zustand.kategorie !== STANDARD_KATEGORIE) url.searchParams.set('kategorie', zustand.kategorie);
  else url.searchParams.delete('kategorie');
  // ?post= wählt nur beim Öffnen den Eintrag in Erfassen (Sprung von der Kampagnenseite)
  url.searchParams.delete('post');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

function sitzung(detail) {
  if (!detail._auswertung) detail._auswertung = { zustand: zustandAusUrl(), posterCache: new Map(), token: 0 };
  return detail._auswertung;
}

const produktionVon = (detail) => ({ id: detail.produktionId, name: detail.produktion?.name || '', linien: detail.linien || [] });

function rechne(detail) {
  const s = detail._auswertung;
  const sicht = { produktionId: detail.produktionId, linieId: effectiveLinie(detail, 'auswertung') };
  // Ein verworfener Post bleibt weg, auch wenn ein Neuladen ihn vor dem Löschen noch liefert
  const daten = { ...s.daten, posts: (s.daten.posts || []).filter(p => !wirdGeloescht(p.id)) };
  s.modell = baueModell(daten, { ...sicht, ebene: s.zustand.ebene });
  // Zähler am Unterreiter: was Erfassen auf dieser Ebene zeigt (Kampagne erfasst je Produktion)
  const erfassen = s.zustand.ebene === 'linie' ? 'linie' : 'produktion';
  // Dasselbe Objekt behalten: bindeAnsicht hält es über Ebenenwechsel hinweg
  const team = zeigtAuswertung();
  s.kontext = Object.assign(s.kontext || {}, {
    team,
    zeigeKosten: darfKostenSehen(),
    spiegeln: darfErfassen(),
    unterreiter: team,
    offenErfassen: team ? baueModell(daten, { ...sicht, ebene: erfassen }).fortschritt.offen : 0
  });
  // Ohne Posts auf dieser Ebene gibt es nichts neu abzurufen; mit dem ersten Post kommt der Button wieder
  zeigeAlleAbrufen(!reportLeer(s.modell, s.kontext.team));
}

/**
 * Einen Post tauschen, anlegen oder (weg) entfernen, ohne neu zu laden: Modell, Lead und Zähler
 * am Unterreiter ziehen nach, die Stände der Kampagne im Cache verfallen.
 * @returns {boolean} false, wenn die Pane nicht mehr hängt
 */
function aenderePost(detail, post, { weg = false } = {}) {
  detail?.store?.setLivePosts?.(mitLivePost(detail.store.livePosts, post, { weg }));
  const s = detail?._auswertung;
  if (!s?.daten || !s.root?.isConnected) return false;
  const posts = s.daten.posts || [];
  const index = posts.findIndex(p => p.id === post.id);
  let neu;
  if (weg) neu = posts.filter(p => p.id !== post.id);
  else if (index >= 0) neu = posts.map(p => (p.id === post.id ? post : p));
  else neu = [...posts, post];
  s.daten = { ...s.daten, posts: neu };
  vergiss(detail.kampagneId);
  rechne(detail);
  aktualisiereStand(s.root, s.modell, s.zustand, s.kontext);
  return true;
}

/**
 * Posts nach „Alle Videos neu abrufen“ tauschen: ein Rechenlauf, ein Neuzeichnen. In Erfassen bleibt das
 * Formular stehen (sonst gingen getippte Werte verloren), der Report zieht beim Zurückwechseln nach.
 */
function aenderePosts(detail, posts) {
  const store = detail?.store;
  if (store?.setLivePosts) store.setLivePosts(posts.reduce((live, post) => mitLivePost(live, post), store.livePosts));
  vergiss(detail.kampagneId);
  const s = detail?._auswertung;
  if (!s?.daten || !s.root?.isConnected) return;
  const neu = new Map(posts.map(p => [p.id, p]));
  s.daten = { ...s.daten, posts: (s.daten.posts || []).map(p => neu.get(p.id) || p) };
  rechne(detail);
  if (s.zustand.ansicht === 'report') ersetzeInhalt(s.root, s.modell, s.zustand, s.kontext, { posterCache: s.posterCache });
  aktualisiereStand(s.root, s.modell, s.zustand, s.kontext);
}

/** Erfassen hängt seine Listener nur, solange die Ansicht zu sehen ist. */
function bindeErfassenNeu(detail) {
  const s = detail._auswertung;
  s.loeseErfassen?.();
  s.loeseErfassen = null;
  if (!s.root || s.zustand.ansicht !== 'erfassen') return;
  s.loeseErfassen = bindeErfassen(s.root, {
    modell: () => s.modell,
    zustand: s.zustand,
    posterCache: s.posterCache,
    aendere: {
      post: (post) => aenderePost(detail, post),
      weg: (postId) => aenderePost(detail, { id: postId }, { weg: true })
    }
  });
}

function laden(detail) {
  const s = detail._auswertung;
  return ladeAuswertung({ kampagneId: detail.kampagneId, produktion: produktionVon(detail), ebene: datenEbene(s.zustand.ebene) });
}

export async function renderAuswertungPane(detail) {
  if (!darfAuswertungLesen()) {
    return renderEmptyState({ icon: 'info', title: 'Auswertung folgt', text: 'Für diese Produktion liegt noch keine Auswertung vor.' });
  }
  const s = sitzung(detail);
  ordneEbene(detail);
  markiereEbene(detail);
  s.daten = await laden(detail);
  rechne(detail);
  return renderAnsicht(s.modell, s.zustand, s.kontext);
}

/** Außer auf Ebene Linie blendet CSS das Linien-Dropdown aus, es filtert dort nichts. */
function markiereEbene(detail) {
  const body = document.querySelector(BODY);
  const ebene = detail._auswertung?.zustand.ebene;
  if (body && ebene) body.dataset.auswertungEbene = ebene;
}

function setzeEbenenSchalter(detail) {
  const s = detail._auswertung;
  s.loeseEbene?.();
  s.loeseEbene = null;
  if (s.zustand.ansicht !== 'report') { platziereEbene(''); return; }
  // Neben dem Umschalter: „Alle Videos neu abrufen“, wie der Umschalter nur im Report
  const versteckt = reportLeer(s.modell, s.kontext?.team);
  const abrufen = zeigtAuswertung() ? renderAlleAbrufen({ versteckt }) : '';
  const html = renderSegmentSwitch({ id: 'ebene', options: ebenenVon(detail), value: s.zustand.ebene, attr: EBENE_ATTR }) + abrufen;
  const slot = platziereEbene(html);
  if (!slot) return;
  const loeseUmschalter = bindSegmentSwitches(slot, (_id, ebene) => { void setze(detail, { ebene }); }, { attr: EBENE_ATTR });
  const loeseAbrufen = bindeAlleAbrufen(slot, { posts: () => s.modell?.posts || [], nachher: (posts) => aenderePosts(detail, posts) });
  s.loeseEbene = () => { loeseUmschalter(); loeseAbrufen(); };
}

/** Produktion eines Ziels (Post oder Einheit) im aktuellen Modell, null wenn unbekannt. */
function produktionDesZiels(modell, ziel) {
  const post = ziel?.postId && modell?.posts.find(p => p.id === ziel.postId);
  const einheit = modell?.einheitenById.get(post?.einheitId || ziel?.einheitId);
  return einheit?.produktion?.id || null;
}

/**
 * Ansicht oder Ebene wechseln. Erfasst wird je Linie oder Produktion; ein Ziel aus einer anderen
 * Produktion (Ebene Kampagne) öffnet deren Erfassen. Neu geladen wird nur beim Wechsel zwischen
 * Produktion und Kampagne, Linie und Produktion rechnen aus denselben Daten.
 */
async function setze(detail, teil) {
  const s = detail._auswertung;
  if (!s?.root) return;
  if (teil.ansicht === 'erfassen' && !zeigtAuswertung()) return;
  const fremd = teil.ziel && produktionDesZiels(s.modell, teil.ziel);
  if (teil.ansicht === 'erfassen' && fremd && fremd !== detail.produktionId) {
    window.navigateTo(`/produktion/${fremd}?tab=auswertung&ansicht=erfassen`);
    return;
  }
  const vorher = { ...s.zustand };
  Object.assign(s.zustand, teil);
  ordneEbene(detail);
  if (vorher.ansicht === s.zustand.ansicht && vorher.ebene === s.zustand.ebene) {
    if (teil.ziel && s.zustand.ansicht === 'erfassen') {
      ersetzeInhalt(s.root, s.modell, s.zustand, s.kontext, { posterCache: s.posterCache });
      bindeErfassenNeu(detail);
    }
    return;
  }
  syncUrl(s.zustand);
  markiereEbene(detail);
  if (vorher.ansicht !== s.zustand.ansicht) setzeEbenenSchalter(detail);

  const token = ++s.token;
  if (datenEbene(vorher.ebene) !== datenEbene(s.zustand.ebene)) {
    s.root.setAttribute('aria-busy', 'true');
    try {
      s.daten = await laden(detail);
    } catch (error) {
      console.error('Auswertung: Ebene nicht geladen', error);
      window.toastSystem?.show('Die Auswertung konnte nicht geladen werden.', 'error');
      if (token === s.token) { Object.assign(s.zustand, vorher); syncUrl(s.zustand); markiereEbene(detail); setzeEbenenSchalter(detail); }
      return;
    } finally {
      if (token === s.token) s.root?.removeAttribute('aria-busy');
    }
  }
  if (token !== s.token || !s.root?.isConnected) return;
  rechne(detail);
  ersetzeInhalt(s.root, s.modell, s.zustand, s.kontext, { posterCache: s.posterCache });
  aktualisiereStand(s.root, s.modell, s.zustand, s.kontext);
  bindeErfassenNeu(detail);
}

/** Plus an der Zeile: Spiegelung anlegen und in Erfassen öffnen, dort ist sie gleich gewählt. */
async function spiegele(detail, post, plattform, knopf) {
  if (!darfErfassen()) return;
  if (knopf) knopf.disabled = true;
  try {
    const neu = await legeSpiegelungAn(post, plattform);
    if (!aenderePost(detail, neu)) return;
    await setze(detail, { ansicht: 'erfassen', ziel: { postId: neu.id } });
  } catch (error) {
    window.toastSystem?.show(`Spiegelung nicht angelegt: ${error.message}`, 'error');
    if (knopf?.isConnected) knopf.disabled = false;
  }
}

function zumVideoTab(detail, einheit, post) {
  const sel = { kooperationId: einheit.kooperationId, videoId: einheit.videoId, folderId: FINAL_ID, itemId: post.dateiId };
  if (einheit.produktion?.id !== detail.produktionId) {
    window.navigateTo(`/produktion/${einheit.produktion.id}${selectionToSearch('?tab=videos', sel)}`);
    return;
  }
  const search = selectionToSearch(window.location.search, sel);
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${search}${window.location.hash}`);
  detail.switchWorkflowTab('videos');
}

export function mountAuswertungPane(detail, pane) {
  const s = detail._auswertung;
  const root = pane?.querySelector('[data-auswertung]');
  if (!s || !root) return;
  s.root = root;
  markiereEbene(detail);
  setzeEbenenSchalter(detail);
  s.loeseAnsicht = bindeAnsicht(root, {
    modell: () => s.modell,
    zustand: s.zustand,
    kontext: s.kontext,
    posterCache: s.posterCache,
    onAnsicht: (ansicht, ziel) => { void setze(detail, { ansicht, ziel: ziel?.postId || ziel?.einheitId ? ziel : null }); },
    onVideoTab: (einheit, post) => zumVideoTab(detail, einheit, post),
    onKategorie: () => syncUrl(s.zustand),
    onSpiegeln: (post, plattform, knopf) => { void spiegele(detail, post, plattform, knopf); },
    kampagneId: detail.kampagneId
  });
  belebeAnsicht(root, s.modell, { vorher: s.zaehler, posterCache: s.posterCache });
  s.loeseHoehe = bindeErfassenHoehe(root);
  bindeErfassenNeu(detail);
  s.zaehler = null;
  syncUrl(s.zustand);
}

/**
 * Listener und Slot abbauen. Beim Verlassen des Tabs auch Zustand und URL-Parameter weg; sonst
 * (Linienwechsel, Neu-Rendern) bleibt der Zustand und die Zahlen zählen vom alten Stand weiter.
 */
export function unmountAuswertungPane(detail, { verlassen = false } = {}) {
  const s = detail?._auswertung;
  if (!s) return;
  s.token += 1;
  s.loeseAnsicht?.();
  s.loeseEbene?.();
  s.loeseErfassen?.();
  s.loeseHoehe?.();
  s.loeseHoehe = null;
  s.loeseAnsicht = null;
  s.loeseEbene = null;
  s.loeseErfassen = null;
  if (s.root?.isConnected && !verlassen) {
    s.zaehler = new Map([...s.root.querySelectorAll('[data-count]')].map(el => [el.dataset.count, parseFloat(el.dataset.countValue)]));
  }
  s.root = null;
  platziereEbene('');
  if (verlassen) {
    const body = document.querySelector(BODY);
    if (body) delete body.dataset.auswertungEbene;
    syncUrl(null);
    detail._auswertung = null;
  }
}
