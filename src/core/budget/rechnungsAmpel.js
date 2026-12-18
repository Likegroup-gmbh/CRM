// rechnungsAmpel.js
// Farbe je Auftrag fuer die Auftragsdetails-Liste. Grundlage ist der
// Rechnungsstatus je Kooperation (buildKoopRechnungsStatusMap, ADR 0015).
// Grau: keine Kooperation. Rot: Kooperationen, aber noch keine Rechnung.
// Gruen: jede Kooperation ist bezahlt. Orange: mindestens eine Rechnung
// ist gestellt, aber nicht alle Kooperationen sind bezahlt.

import { buildKoopRechnungsStatusMap } from './koopFakturierung.js';

export function berechneRechnungsAmpel({ kooperationen = [], videos = [], rechnungen = [] } = {}) {
  const anzahlKoops = kooperationen.length;
  if (anzahlKoops === 0) {
    return { farbe: 'grau', anzahlKoops: 0, anzahlBezahlt: 0, anzahlOhneRechnung: 0 };
  }

  const statusMap = buildKoopRechnungsStatusMap({ kooperationen, videos, rechnungen });
  let anzahlOhneRechnung = 0;
  let anzahlBezahlt = 0;
  kooperationen.forEach((koop) => {
    const status = statusMap[koop.id];
    if (status == null) anzahlOhneRechnung += 1;
    else if (status === 'Bezahlt') anzahlBezahlt += 1;
  });

  let farbe = 'orange';
  if (anzahlOhneRechnung === anzahlKoops) farbe = 'rot';
  else if (anzahlBezahlt === anzahlKoops) farbe = 'gruen';

  return { farbe, anzahlKoops, anzahlBezahlt, anzahlOhneRechnung };
}

// Jede uebergebene auftragId bekommt einen Eintrag, auch ohne Kooperation (grau).
export function rechnungsAmpelNachAuftrag({
  auftragIds = [],
  kampagnen = [],
  kooperationen = [],
  videos = [],
  rechnungen = [],
} = {}) {
  const auftragByKampagne = new Map(kampagnen.map((kampagne) => [kampagne.id, kampagne.auftrag_id]));
  const koopsByAuftrag = new Map(auftragIds.map((id) => [id, []]));

  kooperationen.forEach((koop) => {
    const auftragId = auftragByKampagne.get(koop.kampagne_id);
    const liste = koopsByAuftrag.get(auftragId);
    if (liste) liste.push(koop);
  });

  const ergebnis = new Map();
  auftragIds.forEach((auftragId) => {
    const koops = koopsByAuftrag.get(auftragId) || [];
    const koopIds = new Set(koops.map((koop) => koop.id));
    ergebnis.set(auftragId, berechneRechnungsAmpel({
      kooperationen: koops,
      videos: videos.filter((video) => koopIds.has(video.kooperation_id)),
      rechnungen: rechnungen.filter((rechnung) => koopIds.has(rechnung.kooperation_id)),
    }));
  });
  return ergebnis;
}
