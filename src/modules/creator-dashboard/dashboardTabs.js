// dashboardTabs.js
// Je Tab einer Kooperation: Daten laden (Edge Function) und die Seite zeichnen.
// `app` ist die DashboardSitzung (aufruf, basis, nachDateiAktion, neuLaden).

import { renderBriefing } from './dashboardBriefing.js';
import { renderVertrag } from './dashboardVertrag.js';
import { renderKonzepte } from './dashboardKonzepte.js';
import { renderSkripte } from './dashboardSkripte.js';
import { renderVideos } from './dashboardVideos.js';
import { renderInsights } from './dashboardInsights.js';
import { renderRechnungen } from './dashboardRechnungen.js';
import { dateiHochladen, dateiOeffnen } from './dashboardDateien.js';
import { rechnungAblegen, rechnungEinreichen, rechnungLesen } from './dashboardRechnungApi.js';
import { insightsSpeichern, screenshotAblegen } from './dashboardInsightsApi.js';

// Erfolgsmeldung nach dem Einreichen, überlebt das Neuladen der Kooperation einmal
const meldungen = new Map();

const laden = (rahmen) => {
  rahmen.inhalt.innerHTML = '<div class="cdash-laden">Wird geladen …</div>';
};

async function briefing(app, rahmen, koop, onZurueck) {
  return renderBriefing(rahmen, koop, { onZurueck });
}

async function vertrag(app, rahmen, koop, onZurueck) {
  laden(rahmen);
  const daten = await app.aufruf('vertrag', { kooperationId: koop.id });
  if (!daten) return undefined;
  renderVertrag(rahmen, koop, daten.vertrag, {
    onZurueck,
    onDatei: async (datei) => {
      const antwort = app.nachDateiAktion(await dateiOeffnen(app.basis(koop.id), datei));
      if (antwort.ok && datei === 'vertrag' && daten.vertrag?.zustand === 'herunterladen') app.neuLaden();
      return antwort;
    },
    onHochladen: async (file, onProgress) => {
      const antwort = app.nachDateiAktion(await dateiHochladen(app.basis(koop.id), { ziel: 'vertrag', file, onProgress }));
      if (antwort.ok) app.neuLaden();
      return antwort;
    }
  });
  return undefined;
}

async function konzepte(app, rahmen, koop, onZurueck) {
  laden(rahmen);
  const daten = await app.aufruf('konzepte', { kooperationId: koop.id });
  if (!daten) return undefined;
  return renderKonzepte(rahmen, koop, daten, {
    onZurueck,
    senden: async (formData) => {
      const antwort = await app.aktion('konzeptEinreichen', { kooperationId: koop.id, formData });
      return antwort.ok ? antwort.data : { fehler: antwort.fehler };
    },
  });
}

async function skripte(app, rahmen, koop, onZurueck) {
  laden(rahmen);
  const daten = await app.aufruf('skripte', { kooperationId: koop.id });
  if (!daten) return undefined;
  return renderSkripte(rahmen, koop, daten, {
    onZurueck,
    ichName: app.sitzung.name,
    laden: (body) => app.aufruf('skripte', { kooperationId: koop.id, ...body }),
    senden: async (skriptId, body) => {
      const antwort = await app.aktion('skriptRueckfrage', { kooperationId: koop.id, skriptId, ...body });
      return antwort.ok ? antwort.data : { fehler: antwort.fehler };
    },
  });
}

async function videos(app, rahmen, koop, onZurueck) {
  laden(rahmen);
  const daten = await app.aufruf('videos', { kooperationId: koop.id });
  if (!daten) return undefined;
  renderVideos(rahmen, koop, daten, {
    onZurueck,
    hochladen: async (ziel, file, extra, onProgress) => app.nachDateiAktion(
      await dateiHochladen(app.basis(koop.id), { ziel, file, extra, onProgress })
    ),
    onFertig: () => app.neuLaden(),
  });
  return undefined;
}

async function insights(app, rahmen, koop, onZurueck) {
  laden(rahmen);
  const daten = await app.aufruf('insights', { kooperationId: koop.id });
  if (!daten) return undefined;
  const basis = () => app.basis(koop.id);
  return renderInsights(rahmen, koop, daten, {
    onZurueck,
    ablegen: async (videoId, postId, file) => app.nachDateiAktion(await screenshotAblegen(basis(), { videoId, postId, file })),
    speichern: async (body) => {
      const antwort = app.nachDateiAktion(await insightsSpeichern(basis(), body));
      if (!antwort.ok) return { fehler: antwort.fehler };
      app.neuLaden();
      return {};
    },
  });
}

async function rechnungen(app, rahmen, koop, onZurueck) {
  laden(rahmen);
  const daten = await app.aufruf('rechnungen', { kooperationId: koop.id });
  if (!daten) return undefined;
  const meldung = meldungen.get(koop.id) || null;
  meldungen.delete(koop.id);
  const basis = () => app.basis(koop.id);
  renderRechnungen(rahmen, koop, daten, {
    onZurueck,
    meldung,
    ablegen: async (file) => app.nachDateiAktion(await rechnungAblegen(basis(), file)),
    lesen: async (pfad) => app.nachDateiAktion(await rechnungLesen(basis(), pfad)),
    einreichen: async (body) => app.nachDateiAktion(await rechnungEinreichen(basis(), body)),
    onTab: (tab) => rahmen.nav.querySelector(`[data-tab="${tab}"]`)?.click(),
    onEingereicht: (m) => {
      meldungen.set(koop.id, m);
      app.neuLaden();
    },
  });
  return undefined;
}

export const TAB_SEITEN = { briefing, vertrag, konzepte, skripte, videos, insights, rechnungen };
