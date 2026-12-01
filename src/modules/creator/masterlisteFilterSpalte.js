// Filterspalte der Masterliste. Dieselben Filter wie die Creator-Übersicht,
// plus Datensatz, Engagement und eigene Spalten. Standard ist die gezogene
// Reihenfolge; jede andere Sortierung ordnet nur die Ansicht.

import { createTableFilter } from '../../core/filterColumn/tableFilterColumn.js';
import { settleRezensionFilters } from './rezension.js';
import { canManageMasterliste, filterMembers } from './masterliste.js';
import {
  masterlisteFilterDefs,
  masterlisteFilterGroups,
  planeFilterNachladen,
  zahl
} from './masterlisteFilterModul.js';

export const MASTERLISTE_FILTER_KEY = 'ml';

export function masterlisteSorts() {
  return [
    { id: 'manuell', label: 'Manuell' },
    { id: 'name', label: 'Name, A–Z', get: (member) => member.creator?.name || '' },
    { id: 'follower_ig', label: 'Follower Instagram, meiste zuerst', type: 'number', direction: 'desc', get: (member) => zahl(member.creator?.instagram_follower) },
    { id: 'follower_tt', label: 'Follower TikTok, meiste zuerst', type: 'number', direction: 'desc', get: (member) => zahl(member.creator?.tiktok_follower) },
    { id: 'engagement', label: 'Engagement, höchstes zuerst', type: 'number', direction: 'desc', get: (member) => zahl(member.creator?.ig_engagement_rate) },
    { id: 'neu', label: 'Zuletzt hinzugefügt', type: 'date', direction: 'desc', get: (member) => member.addedAt }
  ];
}

export function createMasterlisteTableFilter(ctx = {}) {
  const filters = masterlisteFilterDefs(ctx);
  return createTableFilter({
    key: MASTERLISTE_FILTER_KEY,
    filters,
    groups: masterlisteFilterGroups(filters, ctx),
    sorts: masterlisteSorts(),
    defaultSort: 'manuell',
    settle: settleRezensionFilters
  });
}

/** Optionen an den aktuellen Bestand angleichen. Neue Filter bauen die Spalte neu auf. */
export function syncMasterlisteTableFilter(detail) {
  planeFilterNachladen(detail);
  const filters = masterlisteFilterDefs(detail);
  const sig = filters.map((filter) => `${filter.id}:${filter.options?.length || 0}`).join('|');
  if (!detail.tableFilter) detail.tableFilter = createMasterlisteTableFilter(detail);
  else detail.tableFilter.setFilters(filters, masterlisteFilterGroups(filters, detail));
  if (sig !== detail._filterSig) {
    detail._filterSig = sig;
    detail._filterMounted = false;
  }
}

export function sichtbareMember(detail) {
  const gesucht = filterMembers(detail.members, detail.searchQuery);
  return detail.tableFilter ? detail.tableFilter.apply(gesucht) : gesucht;
}

export function masterlisteHatFilter(detail) {
  return !!String(detail.searchQuery || '').trim() || !!detail.tableFilter?.hasActiveFilters();
}

export function mountMasterlisteFilter(detail) {
  if (detail._filterMounted || !detail.tableFilter) return;
  const root = document.getElementById('masterliste-page');
  if (!root) return;
  detail.tableFilter.mount({ root, onChange: () => detail.renderTable() });
  detail._filterMounted = true;
}

/** Ziehen nur in der manuellen Reihenfolge und ohne aktiven Filter oder Suche. */
export function masterlisteDarfZiehen(detail) {
  return canManageMasterliste()
    && !masterlisteHatFilter(detail)
    && (detail.tableFilter?.isManualSort() ?? true);
}
