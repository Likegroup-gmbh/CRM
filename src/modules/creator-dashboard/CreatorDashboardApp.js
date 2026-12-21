// CreatorDashboardApp.js
// Öffentliches Creator-Dashboard ohne Konto: /c/:token (ADR 0105, PRD Creator-Dashboard).
//
// Ablauf:
//  1. Token über die Edge Function `creator-dashboard` auflösen (resolve)
//  2. Sitzung auf diesem Gerät vorhanden? → Übersicht, sonst Einstieg mit Code (verify)
//  3. Übersicht (?creator=<id> wählt bei Managements den Creator)
//  4. Kooperation (?k=<id>&tab=<key>) mit den Tabs, die es für sie gibt (dashboardTabs.js)
//  5. Meine Daten (?seite=daten) über das Menü an der Person, mit Rückfrage bei offenen Änderungen
// Abgelaufene Sitzung → zurück zum Einstieg. Widerrufen oder ungültig → Hinweisseite.

import { dashboardAufruf, ladeSitzung, loescheSitzung } from './dashboardApi.js';
import { renderRahmen, zustandHtml } from './dashboardRahmen.js';
import { renderEinstieg } from './dashboardEinstieg.js';
import { renderUebersicht } from './dashboardUebersicht.js';
import { gueltigerTab, kooperationsNav } from './dashboardKooperationKopf.js';
import { TAB_SEITEN } from './dashboardTabs.js';
import { zeigeMeineDaten } from './dashboardMeineDaten.js';
import { frageVerlassen } from './dashboardVerlassenDialog.js';

function setzeMeta(name, content) {
  let meta = document.querySelector(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = name;
    document.head.appendChild(meta);
  }
  meta.content = content;
}

function setzeNoindex() {
  document.title = 'Creator-Dashboard | LikeBase';
  setzeMeta('robots', 'noindex, nofollow');
  // Links im Briefing führen nach außen, der Token im Pfad darf nicht als Referer mitgehen
  setzeMeta('referrer', 'no-referrer');
}

function zustandSeite(root, { titel, text, iconKey = 'link-slash' }) {
  const rahmen = renderRahmen(root, { mitPerson: false });
  rahmen.inhalt.innerHTML = zustandHtml({ iconKey, titel, text });
}

function gesperrtSeite(root, antwort) {
  if (antwort?.widerrufen) {
    zustandSeite(root, {
      titel: 'Dieser Zugang wurde widerrufen',
      text: 'Bitte wende dich an deinen Ansprechpartner bei LikeGroup, wenn du wieder Zugriff brauchst.'
    });
    return;
  }
  zustandSeite(root, {
    titel: 'Dieser Link ist ungültig',
    text: antwort?.ungueltig
      ? 'Prüfe, ob du den vollständigen Link aus deiner Einladungsmail geöffnet hast.'
      : (antwort?.fehler || 'Der Link konnte nicht geprüft werden. Bitte versuche es später erneut.')
  });
}

function leseOrt() {
  const p = new URLSearchParams(window.location.search);
  return { koopId: p.get('k'), creatorId: p.get('creator'), tab: p.get('tab'), seite: p.get('seite') };
}

function setzeOrt(token, { koopId = null, creatorId = null, tab = null, seite = null } = {}, ersetzen = false) {
  const p = new URLSearchParams();
  if (creatorId) p.set('creator', creatorId);
  if (koopId) p.set('k', koopId);
  if (koopId && tab && tab !== 'briefing') p.set('tab', tab);
  if (!koopId && seite === 'daten') p.set('seite', seite);
  const url = `/c/${token}${p.toString() ? `?${p}` : ''}`;
  history[ersetzen ? 'replaceState' : 'pushState']({}, '', url);
}

export async function initCreatorDashboard(token) {
  const root = document.getElementById('login-root');
  const appRoot = document.getElementById('app-root');
  if (appRoot) appRoot.style.display = 'none';
  if (!root) return;
  root.style.display = '';
  document.body.classList.add('cdash-body');
  setzeNoindex();

  const laden = renderRahmen(root, { mitPerson: false });
  laden.inhalt.innerHTML = '<div class="cdash-laden">Link wird geprüft …</div>';

  const aufgeloest = await dashboardAufruf('resolve', { token });
  if (!aufgeloest.ok) {
    gesperrtSeite(root, aufgeloest);
    return;
  }
  const zugang = aufgeloest.data;
  const app = new DashboardSitzung(root, token, zugang);

  const gespeichert = ladeSitzung(token);
  if (gespeichert) {
    app.start(gespeichert);
    return;
  }
  app.einstieg();
}

class DashboardSitzung {
  constructor(root, token, zugang) {
    this.root = root;
    this.token = token;
    this.zugang = zugang;
    this.sitzung = null;
    this.tab = 'laufend';
    this.uebersicht = null;
    this.aufraeumen = () => {};
    this.waechter = null;
    window.addEventListener('popstate', () => this.beiVerlauf());
  }

  /** Browser-Zurück auf „Meine Daten“ mit offenen Änderungen: Seite halten, erst fragen. */
  async beiVerlauf() {
    if (!this.sitzung) return;
    if (this.waechter?.hatAenderungen()) {
      history.pushState({}, '', this.waechter.url);
      if (await this.darfVerlassen()) history.back();
      return;
    }
    this.zeige();
  }

  /** true, wenn keine ungespeicherten Änderungen im Weg sind (verworfen oder gespeichert). */
  async darfVerlassen() {
    const seite = this.waechter;
    if (!seite?.hatAenderungen()) return true;
    const wahl = await frageVerlassen();
    const frei = wahl === 'verwerfen' || (wahl === 'speichern' && await seite.speichern());
    if (frei) this.waechter = null;
    return frei;
  }

  async gehe(ort) {
    if (!(await this.darfVerlassen())) return;
    setzeOrt(this.token, ort);
    this.zeige();
  }

  einstieg() {
    this.abraeumen();
    this.sitzung = null;
    const rahmen = renderRahmen(this.root, { mitPerson: false });
    renderEinstieg(rahmen.inhalt, this.token, this.zugang, (daten) => this.start(daten), (antwort) => gesperrtSeite(this.root, antwort));
  }

  start(sitzung) {
    this.sitzung = sitzung;
    this.zeige();
  }

  async aufruf(action, body = {}) {
    const antwort = await dashboardAufruf(action, { token: this.token, sitzung: this.sitzung.sitzung, ...body });
    if (antwort.ok) return antwort.data;
    this.nachFehler(antwort);
    return null;
  }

  /** Wie aufruf, aber ein gewöhnlicher Fehler bleibt bei der Stelle, die ihn anzeigt (z. B. unter einem Formular). */
  async aktion(action, body = {}) {
    const antwort = await dashboardAufruf(action, { token: this.token, sitzung: this.sitzung.sitzung, ...body });
    if (antwort.sitzungAbgelaufen || antwort.widerrufen || antwort.ungueltig || antwort.nichtSichtbar) this.nachFehler(antwort);
    return antwort;
  }

  nachFehler(antwort) {
    if (antwort.sitzungAbgelaufen) {
      loescheSitzung(this.token);
      this.einstieg();
    } else if (antwort.widerrufen || antwort.ungueltig) {
      loescheSitzung(this.token);
      this.abraeumen();
      gesperrtSeite(this.root, antwort);
    } else if (antwort.nichtSichtbar) {
      setzeOrt(this.token, { creatorId: leseOrt().creatorId }, true);
      this.zeige();
    } else {
      this.fehler(antwort.fehler);
    }
  }

  fehler(text) {
    const rahmen = this.rahmen();
    rahmen.inhalt.innerHTML = zustandHtml({ iconKey: 'exclamation-triangle', titel: 'Das hat nicht geklappt', text });
  }

  abraeumen() {
    this.aufraeumen();
    this.aufraeumen = () => {};
  }

  rahmen(nav = '') {
    this.abraeumen();
    const creator = this.uebersicht?.creator || [];
    const aktiv = creator.find((c) => c.id === this.uebersicht?.aktiverCreator);
    const zustand = {
      art: this.zugang.art,
      name: this.sitzung.name,
      creator,
      creatorId: aktiv?.id || null,
      datenLabel: this.zugang.art === 'management' ? (aktiv ? `Daten von ${aktiv.name}` : 'Creator-Daten') : 'Meine Daten'
    };
    const rahmen = renderRahmen(this.root, { nav, zustand });
    rahmen.abmelden?.addEventListener('click', async () => {
      if (!(await this.darfVerlassen())) return;
      loescheSitzung(this.token);
      setzeOrt(this.token, {}, true);
      this.einstieg();
    });
    rahmen.creatorKnoepfe.forEach((b) => b.addEventListener('click', async () => {
      if (!(await this.darfVerlassen())) return;
      setzeOrt(this.token, { creatorId: b.dataset.creator, seite: leseOrt().seite });
      this.uebersicht = null;
      this.zeige();
    }));
    rahmen.meineDaten?.addEventListener('click', () => {
      const { koopId, seite, creatorId } = leseOrt();
      if (!koopId && seite === 'daten') return;
      this.koop = null;
      this.gehe({ creatorId, seite: 'daten' });
    });
    return rahmen;
  }

  async zeige() {
    const { koopId, seite } = leseOrt();
    if (koopId) await this.zeigeKooperation(koopId);
    else if (seite === 'daten') await this.zeigeMeineDaten();
    else await this.zeigeUebersicht();
  }

  async zeigeMeineDaten() {
    const { creatorId } = leseOrt();
    if (!this.uebersicht || (creatorId && this.uebersicht.aktiverCreator !== creatorId)) {
      const uebersicht = await this.aufruf('uebersicht', { creatorId });
      if (!uebersicht) return;
      this.uebersicht = uebersicht;
    }
    const daten = await this.aufruf('meineDaten', { creatorId: this.uebersicht.aktiverCreator });
    if (!daten) return;
    const anzahl = (this.uebersicht.kooperationen || []).length;
    const rahmen = this.rahmen(`<button type="button" class="cdash-nav__tab" data-zu-kooperationen>Kooperationen <span class="cdash-tabs__zahl">${anzahl}</span></button>`);
    const zuKooperationen = () => this.gehe({ creatorId });
    rahmen.nav.querySelector('[data-zu-kooperationen]').addEventListener('click', zuKooperationen);
    const seite = zeigeMeineDaten(rahmen.inhalt, daten, {
      speichern: (nutzlast) => this.aktion('meineDatenSpeichern', nutzlast),
      onZurueck: zuKooperationen
    });
    const beimSchliessen = (e) => {
      if (!seite.hatAenderungen()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', beimSchliessen);
    this.waechter = { ...seite, url: window.location.href };
    this.aufraeumen = () => {
      seite.aufraeumen();
      window.removeEventListener('beforeunload', beimSchliessen);
      this.waechter = null;
    };
    window.scrollTo(0, 0);
  }

  async zeigeUebersicht() {
    const { creatorId } = leseOrt();
    const daten = await this.aufruf('uebersicht', { creatorId });
    if (!daten) return;
    this.uebersicht = daten;
    this.zeichneUebersicht();
    window.scrollTo(0, 0);
  }

  zeichneUebersicht() {
    const daten = this.uebersicht;
    const anzahl = (daten.kooperationen || []).length;
    const rahmen = this.rahmen(`<span class="cdash-nav__tab is-aktiv">Kooperationen <span class="cdash-tabs__zahl">${anzahl}</span></span>`);
    renderUebersicht(rahmen.inhalt, daten, {
      tab: this.tab,
      onTab: (tab) => { this.tab = tab; this.zeichneUebersicht(); },
      onOeffnen: (koopId) => {
        setzeOrt(this.token, { creatorId: leseOrt().creatorId, koopId });
        this.zeige();
      }
    });
  }

  /** Sitzung und Kooperation für die Netlify-Functions (Upload, Download). */
  basis(kooperationId) {
    return { token: this.token, sitzung: this.sitzung.sitzung, kooperationId };
  }

  /** Antwort einer Datei-Aktion: abgelaufene Sitzung oder gesperrter Zugang wie bei der Edge Function. */
  nachDateiAktion(antwort) {
    if (antwort.ok) return antwort;
    if (antwort.code === 'sitzung_abgelaufen') {
      loescheSitzung(this.token);
      this.einstieg();
    } else if (antwort.code === 'widerrufen' || antwort.code === 'ungueltig') {
      loescheSitzung(this.token);
      gesperrtSeite(this.root, { [antwort.code]: true });
    } else if (antwort.code === 'nicht_sichtbar') {
      setzeOrt(this.token, { creatorId: leseOrt().creatorId }, true);
      this.zeige();
    }
    return antwort;
  }

  /** Nach einer Änderung (Upload): Kopf und Zähler neu laden, Tab und Scrollposition bleiben. */
  neuLaden() {
    this.koop = null;
    const y = window.scrollY;
    this.zeige().then(() => window.scrollTo(0, y));
  }

  async zeigeKooperation(koopId) {
    const { tab, creatorId } = leseOrt();
    if (this.koop?.id !== koopId) {
      const koop = await this.aufruf('kooperation', { kooperationId: koopId });
      if (!koop) return;
      this.koop = koop;
    }
    const koop = this.koop;
    const aktiv = gueltigerTab(koop.tabs, tab);
    const rahmen = this.rahmen(kooperationsNav(koop.tabs, aktiv));
    rahmen.nav.querySelectorAll('[data-tab]').forEach((knopf) => knopf.addEventListener('click', () => {
      setzeOrt(this.token, { creatorId, koopId, tab: knopf.dataset.tab });
      this.zeige();
    }));
    const onZurueck = () => {
      this.koop = null;
      setzeOrt(this.token, { creatorId });
      this.zeige();
    };
    window.scrollTo(0, 0);
    const aufraeumen = await TAB_SEITEN[aktiv](this, rahmen, koop, onZurueck);
    if (typeof aufraeumen === 'function') this.aufraeumen = aufraeumen;
  }
}
