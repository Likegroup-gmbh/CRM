// rohName.js
// Namensvorschau für Rohmaterial im Dashboard („Neuer Name: JuliaLass_Video-2_Kueche_04“).
// Den echten Namen vergibt der Upload (netlify/functions/_shared/dashboard/medienRegeln.js);
// beide müssen gleich rechnen, das prüft CreatorDashboardVideoFront.test.js.

const UMLAUT = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' };

const woerter = (text) => String(text ?? '')
  .replace(/[äöüÄÖÜß]/g, (c) => UMLAUT[c])
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .split(/[^A-Za-z0-9]+/).filter(Boolean)
  .map((w) => w[0].toUpperCase() + w.slice(1));

export const namensTeil = (text) => woerter(text).join('').slice(0, 40);
export const bezeichnungsTeil = (text) => woerter(text).join('-').slice(0, 40);

export function rohName(creator, nummer, bezeichnung, laufnummer) {
  const teile = [namensTeil(creator) || 'Creator', nummer ? `Video-${nummer}` : 'Allgemein'];
  const b = bezeichnungsTeil(bezeichnung);
  if (b) teile.push(b);
  teile.push(String(laufnummer).padStart(2, '0'));
  return teile.join('_');
}

/** @param {{ videoId: string|null, bezeichnung: string|null, laufnummer: number|null }[]} dateien */
export function naechsteLaufnummer(dateien, videoId, bezeichnung) {
  const b = bezeichnungsTeil(bezeichnung);
  const gleich = (dateien || []).filter((d) => (d.videoId || null) === (videoId || null) && bezeichnungsTeil(d.bezeichnung) === b);
  return 1 + gleich.reduce((m, d) => Math.max(m, Number(d.laufnummer) || 0), 0);
}
