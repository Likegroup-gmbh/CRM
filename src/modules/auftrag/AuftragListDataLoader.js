// AuftragListDataLoader.js
// Data-Loading Methoden fuer AuftragList (Prototype-Mixin)

import { AuftragList } from './AuftragListCore.js';
import { modularFilterSystem as filterSystem } from '../../core/filters/ModularFilterSystem.js';
import { filterDropdown, ZONEN_FILTER_TOGGLE } from '../../core/filters/FilterDropdown.js';
import { AuftragFilterLogic } from './filters/AuftragFilterLogic.js';
import { sortRowsByPrefixedNumberDesc } from './logic/PrefixedNumberSort.js';
import { FINAL_AUFTRAG_OR_FILTER } from '../../core/finalisiert.js';

export { FINAL_AUFTRAG_OR_FILTER };

const AUFTRAG_LIST_SELECT = `
        id,
        auftragsname,
        auftragtype,
        angebotsnummer,
        status,
        po,
        externe_po,
        re_nr,
        re_faelligkeit,
        zahlungsziel_tage,
        start,
        ende,
        anzahl_teilrechnungen,
        nettobetrag,
        ust_betrag,
        bruttobetrag,
        rechnung_gestellt,
        rechnung_gestellt_am,
        ueberwiesen,
        ueberwiesen_am,
        created_by_id,
        created_at,
        unternehmen:unternehmen_id(id, firmenname, internes_kuerzel, logo_url, logo_thumb_url),
        marke:marke_id(id, markenname, logo_url, logo_thumb_url),
        ansprechpartner:ansprechpartner_id(id, vorname, nachname, email, profile_image_url, profile_image_thumb_url),
        created_by:created_by_id(id, name, profile_image_url, profile_image_thumb_url),
        auftrag_details(id),
        kampagne_arten:auftrag_kampagne_art(art:kampagne_art_id(id, name))
      `;

AuftragList.prototype.refreshInactiveTabCount = async function() {
  if (!window.canViewContracts?.() || !window.supabase) return;
  try {
    const inactiveTab = this.activeTab === 'contracts' ? 'auftraege' : 'contracts';
    let query = window.supabase
      .from('auftrag')
      .select('*', { count: 'estimated', head: true });

    if (inactiveTab === 'contracts') {
      query = query.eq('auftragtype', 'Contracting');
    } else {
      query = query.neq('auftragtype', 'Contracting');
    }

    const { count } = await query;
    this.updateTabCount(inactiveTab, count || 0);
  } catch (error) {
    console.warn('⚠️ Tab-Count fuer inaktiven Tab konnte nicht geladen werden:', error);
  }
};

AuftragList.prototype.loadRechnungskontakteMap = async function(unternehmenIds) {
  const map = new Map();
  if (!window.supabase || !Array.isArray(unternehmenIds) || unternehmenIds.length === 0) {
    return map;
  }
  try {
    const { data, error } = await window.supabase
      .from('ansprechpartner_unternehmen')
      .select(`
        unternehmen_id,
        ansprechpartner:ansprechpartner_id (
          id, vorname, nachname, email, profile_image_url, profile_image_thumb_url, ist_rechnungsverantwortlich
        )
      `)
      .in('unternehmen_id', unternehmenIds);

    if (error) {
      console.warn('⚠️ Rechnungskontakte konnten nicht geladen werden:', error);
      return map;
    }

    (data || []).forEach(item => {
      if (!item.ansprechpartner?.ist_rechnungsverantwortlich) return;
      const list = map.get(item.unternehmen_id) || [];
      list.push(item.ansprechpartner);
      map.set(item.unternehmen_id, list);
    });
  } catch (e) {
    console.warn('⚠️ loadRechnungskontakteMap Fehler:', e);
  }
  return map;
};

AuftragList.prototype._isCurrentTableLoad = function(requestId, mode) {
  return requestId === this._tableLoadRequestId && this.activeTab === mode;
};

AuftragList.prototype.loadAuftraegeData = async function() {
  const requestId = ++this._tableLoadRequestId;
  const filters = filterSystem.getFilters('auftrag');

  if (this.searchQuery && this.searchQuery.trim().length > 0) {
    filters.auftragsname = this.searchQuery.trim();
  }

  const { data: auftraege, count } = await this.loadAuftraegeWithPagination(
    filters,
    this.pagination.currentPage,
    this.pagination.itemsPerPage,
    'auftraege'
  );
  if (!this._isCurrentTableLoad(requestId, 'auftraege')) return;

  const unternehmenIds = [...new Set(
    (auftraege || []).map(a => a.unternehmen?.id).filter(Boolean)
  )];
  const rkMap = await this.loadRechnungskontakteMap(unternehmenIds);
  if (!this._isCurrentTableLoad(requestId, 'auftraege')) return;

  (auftraege || []).forEach(a => {
    a._rechnungskontakte = rkMap.get(a.unternehmen?.id) || [];
  });

  await this.updateTable(auftraege, 'auftraege');
  if (!this._isCurrentTableLoad(requestId, 'auftraege')) return;

  if (this.usesPagination !== false) {
    this.pagination.updateTotal(count);
    this.pagination.render();
  }
  this.updateTabCount('auftraege', count);
  this.afterInvoiceRowsLoaded?.();
};

AuftragList.prototype.loadContractsData = async function() {
  const requestId = ++this._tableLoadRequestId;
  try {
    const filters = {};
    if (this.searchQuery && this.searchQuery.trim().length > 0) {
      filters.auftragsname = this.searchQuery.trim();
    }

    const { data, count } = await this.loadAuftraegeWithPagination(
      filters,
      this.contractsPagination.currentPage,
      this.contractsPagination.itemsPerPage,
      'contracts'
    );
    if (!this._isCurrentTableLoad(requestId, 'contracts')) return;

    await this.updateTable(data, 'contracts');
    if (!this._isCurrentTableLoad(requestId, 'contracts')) return;

    if (this.usesPagination !== false) {
      this.contractsPagination.updateTotal(count);
      this.contractsPagination.render();
    }
    this.updateTabCount('contracts', count);
  } catch (error) {
    if (error.name === 'AbortError') return;
    console.error('❌ AuftragList.loadContractsData:', error);
  }
};

AuftragList.prototype.buildFilteredAuftragQuery = async function(filters = {}, mode = 'auftraege', select = AUFTRAG_LIST_SELECT, { excludeDrafts = false } = {}) {
  let query = window.supabase
    .from('auftrag')
    .select(select, { count: 'estimated' });

  if (mode === 'contracts') {
    query = query.eq('auftragtype', 'Contracting');
  } else {
    query = query.neq('auftragtype', 'Contracting');
  }

  // Die Auftragsliste (/auftrag) zeigt Entwuerfe. Kundenrechnungen filtern
  // Entwuerfe im Monatsblatt, nicht hier.
  if (excludeDrafts) {
    query = query.or(FINAL_AUFTRAG_OR_FILTER);
  }

  if (filters.auftragsname) {
    const search = filters.auftragsname;
    const [{ data: matchU }, { data: matchM }] = await Promise.all([
      window.supabase.from('unternehmen').select('id').ilike('firmenname', `%${search}%`),
      window.supabase.from('marke').select('id').ilike('markenname', `%${search}%`)
    ]);
    const orParts = [
      `auftragsname.ilike.%${search}%`,
      `po.ilike.%${search}%`,
      `externe_po.ilike.%${search}%`,
      `re_nr.ilike.%${search}%`,
      `angebotsnummer.ilike.%${search}%`
    ];
    if (matchU?.length) orParts.push(`unternehmen_id.in.(${matchU.map(u => u.id).join(',')})`);
    if (matchM?.length) orParts.push(`marke_id.in.(${matchM.map(m => m.id).join(',')})`);
    query = query.or(orParts.join(','));
    delete filters.auftragsname;
  }

  return AuftragFilterLogic.buildSupabaseQuery(query, filters);
};

AuftragList.prototype.loadAuftraegeWithPagination = async function(filters = {}, page = 1, limit = 25, mode = 'auftraege') {
  try {
    if (!window.supabase) {
      const mockData = await window.dataService.loadEntities('auftrag');
      const sortField = this._getSortField();
      const sorted = sortRowsByPrefixedNumberDesc(mockData, sortField);
      const from = (page - 1) * limit;
      return { data: sorted.slice(from, from + limit), count: sorted.length };
    }

    const from = (page - 1) * limit;
    const to = from + limit - 1;
    const sortField = this._getSortField();
    const filterCopy = { ...filters };

    const sortQuery = await this.buildFilteredAuftragQuery(
      filterCopy,
      mode,
      `id, ${sortField}`
    );
    const { data: sortRows, error: sortError, count } = await sortQuery;

    if (sortError) {
      console.error('❌ Fehler beim Laden der Aufträge (Sortierung):', sortError);
      throw sortError;
    }

    const sorted = sortRowsByPrefixedNumberDesc(sortRows, sortField);
    const pageSlice = sorted.slice(from, to + 1);
    const pageIds = pageSlice.map(row => row.id);

    if (pageIds.length === 0) {
      return { data: [], count: count || 0 };
    }

    const { data, error } = await window.supabase
      .from('auftrag')
      .select(AUFTRAG_LIST_SELECT)
      .in('id', pageIds);

    if (error) {
      console.error('❌ Fehler beim Laden der Aufträge:', error);
      throw error;
    }

    const idOrder = new Map(pageIds.map((id, index) => [id, index]));
    const orderedData = [...(data || [])].sort(
      (a, b) => (idOrder.get(a.id) ?? 0) - (idOrder.get(b.id) ?? 0)
    );

    const createdByFallbacks = await this.loadCreatedByFallbacks(orderedData);

    // Teilrechnungen der sichtbaren Seite laden — Bezahlt-Zelle und die
    // aufklappbare Teilrechnungen-Spalte lesen und schreiben die Teilrechnung.
    const [teilrechnungenMap, abMap] = await Promise.all([
      this.loadTeilrechnungenMap(pageIds),
      mode === 'auftraege' && !this.isKunde ? this.loadAuftragsbestaetigungenMap(pageIds) : new Map()
    ]);

    const formattedData = orderedData.map(auftrag => {
      const details = auftrag.auftrag_details;
      const detailsId = Array.isArray(details) ? details[0]?.id : details?.id;

      return {
        ...auftrag,
        has_auftragsdetails: Boolean(detailsId),
        auftragsdetails_id: detailsId || null,
        teilrechnungen: teilrechnungenMap.get(auftrag.id) || [],
        auftragsbestaetigungen: abMap.get(auftrag.id) || [],
        created_by: auftrag.created_by || createdByFallbacks.get(auftrag.created_by_id) || null,
        unternehmen: auftrag.unternehmen ? {
          id: auftrag.unternehmen.id,
          firmenname: auftrag.unternehmen.firmenname,
          internes_kuerzel: auftrag.unternehmen.internes_kuerzel,
          logo_url: auftrag.unternehmen.logo_url,
          logo_thumb_url: auftrag.unternehmen.logo_thumb_url
        } : null,
        marke: auftrag.marke ? {
          id: auftrag.marke.id,
          markenname: auftrag.marke.markenname,
          logo_url: auftrag.marke.logo_url,
          logo_thumb_url: auftrag.marke.logo_thumb_url
        } : null,
        art_der_kampagne: (auftrag.kampagne_arten || [])
          .map(ka => ka.art?.name)
          .filter(Boolean)
      };
    });

    return { data: formattedData, count: count || 0 };

  } catch (error) {
    console.error('❌ Fehler beim Laden der Aufträge:', error);
    throw error;
  }
};

AuftragList.prototype.loadTeilrechnungenMap = async function(auftragIds) {
  const map = new Map();
  if (!window.supabase || !Array.isArray(auftragIds) || auftragIds.length === 0) {
    return map;
  }
  try {
    const { data, error } = await window.supabase
      .from('auftrag_teilrechnung')
      .select('id, auftrag_id, position, nettobetrag, ust_prozent, ust_betrag, bruttobetrag, re_nr, re_faelligkeit, ueberwiesen, ueberwiesen_am, rechnung_gestellt, rechnung_gestellt_am')
      .in('auftrag_id', auftragIds)
      .order('position', { ascending: true });
    if (error) throw error;
    for (const tr of (data || [])) {
      if (!map.has(tr.auftrag_id)) map.set(tr.auftrag_id, []);
      map.get(tr.auftrag_id).push(tr);
    }
  } catch (error) {
    console.warn('⚠️ Teilrechnungen konnten nicht geladen werden:', error);
  }
  return map;
};

AuftragList.prototype.loadCreatedByFallbacks = async function(auftraege) {
  const missingIds = [...new Set((auftraege || [])
    .filter(auftrag => auftrag.created_by_id && !auftrag.created_by?.name)
    .map(auftrag => auftrag.created_by_id))];

  if (missingIds.length === 0 || !window.supabase) {
    return new Map();
  }

  const fields = 'id, auth_user_id, name, profile_image_url, profile_image_thumb_url';

  try {
    const [{ data: byBenutzerId }, { data: byAuthUserId }] = await Promise.all([
      window.supabase.from('benutzer').select(fields).in('id', missingIds),
      window.supabase.from('benutzer').select(fields).in('auth_user_id', missingIds)
    ]);

    const usersByCreatedById = new Map();
    (byBenutzerId || []).forEach(user => usersByCreatedById.set(user.id, user));
    (byAuthUserId || []).forEach(user => usersByCreatedById.set(user.auth_user_id, user));
    return usersByCreatedById;
  } catch (error) {
    console.warn('⚠️ Erstellt-von-Fallback konnte nicht geladen werden:', error);
    return new Map();
  }
};

AuftragList.prototype.initializeFilterBar = async function() {
  if (this.isKunde) return;
  const filterContainer = document.getElementById('filter-dropdown-container');
  if (filterContainer) {
    await filterDropdown.init('auftrag', filterContainer, {
      ...ZONEN_FILTER_TOGGLE,
      onFilterApply: (filters) => this.onFiltersApplied(filters),
      onFilterReset: () => this.onFiltersReset()
    });
  }
};

AuftragList.prototype.onFiltersApplied = function(filters) {
  filterSystem.applyFilters('auftrag', filters);
  this.pagination.reset();
  this.loadAuftraegeData();
};

AuftragList.prototype.onFiltersReset = function() {
  filterSystem.resetFilters('auftrag');
  this.pagination.reset();
  this.loadAuftraegeData();
};

AuftragList.prototype.handleSearch = function(query) {
  if (this._searchDebounceTimer) {
    clearTimeout(this._searchDebounceTimer);
  }

  this._searchDebounceTimer = setTimeout(() => {
    this.searchQuery = query.trim();
    if (this.activeTab === 'contracts') {
      this.contractsPagination.reset();
      this.loadContractsData();
    } else {
      this.pagination.reset();
      this.loadAuftraegeData();
    }
  }, 300);
};

