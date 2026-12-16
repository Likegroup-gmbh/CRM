// Entwurf O4 blendet die Altspalten der Konzept-Tabelle aus (DEFAULT_HIDDEN).
// Zellen-Tests der alten Spalten blenden sie hierüber wieder ein.

export const ALTSPALTEN = [
  'bild',
  'plattform',
  'persona',
  'dauer',
  'umsetzungsvorgabe',
  'kundenadaption',
  'transkript',
  'caption',
  'anmerkung',
  'prio',
  'status',
  'umgesetzt'
];

export const ALTSPALTEN_EIN = ALTSPALTEN.map((key) => `show:fixed:${key}`);
