// Spalten „Vereinbarte Leistung“, Stückzahlen und EK im Tab Verträge der Produktion.
// Alles kommt aus dem Vertrag selbst. Welches Feld zählt, hängt vom Vertragstyp ab:
// Influencer zählt Reels, Feedposts und Storys, UGC und Videograf zählen Videos.
// Wo der Vertrag kein passendes Feld hat, steht ein Strich.
// Der EK ist die Vergütung netto laut Vertrag und nur intern gedacht: ob die Spalte
// überhaupt erscheint, entscheidet der Aufrufer (vertragTabZugriff.js).

import { escapeHtml, formatEuro } from '../../core/format.js';

const LEISTUNG_NACH_TYP = Object.freeze({
  UGC: 'UGC-Kurzvideos',
  'Influencer Kooperation': 'Influencer-Kampagne',
  Videograph: 'Video / Foto',
  Model: 'Model',
  Contracting: 'Contracting'
});

const VIDEOGRAF_LEISTUNG = Object.freeze({
  video: 'Video',
  foto: 'Foto',
  video_foto: 'Video & Foto'
});

const ZAHL_FELDER = Object.freeze({
  'Influencer Kooperation': { reels: 'anzahl_reels', feedposts: 'anzahl_feed_posts', storys: 'anzahl_storys' },
  UGC: { reels: 'anzahl_videos', storys: 'anzahl_storys' },
  Videograph: { reels: 'anzahl_videos' }
});

export const VERTRAG_LEISTUNG_SPALTEN = Object.freeze([
  { id: 'leistung', cls: 'col-leistung', label: 'Vereinbarte Leistung' },
  { id: 'reels', cls: 'col-zahl', label: 'Reels / Videos' },
  { id: 'feedposts', cls: 'col-zahl', label: 'Feedposts' },
  { id: 'storys', cls: 'col-zahl', label: 'Storyslides' }
]);

const EK_SPALTE = Object.freeze({
  id: 'ek',
  cls: 'col-betrag',
  label: 'EK',
  titel: 'Einkaufspreis, nur intern: Vergütung netto laut Vertrag'
});

const hatZahl = (wert) => Number(wert) > 0;

// UGC-Verträge können auch nur Fotos vereinbaren; „Kurzvideos“ wäre dann falsch.
function ugcLeistung(vertrag) {
  const videos = hatZahl(vertrag.anzahl_videos);
  const fotos = hatZahl(vertrag.anzahl_fotos);
  if (videos && fotos) return 'UGC Video & Foto';
  if (fotos) return 'UGC-Fotos';
  return LEISTUNG_NACH_TYP.UGC;
}

export function vertragLeistung(vertrag) {
  if (vertrag?.typ === 'Videograph' && VIDEOGRAF_LEISTUNG[vertrag.content_erstellung_art]) {
    return VIDEOGRAF_LEISTUNG[vertrag.content_erstellung_art];
  }
  if (vertrag?.typ === 'UGC') return ugcLeistung(vertrag);
  return LEISTUNG_NACH_TYP[vertrag?.typ] || vertrag?.typ || '';
}

/** Zahl aus dem Vertrag oder null, wenn der Vertragstyp dieses Feld nicht kennt. */
export function vertragZahl(vertrag, spalte) {
  const feld = ZAHL_FELDER[vertrag?.typ]?.[spalte];
  if (!feld || vertrag[feld] == null) return null;
  const zahl = Number(vertrag[feld]);
  return Number.isFinite(zahl) ? zahl : null;
}

/** Vergütung netto des Vertrags oder null, wenn keine hinterlegt ist. */
export function vertragEk(vertrag) {
  const wert = vertrag?.verguetung_netto;
  if (wert == null || wert === '') return null;
  const zahl = Number(wert);
  return Number.isFinite(zahl) ? zahl : null;
}

const STRICH = '<span class="text-muted">—</span>';

export function leistungSpalten({ ek = false } = {}) {
  return ek ? [...VERTRAG_LEISTUNG_SPALTEN, EK_SPALTE] : VERTRAG_LEISTUNG_SPALTEN;
}

export function leistungKopfHtml({ ek = false } = {}) {
  return leistungSpalten({ ek })
    .map((spalte) => {
      const titel = spalte.titel ? ` title="${escapeHtml(spalte.titel)}"` : '';
      return `<th class="${spalte.cls} col-${spalte.id}"${titel}>${spalte.label}</th>`;
    })
    .join('');
}

function zelleInhalt(vertrag, spalte) {
  if (spalte.id === 'leistung') {
    const leistung = vertragLeistung(vertrag);
    return leistung ? `<span class="tag tag--type">${escapeHtml(leistung)}</span>` : STRICH;
  }
  if (spalte.id === 'ek') {
    const betrag = vertragEk(vertrag);
    return betrag == null ? STRICH : formatEuro(betrag);
  }
  const zahl = vertragZahl(vertrag, spalte.id);
  return zahl == null ? STRICH : String(zahl);
}

export function leistungZellenHtml(vertrag, { ek = false } = {}) {
  return leistungSpalten({ ek })
    .map((spalte) => `<td class="${spalte.cls} col-${spalte.id}">${zelleInhalt(vertrag, spalte)}</td>`)
    .join('');
}
