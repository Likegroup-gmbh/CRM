// Stammdaten, die der Creator unter „Meine Daten“ pflegt, und ihre Felder im Änderungsprotokoll.
// Die Spalten je Feld spiegeln private.creator_protokoll_spalten() (Migration 20270204).
// Gebraucht von der Edge Function creator-dashboard, der Seite „Meine Daten“ und dem CRM-Tab.

export type Feld = { key: string; label: string; spalten?: string[]; liste?: boolean };

export const PROTOKOLL_FELDER: Feld[] = [
  { key: 'mail', label: 'E-Mail', spalten: ['mail'] },
  { key: 'telefon', label: 'Telefon', spalten: ['telefonnummer'] },
  {
    key: 'lieferadresse',
    label: 'Lieferadresse',
    spalten: ['lieferadresse_strasse', 'lieferadresse_hausnummer', 'lieferadresse_plz', 'lieferadresse_stadt', 'lieferadresse_land'],
  },
  {
    key: 'rechnungsadresse',
    label: 'Rechnungsadresse',
    spalten: [
      'rechnungsadresse_abweichend', 'rechnungsadresse_strasse', 'rechnungsadresse_hausnummer',
      'rechnungsadresse_plz', 'rechnungsadresse_stadt', 'rechnungsadresse_land',
    ],
  },
  { key: 'geburtsdatum', label: 'Geburtsdatum', spalten: ['geburtsdatum'] },
  { key: 'branchen', label: 'Branchen', liste: true },
  { key: 'kinder', label: 'Kinder', spalten: ['hat_kinder', 'kinder_beschreibung'] },
  { key: 'haustier', label: 'Haustier', spalten: ['hat_haustier', 'haustier_beschreibung'] },
  { key: 'besitz', label: 'Besitz', liste: true },
  { key: 'instagram', label: 'Instagram', spalten: ['instagram'] },
  { key: 'tiktok', label: 'TikTok', spalten: ['tiktok'] },
];

export const STAMMDATEN_SPALTEN: string[] = PROTOKOLL_FELDER.flatMap((f) => f.spalten ?? []);

export const LEER = '—';

type Werte = Record<string, unknown>;

function text(wert: unknown): string {
  return typeof wert === 'string' ? wert.trim() : wert == null ? '' : String(wert);
}

export function datumAnzeige(iso: unknown): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(iso));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}

export function adresseAnzeige(w: Werte, praefix: string): string {
  const strasse = [text(w[`${praefix}_strasse`]), text(w[`${praefix}_hausnummer`])].filter(Boolean).join(' ');
  const ort = [text(w[`${praefix}_plz`]), text(w[`${praefix}_stadt`])].filter(Boolean).join(' ');
  const land = text(w[`${praefix}_land`]);
  const teile = [strasse, ort];
  if (land && land.toLowerCase() !== 'deutschland') teile.push(land);
  return teile.filter(Boolean).join(', ');
}

function jaNein(ja: unknown, beschreibung: unknown): string {
  if (ja === true) return ['Ja', text(beschreibung)].filter(Boolean).join(' · ');
  if (ja === false) return 'Nein';
  return '';
}

// Lesbarer Wert eines Protokollfelds; wert ist das Spaltenobjekt bzw. die Liste [{ id, name }]
export function feldAnzeige(key: string, wert: unknown): string {
  const w = (wert && typeof wert === 'object' ? wert : {}) as Werte;
  let aus = '';
  switch (key) {
    case 'mail': aus = text(w.mail); break;
    case 'telefon': aus = text(w.telefonnummer); break;
    case 'lieferadresse': aus = adresseAnzeige(w, 'lieferadresse'); break;
    case 'rechnungsadresse':
      aus = w.rechnungsadresse_abweichend === true ? adresseAnzeige(w, 'rechnungsadresse') : 'Gleich wie Lieferadresse';
      break;
    case 'geburtsdatum': aus = datumAnzeige(w.geburtsdatum); break;
    case 'kinder': aus = jaNein(w.hat_kinder, w.kinder_beschreibung); break;
    case 'haustier': aus = jaNein(w.hat_haustier, w.haustier_beschreibung); break;
    case 'instagram':
    case 'tiktok': aus = text(w[key]) ? `@${text(w[key])}` : ''; break;
    case 'branchen':
    case 'besitz':
      aus = (Array.isArray(wert) ? wert : []).map((e) => text((e as Werte)?.name)).filter(Boolean).join(', ');
      break;
  }
  return aus || LEER;
}

export function feldLabel(key: string): string {
  return PROTOKOLL_FELDER.find((f) => f.key === key)?.label ?? key;
}
