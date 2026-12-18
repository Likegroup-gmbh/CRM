// Gemeinsame Fakes der Creator-Anfrage-Tests: In-Memory-Supabase mit eq/in-Filtern,
// den Joins, die Server und Browser lesen, und gezielt einschaltbaren Fehlern.

const byId = (rows, id) => rows.find((row) => row.id === id) || null;

/** Joins wie in den select-Strings von kontext.ts und creator-anfrage-seite.js. */
function expand(db, table, row) {
  const t = db.tables;
  if (table === 'creator_auswahl') {
    return {
      ...row,
      marke: row.marke_id ? { markenname: byId(t.marke, row.marke_id)?.markenname } : null,
      unternehmen: row.unternehmen_id ? { firmenname: byId(t.unternehmen, row.unternehmen_id)?.firmenname } : null,
    };
  }
  if (table === 'creator_anfrage') {
    const management = byId(t.management, row.management_id);
    const person = byId(t.ansprechpartner, row.ansprechpartner_id);
    return {
      ...row,
      management: management ? { firmenname: management.firmenname } : null,
      ansprechpartner: person ? { vorname: person.vorname, nachname: person.nachname } : null,
      casting: byId(t.creator_auswahl, row.creator_auswahl_id),
    };
  }
  if (table === 'creator_anfrage_eintrag') {
    const anfrage = byId(t.creator_anfrage, row.anfrage_id);
    const item = byId(t.creator_auswahl_items, row.item_id);
    const creator = item?.creator_id ? byId(t.creator, item.creator_id) : null;
    return {
      ...row,
      anfrage: anfrage ? expand(db, 'creator_anfrage', anfrage) : null,
      item: item ? { ...item, creator: creator ? { vorname: creator.vorname, nachname: creator.nachname } : null } : null,
    };
  }
  return row;
}

function query(db, table) {
  const filters = [];
  let op = 'select';
  let payload = null;
  let returning = false;

  const run = async (single) => {
    const fail = db.fail[`${table}.${op}`];
    if (fail) return { data: null, error: { message: typeof fail === 'string' ? fail : `${op} fehlgeschlagen` } };
    const rows = (db.tables[table] ||= []);
    const match = (row) => filters.every((f) => f(row));
    let data;
    if (op === 'insert') {
      const list = (Array.isArray(payload) ? payload : [payload]).map((row) => ({
        id: `${table}-${++db.seq}`,
        created_at: new Date(Date.UTC(2026, 10, 1, 0, 0, db.seq)).toISOString(),
        ...row,
      }));
      rows.push(...list);
      data = returning ? list : null;
    } else if (op === 'update') {
      const hit = rows.filter(match);
      hit.forEach((row) => Object.assign(row, payload));
      data = hit;
    } else if (op === 'delete') {
      data = rows.filter(match);
      db.tables[table] = rows.filter((row) => !match(row));
    } else {
      data = rows.filter(match).map((row) => expand(db, table, row));
    }
    db.log.push({ table, op, payload, count: Array.isArray(data) ? data.length : 0 });
    if (single) data = Array.isArray(data) ? data[0] || null : data;
    if (single === 'single' && !data) return { data: null, error: { message: 'keine Zeile' } };
    return { data, error: null };
  };

  const b = {
    select() { if (op !== 'select') returning = true; return b; },
    eq(col, value) { filters.push((row) => row[col] === value); return b; },
    in(col, values) { filters.push((row) => values.includes(row[col])); return b; },
    order() { return b; },
    insert(rows) { op = 'insert'; payload = rows; return b; },
    update(values) { op = 'update'; payload = values; return b; },
    delete() { op = 'delete'; return b; },
    maybeSingle() { return run('maybe'); },
    single() { return run('single'); },
    then(resolve, reject) { return run(null).then(resolve, reject); },
  };
  return b;
}

/** Casting mit vier Einträgen: Creator mit Mail, zwei Creator beim selben Management, einer ohne Mail. */
export function makeDb(overrides = {}) {
  const db = {
    seq: 0,
    log: [],
    fail: {},
    tables: {
      creator_auswahl: [{ id: 'cast-1', name: 'Sommer', briefing_id: null, marke_id: 'marke-1', unternehmen_id: 'u-1' }],
      marke: [{ id: 'marke-1', markenname: 'Forgeworks' }],
      unternehmen: [{ id: 'u-1', firmenname: 'Forge GmbH' }],
      creator: [
        { id: 'c-anna', vorname: 'Anna', nachname: 'Berg', mail: 'anna@creator.test' },
        { id: 'c-ben', vorname: 'Ben', nachname: 'Kurz', mail: 'ben@creator.test' },
        { id: 'c-cem', vorname: 'Cem', nachname: 'Yilmaz', mail: null },
        { id: 'c-dora', vorname: 'Dora', nachname: 'Lang', mail: null },
      ],
      creator_management: [
        { creator_id: 'c-ben', management_id: 'm-1', ist_aktiv: true, created_at: '2026-01-01' },
        { creator_id: 'c-cem', management_id: 'm-1', ist_aktiv: true, created_at: '2026-01-02' },
      ],
      management: [{ id: 'm-1', firmenname: 'Studio One', email: 'hallo@studio.test', anfrage_ansprechpartner_id: null }],
      ansprechpartner: [{ id: 'ap-lea', vorname: 'Lea', nachname: 'Klein', email: 'lea@studio.test', management_id: 'm-1' }],
      creator_auswahl_items: [
        { id: 'i-anna', creator_auswahl_id: 'cast-1', creator_id: 'c-anna', name: 'Anna Berg' },
        { id: 'i-ben', creator_auswahl_id: 'cast-1', creator_id: 'c-ben', name: 'Ben Kurz' },
        { id: 'i-cem', creator_auswahl_id: 'cast-1', creator_id: 'c-cem', name: 'Cem Yilmaz' },
        { id: 'i-dora', creator_auswahl_id: 'cast-1', creator_id: 'c-dora', name: 'Dora Lang' },
      ],
      creator_anfrage: [],
      creator_anfrage_eintrag: [],
      benutzer: [{ id: 'user-1', email: 'mia@likebase.test', vorname: 'Mia', nachname: 'Roth' }],
      campaign_briefings: [],
      campaign_briefing_produkt: [],
      ...overrides,
    },
  };
  db.from = (table) => query(db, table);
  return db;
}

export const TEXTE = {
  creator: { betreff: 'Anfrage {{briefing}}', body: 'Hi {{vorname}},\n{{#marke}}für {{marke}}{{/marke}}\n{{mitarbeiter}}', vorlageId: 'v-c' },
  management: { betreff: 'Anfrage {{casting}}', body: 'Hallo {{vorname}},\n{{creator_liste}}', vorlageId: 'v-m' },
};

export const BENUTZER = { id: 'user-1', email: 'mia@likebase.test', vorname: 'Mia', nachname: 'Roth' };
export const PAGE = 'https://likebase.example';
export const NOW = () => new Date('2026-11-26T10:00:00Z');

export function fakeMail(result = () => ({ ok: true, id: 're_1' })) {
  const mails = [];
  const sendMail = async (mail) => {
    mails.push(mail);
    return result(mail);
  };
  return { mails, sendMail };
}

export function tokenFrom(html) {
  return html.match(/token=([a-f0-9]{64})/)?.[1];
}
