// dashboardTabs.js
// Je Tab einer Kooperation: Daten laden (Edge Function) und die Seite zeichnen.
// `app` ist die DashboardSitzung (aufruf, basis, nachDateiAktion, neuLaden).

import { renderBriefing } from './dashboardBriefing.js';
import { renderVertrag } from './dashboardVertrag.js';
import { renderVideos } from './dashboardVideos.js';
import { dateiHochladen, dateiOeffnen } from './dashboardDateien.js';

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

export const TAB_SEITEN = { briefing, vertrag, videos };
