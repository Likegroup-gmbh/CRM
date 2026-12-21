// _shared/rechnung-extract.js
// Liky liest eine Creator-Rechnung (PDF, ADR 0016): Tool, Prompt und Normalisierung.
// Zwei Leser: das Anlege-Formular im CRM (rechnung-pdf-background.js) und das Creator-Dashboard
// (dashboard-rechnung.js). Das Dashboard liest zusaetzlich PO-Nummer und ob die Brand genannt ist.

const EXTRACT_TOOL = {
  name: 'rechnung_extract_abgeben',
  description: 'Gibt die aus der Creator-Rechnung erkannten Felder ab.',
  input_schema: {
    type: 'object',
    properties: {
      fields: {
        type: 'object',
        description: 'Feldname -> { value, kind: fact|guess, from }',
        additionalProperties: {
          type: 'object',
          properties: {
            value: {},
            kind: { type: 'string', enum: ['fact', 'guess'] },
            from: { type: 'string' }
          },
          required: ['value']
        }
      },
      creator_hint: {
        type: 'object',
        description: 'Absender der Rechnung (der Creator), nicht der Empfaenger.',
        properties: {
          name: { type: 'string' },
          email: { type: 'string' },
          instagram: { type: 'string' }
        }
      },
      warnungen: {
        type: 'array',
        items: { type: 'string' },
        description: 'Auffaelligkeiten, die ein Mensch pruefen sollte.'
      }
    },
    required: ['fields']
  }
};

// Nur diese Felder duerfen aus der KI-Antwort durch — alles andere wird
// verworfen, damit die Function kein generischer Formular-Schreibkanal wird.
const ERLAUBTE_FELDER = new Set([
  'nettobetrag', 'nettobetrag_steuerfrei', 'ksk_betrag', 'zusatzkosten',
  'ust_prozent', 'ust_ausgewiesen', 'skonto_prozent',
  'gestellt_am', 'zahlungsziel', 'rechnungsnummer', 'waehrung'
]);
const DASHBOARD_FELDER = new Set([...ERLAUBTE_FELDER, 'po_nummer', 'marke_genannt']);

const BETRAG_FELDER = new Set([
  'nettobetrag', 'nettobetrag_steuerfrei', 'ksk_betrag', 'zusatzkosten'
]);
const DATUM_FELDER = new Set(['gestellt_am', 'zahlungsziel']);
const JA_NEIN_FELDER = new Set(['ust_ausgewiesen', 'marke_genannt']);

// "1.234,56" / "1234.56" / "1 234,56 €" -> 1234.56
function parseDeutscheZahl(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  let s = value.trim().replace(/[€$\s]/g, '');
  if (!s) return null;
  const hatKomma = s.includes(',');
  const hatPunkt = s.includes('.');
  if (hatKomma && hatPunkt) {
    // Letztes Trennzeichen ist das Dezimalzeichen
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (hatKomma) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// "31.12.2026" / "2026-12-31" -> "2026-12-31"
function parseDatum(value) {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const de = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (de) return `${de[3]}-${de[2].padStart(2, '0')}-${de[1].padStart(2, '0')}`;
  return null;
}

// Validiert und normalisiert die KI-Felder. Ungueltiges fliegt still raus —
// lieber ein leeres Formularfeld als ein falscher Wert (ADR 0016).
function normalizeExtractFields(fields, erlaubt = ERLAUBTE_FELDER) {
  const out = {};
  if (!fields || typeof fields !== 'object') return out;
  for (const [name, eintrag] of Object.entries(fields)) {
    if (!erlaubt.has(name)) continue;
    if (!eintrag || eintrag.value === null || eintrag.value === undefined) continue;
    const meta = {
      kind: eintrag.kind === 'guess' ? 'guess' : 'fact',
      from: typeof eintrag.from === 'string' ? eintrag.from.slice(0, 200) : null
    };
    if (BETRAG_FELDER.has(name)) {
      const n = parseDeutscheZahl(eintrag.value);
      if (n === null || n < 0) continue; // negative Betraege sind verboten
      out[name] = { value: Math.round(n * 100) / 100, ...meta };
    } else if (DATUM_FELDER.has(name)) {
      const d = parseDatum(eintrag.value);
      if (!d) continue;
      out[name] = { value: d, ...meta };
    } else if (JA_NEIN_FELDER.has(name)) {
      if (typeof eintrag.value !== 'boolean') continue;
      out[name] = { value: eintrag.value, ...meta };
    } else if (name === 'ust_prozent' || name === 'skonto_prozent') {
      const n = parseDeutscheZahl(eintrag.value);
      if (n === null || n < 0 || n > 100) continue;
      out[name] = { value: n, ...meta };
    } else {
      // rechnungsnummer, waehrung, po_nummer
      const s = String(eintrag.value).trim().slice(0, 100);
      if (!s) continue;
      out[name] = { value: s, ...meta };
    }
  }
  return out;
}

const FELDER_TEXT = '# FELDER\n'
  + '- nettobetrag: Netto-Honorar fuer die Leistung (Content/Video), OHNE '
  + 'Zusatzkosten und OHNE eine separat ausgewiesene KSK-Zeile.\n'
  + '- nettobetrag_steuerfrei: nur wenn ein Teil explizit steuerfrei '
  + 'ausgewiesen ist (z.B. Auslandsleistung), sonst weglassen.\n'
  + '- zusatzkosten: separat ausgewiesene Nebenkosten (Reise, Equipment, '
  + 'Musik-Lizenzen). Summe, wenn mehrere Positionen.\n'
  + '- ksk_betrag: nur wenn eine Kuenstlersozialabgabe/KSK-Zeile mit Betrag '
  + 'ausgewiesen ist. Ein reiner Hinweistext ohne Betrag zaehlt nicht.\n'
  + '- ust_ausgewiesen: false wenn keine Umsatzsteuer ausgewiesen ist '
  + '(Kleinunternehmer §19, Reverse Charge), sonst true.\n'
  + '- ust_prozent: Steuersatz in Prozent (z.B. 19, 7), nur wenn USt ausgewiesen.\n'
  + '- skonto_prozent: nur wenn Skonto ausdruecklich genannt ist.\n'
  + '- gestellt_am: Rechnungsdatum.\n'
  + '- zahlungsziel: Faelligkeitsdatum, nur wenn explizit genannt (nicht aus '
  + '"zahlbar in 14 Tagen" ableiten).\n'
  + '- rechnungsnummer: die Rechnungsnummer des Creators.\n'
  + '- waehrung: ISO-Code (EUR, USD, ...).\n';

const REGELN_TEXT = '# REGELN\n'
  + '- kind=fact wenn direkt im Text, kind=guess wenn abgeleitet. '
  + 'from = kurzer Quellverweis (z.B. "Fusszeile", "Positionstabelle").\n'
  + '- Betraege als Zahl mit Punkt als Dezimaltrennzeichen.\n'
  + '- Daten als JJJJ-MM-TT.\n'
  + '- warnungen: Auffaelligkeiten (z.B. Fremdwaehrung, mehrere Rechnungen '
  + 'im PDF, Summe passt nicht zu Positionen, kein Datum erkennbar).\n';

function buildExtractPrompt() {
  const stable = 'Du bist Liky, der KI-Assistent im CRM der Agentur Lightbase. '
    + 'Du liest die Rechnung eines Creators (PDF) und fuellst damit das '
    + 'Rechnungs-Formular vor. Antworte ausschliesslich ueber das Tool '
    + '"rechnung_extract_abgeben". Deutsch. Keine Floskeln.';

  const task = '# AUFTRAG\n'
    + 'Lies die Rechnung und belege die Felder. Nur was im PDF steht oder '
    + 'eindeutig ableitbar ist. Nichts erfinden. Im Zweifel weglassen.\n\n'
    + FELDER_TEXT + '\n'
    + '# CREATOR\n'
    + 'creator_hint: der ABSENDER der Rechnung (der Creator), nicht Lightbase. '
    + 'name wie auf der Rechnung, email und instagram-Handle wenn vorhanden.\n\n'
    + REGELN_TEXT;

  return { stable, task };
}

/** Creator-Dashboard: dieselben Felder plus PO-Nummer und ob die erwartete Brand genannt ist. */
function buildDashboardExtractPrompt({ marke = null } = {}) {
  const stable = 'Du bist Liky, der KI-Assistent der Agentur LikeGroup. '
    + 'Ein Creator laedt seine Rechnung (PDF) im Creator-Dashboard hoch. Du liest die Angaben, '
    + 'der Creator prueft sie danach. Antworte ausschliesslich ueber das Tool '
    + '"rechnung_extract_abgeben". Deutsch. Keine Floskeln.';

  const markeText = marke
    ? `- marke_genannt: true, wenn die Brand "${String(marke).slice(0, 100)}" auf der Rechnung genannt ist `
      + '(auch leicht abweichend geschrieben), sonst false.\n'
    : '';
  const task = '# AUFTRAG\n'
    + 'Lies die Rechnung und belege die Felder. Nur was im PDF steht oder '
    + 'eindeutig ableitbar ist. Nichts erfinden. Im Zweifel weglassen.\n\n'
    + FELDER_TEXT
    + '- po_nummer: PO- oder Auftragsnummer des Kunden, genau wie auf der Rechnung.\n'
    + markeText + '\n'
    + REGELN_TEXT;

  return { stable, task };
}

module.exports = {
  EXTRACT_TOOL,
  ERLAUBTE_FELDER,
  DASHBOARD_FELDER,
  parseDeutscheZahl,
  parseDatum,
  normalizeExtractFields,
  buildExtractPrompt,
  buildDashboardExtractPrompt,
};
