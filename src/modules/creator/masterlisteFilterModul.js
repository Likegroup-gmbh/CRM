// Dieselben Filter wie die Creator-Übersicht, ausgewertet an den Personen
// einer Masterliste. Optionen und Bezüge (Tags, Kunden, …) kommen nach.

import creatorFilterConfig from './filters/CreatorFilterConfig.js';
import { overviewColumnFilters, overviewColumnGroups, loadCreatorColumnFilters } from './creatorFilterColumn.js';
import { customColumnFilterDefs, customColumnFilterGroup } from '../../core/filterColumn/customColumnFilters.js';
import { groesseOf, generationOf, completedYears, istEinzelperson } from './creatorProfil.js';
import { matchesRezension } from './rezension.js';

const SEITE = 1000;
const STUECK = 150;

export function zahl(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const str = String(value).trim().replace(/\s/g, '');
  if (!str) return null;
  if (str.endsWith('+')) {
    const n = Number(str.slice(0, -1).replace(/\./g, ''));
    return Number.isFinite(n) ? n : null;
  }
  const teile = str.split('-');
  if (teile.length === 2) {
    const min = Number(teile[0].replace(/\./g, ''));
    const max = Number(teile[1].replace(/\./g, ''));
    if (Number.isFinite(min) && Number.isFinite(max)) return Math.round((min + max) / 2);
  }
  const n = Number(str.replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function ids(rows, pick) {
  return (rows || []).map(pick).filter(Boolean);
}

/** Felder, die das Creator-Filtermodul an einer Person liest. */
export function profilFuerFilter(creator) {
  const management = (creator?.managements || []).filter((row) => row?.ist_aktiv !== false);
  const firmen = (creator?.firmen || []).filter((row) => row?.ist_aktiv !== false);
  return {
    geschlecht: creator?.geschlecht || '',
    geburtsdatum: creator?.geburtsdatum || '',
    generation_override: creator?.generation_override || '',
    alter_min: creator?.alter_min ?? null,
    alter_max: creator?.alter_max ?? null,
    alter_jahre: creator?.alter_jahre ?? null,
    hauptplattform: creator?.hauptplattform || null,
    lieferadresse_plz: creator?.lieferadresse_plz || '',
    portfolio_link: creator?.portfolio_link || '',
    hat_haustier: creator?.hat_haustier === true,
    hat_kinder: creator?.hat_kinder === true,
    spielt_instrument: creator?.spielt_instrument === true,
    rezension_schnitt: creator?.rezension_schnitt ?? null,
    created_at: creator?.created_at || null,
    updated_at: creator?.updated_at || null,
    typeIds: ids(creator?.creator_types, (row) => row?.creator_type?.id || row?.id),
    spracheIds: ids(creator?.sprachen, (row) => row?.sprache?.id || row?.id),
    brancheIds: ids(creator?.branchen, (row) => row?.branche?.id || row?.id),
    tagIds: ids(creator?.tags, (row) => row?.tag_id),
    besitzIds: ids(creator?.besitz, (row) => row?.besitz_id),
    favoritVon: ids(creator?.favoriten, (row) => row?.user_id),
    managementIds: ids(management, (row) => row?.management_id),
    firmaIds: ids(firmen, (row) => row?.firma_id),
    kundeIds: [...new Set(ids(creator?.kunden, (row) => row?.unternehmen_id))]
  };
}

function person(member) {
  return member?.creator || {};
}

function text(value) {
  return String(value || '').trim();
}

function groesse(member) {
  const creator = person(member);
  return groesseOf({
    ...creator,
    instagram_follower: zahl(creator.instagram_follower),
    tiktok_follower: zahl(creator.tiktok_follower)
  });
}

function alterTrifft(member, selected) {
  const creator = person(member);
  const min = zahl(selected?.min);
  const max = zahl(selected?.max);
  const einzel = istEinzelperson(creator.geschlecht) && creator.geburtsdatum
    ? completedYears(creator.geburtsdatum)
    : null;
  if (einzel != null) return (min == null || einzel >= min) && (max == null || einzel <= max);
  const von = zahl(creator.alter_min) ?? zahl(creator.alter_jahre);
  const bis = zahl(creator.alter_max) ?? zahl(creator.alter_jahre);
  if (von == null && bis == null) return false;
  const lo = von ?? bis;
  const hi = bis ?? von;
  return (max == null || lo <= max) && (min == null || hi >= min);
}

function auswahlTrifft(idListe, namen, selected, options) {
  const wanted = [].concat(selected).filter((value) => value != null && value !== '').map(String);
  if (!wanted.length) return true;
  const idSet = new Set((idListe || []).map(String));
  if (wanted.some((value) => idSet.has(value))) return true;
  const nameSet = new Set((namen || []).map((name) => String(name).toLowerCase()));
  const label = new Map((options || []).map((opt) => [String(opt.value), String(opt.label || '').toLowerCase()]));
  return wanted.some((value) => {
    const uebersetzt = label.get(value);
    return nameSet.has(value.toLowerCase()) || (!!uebersetzt && nameSet.has(uebersetzt));
  });
}

function bezug(idFeld, namensFeld) {
  return (filter) => ({
    match: (member, selected) => auswahlTrifft(
      person(member)[idFeld],
      person(member)[namensFeld],
      selected,
      filter.options
    )
  });
}

const ZUGRIFF = {
  groesse: () => ({ get: groesse }),
  generation: () => ({ get: (member) => generationOf(person(member)) }),
  favorit_von: () => ({ get: (member) => person(member).favoritVon || [] }),
  creator_tag_id: () => ({ get: (member) => person(member).tagIds || [] }),
  besitz_id: () => ({ get: (member) => person(member).besitzIds || [] }),
  creator_type_id: bezug('typeIds', 'creatorTypes'),
  sprache_id: bezug('spracheIds', 'sprachen'),
  branche_id: bezug('brancheIds', 'branchen'),
  kunde_id: () => ({ get: (member) => person(member).kundeIds || [] }),
  geschlecht: () => ({ get: (member) => person(member).geschlecht || '' }),
  alter: () => ({ match: alterTrifft }),
  rezension_min: () => ({
    match: (member, selected) => matchesRezension(person(member).rezension_schnitt, {
      type: 'rezension_min',
      value: Number(selected)
    })
  }),
  rezension_ohne: () => ({
    match: (member, selected) => {
      const schnitt = person(member).rezension_schnitt;
      const leer = schnitt == null || schnitt === '';
      return selected === true ? leer : !leer;
    }
  }),
  hat_haustier: () => ({ get: (member) => person(member).hat_haustier === true }),
  hat_kinder: () => ({ get: (member) => person(member).hat_kinder === true }),
  spielt_instrument: () => ({ get: (member) => person(member).spielt_instrument === true }),
  instagram_follower: () => ({ get: (member) => zahl(person(member).instagram_follower) }),
  tiktok_follower: () => ({ get: (member) => zahl(person(member).tiktok_follower) }),
  has_instagram: () => ({ get: (member) => !!text(person(member).instagram) }),
  has_tiktok: () => ({ get: (member) => !!text(person(member).tiktok) }),
  lieferadresse_stadt: () => ({ get: (member) => person(member).lieferadresse_stadt || '' }),
  lieferadresse_land: () => ({ get: (member) => person(member).lieferadresse_land || '' }),
  lieferadresse_plz: () => ({ get: (member) => person(member).lieferadresse_plz || '' }),
  has_email: () => ({ get: (member) => !!text(person(member).mail) }),
  has_phone: () => ({ get: (member) => !!text(person(member).telefonnummer) }),
  has_portfolio: () => ({ get: (member) => !!text(person(member).portfolio_link) }),
  management_id: () => ({ get: (member) => person(member).managementIds || [] }),
  firma_id: () => ({ get: (member) => person(member).firmaIds || [] }),
  created_at: () => ({ get: (member) => person(member).created_at || '' }),
  updated_at: () => ({ get: (member) => person(member).updated_at || '' })
};

function mitZugriff(filter) {
  const bau = ZUGRIFF[filter.id];
  return bau ? { ...filter, ...bau(filter) } : null;
}

function listenFilter() {
  return [
    {
      id: 'datensatz', label: 'Creator-Datensatz vorhanden', type: 'boolean',
      get: (member) => !!member.hatDatensatz
    },
    {
      id: 'engagement', label: 'Engagement-Rate', type: 'numberRange',
      get: (member) => zahl(person(member).ig_engagement_rate)
    }
  ];
}

function quellFilter(filterModul) {
  const filters = filterModul?.filters || overviewColumnFilters(creatorFilterConfig.filters);
  return filters.map(mitZugriff).filter(Boolean);
}

export function masterlisteFilterDefs({ hidden = [], customColumns = null, filterModul = null } = {}) {
  const eigene = customColumnFilterDefs(
    customColumns?.getOrderedColumns?.() || [],
    (member, col) => customColumns.getValue(member.memberId, col.id),
    { hiddenColumns: hidden }
  );
  return [...quellFilter(filterModul), ...listenFilter(), ...eigene];
}

export function masterlisteFilterGroups(defs, { filterModul = null } = {}) {
  const basis = filterModul?.groups || overviewColumnGroups(creatorFilterConfig.groups);
  const groups = basis.map((group) => {
    const filters = [...(group.filters || [])];
    if (group.id === 'basic') filters.unshift('datensatz');
    if (group.id === 'social') filters.push('engagement');
    return { ...group, filters };
  });
  return [...groups, ...customColumnFilterGroup(defs)];
}

let modulZusage = null;

export function ladeFilterModul() {
  if (!modulZusage) {
    modulZusage = loadCreatorColumnFilters().catch((error) => {
      modulZusage = null;
      throw error;
    });
  }
  return modulZusage;
}

async function alleZeilen(table, columns, ids) {
  const rows = [];
  for (let i = 0; i < ids.length; i += STUECK) {
    const slice = ids.slice(i, i + STUECK);
    for (let from = 0; ; from += SEITE) {
      const { data, error } = await window.supabase
        .from(table)
        .select(columns)
        .in('creator_id', slice)
        .range(from, from + SEITE - 1);
      if (error) throw error;
      rows.push(...(data || []));
      if (!data || data.length < SEITE) break;
    }
  }
  return rows;
}

async function ladeTabelle(table, columns, ids) {
  try {
    return await alleZeilen(table, columns, ids);
  } catch (error) {
    console.warn(`Filterbezug ${table} konnte nicht geladen werden`, error);
    return [];
  }
}

function nachCreator(rows, feld, { nurAktiv = false } = {}) {
  const map = new Map();
  for (const row of rows) {
    if (nurAktiv && row?.ist_aktiv === false) continue;
    const id = row?.creator_id;
    const value = row?.[feld];
    if (!id || !value) continue;
    const list = map.get(id) || [];
    list.push(value);
    map.set(id, list);
  }
  return map;
}

function eindeutig(values) {
  return [...new Set(values || [])];
}

/** Tags, Besitz, Favoriten, Management, Firma und Kunden an die geladenen Creator hängen. */
export async function reichereFilterBezüge(members) {
  const ids = [...new Set((members || []).map((member) => member.creator?.id).filter(Boolean))];
  if (!ids.length || !window.supabase?.from) return;
  const [tags, besitz, favoriten, management, firma, kunden] = await Promise.all([
    ladeTabelle('creator_tags', 'creator_id, tag_id', ids),
    ladeTabelle('creator_besitz', 'creator_id, besitz_id', ids),
    ladeTabelle('creator_favoriten', 'creator_id, user_id', ids),
    ladeTabelle('creator_management', 'creator_id, management_id, ist_aktiv', ids),
    ladeTabelle('creator_firma', 'creator_id, firma_id, ist_aktiv', ids),
    ladeTabelle('kooperationen', 'creator_id, unternehmen_id', ids)
  ]);
  const tagMap = nachCreator(tags, 'tag_id');
  const besitzMap = nachCreator(besitz, 'besitz_id');
  const favoritMap = nachCreator(favoriten, 'user_id');
  const managementMap = nachCreator(management, 'management_id', { nurAktiv: true });
  const firmaMap = nachCreator(firma, 'firma_id', { nurAktiv: true });
  const kundenMap = nachCreator(kunden, 'unternehmen_id');
  for (const member of members) {
    const id = member.creator?.id;
    if (!id) continue;
    member.creator.tagIds = eindeutig(tagMap.get(id));
    member.creator.besitzIds = eindeutig(besitzMap.get(id));
    member.creator.favoritVon = eindeutig(favoritMap.get(id));
    member.creator.managementIds = eindeutig(managementMap.get(id));
    member.creator.firmaIds = eindeutig(firmaMap.get(id));
    member.creator.kundeIds = eindeutig(kundenMap.get(id));
  }
}

/** Optionen und Bezüge je Mitgliederliste nachladen, dann die Tabelle neu zeichnen. */
export function planeFilterNachladen(detail) {
  if (!window.supabase?.from) return;
  const members = detail.members || [];
  if (detail._filterMembers === members) return;
  detail._filterMembers = members;
  Promise.all([
    ladeFilterModul().catch((error) => {
      console.warn('Filtermodul der Masterliste konnte nicht geladen werden', error);
      return null;
    }),
    reichereFilterBezüge(members)
  ]).then(([modul]) => {
    if (detail.members !== members) return;
    if (modul) detail.filterModul = modul;
    detail._filterSig = '';
    detail._filterMounted = false;
    if (document.getElementById('masterliste-page')) detail.renderTable?.();
  });
}
