// FieldOptionsLoader.js
// Enthält die grossen Dispatcher-Funktionen zum Laden von Feld-Optionen.
// Alle Funktionen werden als Mixin in DynamicDataLoader eingesetzt und erwarten
// `this` als DynamicDataLoader-Instanz (für Zugriff auf cache, dataService, etc.).

import { KampagneUtils } from '../../../modules/kampagne/KampagneUtils.js';
import { isFinalisiert } from '../../finalisiert.js';
import { fetchAllRows, fetchAllRowsWave } from '../../fetchAllRows.js';
import { creatorDisplayName, loadAllCreators } from '../../creatorRows.js';
import { calculateKoopAbrechenbarkeit } from '../../budget/koopFakturierung.js';
import { RECHNUNG_ABRECHEN_SELECT, VIDEO_ABRECHEN_SELECT } from '../../budget/koopAbrechenbarkeitLaden.js';
import { koopsMitUpload, uploadSperrtRechnung, RECHNUNG_ERFORDERT_VIDEO_UPLOAD } from '../../budget/koopVideoUpload.js';
import { formatEuro } from '../../format.js';

// Feldoptionen laden - grosser Dispatcher je nach Feld-Typ
// `this` = DynamicDataLoader
export async function loadFieldOptions(entity, field, form) {
  try {
    if (field.type === 'phone') {
      return;
    }
    if (field.type === 'country') {
      return;
    }

    // Kontext-Anlage: Zuordnung ist ein Hidden-Input oder verstecktes Select.
    // Optionen nachladen würde den schon gesetzten Wert überschreiben.
    const mounted = form?.querySelector?.(`[name="${field.name}"]`);
    if (mounted && (mounted.tagName !== 'SELECT' || mounted.hasAttribute('hidden'))) {
      return;
    }

    if (!this.dataService) {
      console.error('❌ DataService ist nicht verfügbar in DynamicDataLoader');
      this.dataService = window.dataService;
    }

    const alwaysLoadFields = ['paid_ziele_ids', 'organic_ziele_ids'];
    const shouldAlwaysLoad = alwaysLoadFields.includes(field.name) || field.prefillFromUnternehmen;

    if (field.dependsOn && !shouldAlwaysLoad) {
      const editEntities = ['kampagne', 'ansprechpartner', 'auftrag', 'kooperation', 'unternehmen', 'marke', 'rechnung'];
      const isEditModeForDependentEntity = form.dataset.isEditMode === 'true' && editEntities.includes(form.dataset.entityType);
      if (!isEditModeForDependentEntity) {
        return;
      }
    }

    let options = [];

    if (entity === 'rechnung' && field.name === 'kooperation_id') {
      options = await loadKooperationIdOptionsForRechnung.call(this, form);
    }
    else if (field.options && Array.isArray(field.options) && !field.dynamic) {
      options = field.options.map(opt => {
        if (typeof opt === 'string') {
          return { value: opt, label: opt };
        } else if (opt && typeof opt === 'object') {
          return { value: opt.value, label: opt.label || opt.value };
        }
        return null;
      }).filter(Boolean);
    }
    else if (field.name === 'paid_ziele_ids') {
      options = await loadZieleOptions('kampagne_paid_ziele_typen');
    }
    else if (field.name === 'organic_ziele_ids') {
      options = await loadZieleOptions('kampagne_organic_ziele_typen');
    }
    else if (field.table) {
      options = await this.loadDirectQueryOptions(field, form);
    } else {
      options = await loadSwitchCaseOptions.call(this, entity, field, form);
    }

    if (form.dataset.entityType === 'auftrag' && form.dataset.isEditMode === 'true') {
      await this.loadAuftragDependentFieldsImproved(field, form, options);
    }

    if (form.dataset.entityType === 'rechnung' && form.dataset.isEditMode === 'true') {
      await this.loadRechnungDependentFieldsImproved(field, form, options);
    }

    const selectElement = form.querySelector(`[name="${field.name}"]`);
    if (selectElement) {
      if (selectElement.dataset.tagBased === 'true' && field.tagBased && selectElement.multiple) {
        selectElement.innerHTML = '';
        selectElement.appendChild(new Option('', ''));
        options.forEach(option => {
          const optionElement = new Option(option.label, option.value, option.selected, option.selected);
          selectElement.appendChild(optionElement);
        });

        if (window.formSystem?.optionsManager?.createTagBasedSelect) {
          const selectedOptions = options.filter(o => o.selected);
          window.formSystem.optionsManager.createTagBasedSelect(selectElement, options, field);
        }
      } else {
        this.updateSelectOptions(selectElement, options, field);
      }
    }
  } catch (error) {
    console.error(`❌ Fehler beim Laden der Optionen für ${field.name}:`, error);
  }
}

// Rechnung -> Kooperationen ohne bestehende Rechnung (Create + Edit Mode)
async function loadKooperationIdOptionsForRechnung(form) {
  const isEditMode = form.dataset.isEditMode === 'true';
  let options = [];

  if (isEditMode && form.dataset.editModeData) {
    const editData = JSON.parse(form.dataset.editModeData);
    const currentKoopId = editData.kooperation_id;

    options = await this.loadKooperationenOhneRechnung();

    const hasCurrentKoop = options.some(o => o.value === currentKoopId);

    if (!hasCurrentKoop && currentKoopId) {
      const [{ data: currentKoop }, { data: tagRows }] = await Promise.all([
        window.supabase
          .from('kooperationen')
          .select('id, name, kampagne_id, kampagne:kampagne_id(kampagnenname, eigener_name)')
          .eq('id', currentKoopId)
          .single(),
        window.supabase
          .from('kooperation_tags')
          .select('kooperation_tag_typen(name)')
          .eq('kooperation_id', currentKoopId)
      ]);

      if (currentKoop) {
        const label = currentKoop.name
          ? `${currentKoop.name} — ${KampagneUtils.getDisplayName(currentKoop.kampagne)}`
          : (KampagneUtils.getDisplayName(currentKoop.kampagne) !== 'Unbenannte Kampagne' ? KampagneUtils.getDisplayName(currentKoop.kampagne) : currentKoop.id);
        const tagNames = (tagRows || []).map(r => r.kooperation_tag_typen?.name).filter(Boolean);

        options.unshift({
          value: currentKoop.id,
          label: label,
          subtitle: tagNames.length > 0 ? tagNames.join(', ') : null,
          selected: true
        });
      }
    } else if (hasCurrentKoop) {
      options.forEach(o => {
        if (o.value === currentKoopId) o.selected = true;
      });
    }
  } else {
    options = await this.loadKooperationenOhneRechnung();
  }
  return options;
}

// Switch-Case Fallback fuer spezielle Felder ohne table-Konfiguration
// `this` = DynamicDataLoader
async function loadSwitchCaseOptions(entity, field, form) {
  let options = [];
  switch (field.name) {
    case 'unternehmen_id': {
      if (!window.supabase) {
        const unternehmen = await this.dataService.loadEntities('unternehmen');
        options = unternehmen.map(u => ({ value: u.id, label: u.firmenname || 'Unbekanntes Unternehmen' }));
        break;
      }
      try {
        const allowedIds = await window.getAllowedUnternehmenIds?.();

        const buildFilteredQuery = async (baseIds = null) => {
          let query = window.supabase
            .from('unternehmen')
            .select('id, firmenname')
            .order('firmenname');

          if (baseIds && baseIds.length > 0) {
            if (allowedIds !== null && allowedIds.length > 0) {
              const intersection = baseIds.filter(id => allowedIds.includes(id));
              if (intersection.length === 0) return [];
              query = query.in('id', intersection);
            } else if (allowedIds !== null && allowedIds.length === 0) {
              return [];
            } else {
              query = query.in('id', baseIds);
            }
          } else if (allowedIds !== null) {
            if (allowedIds.length === 0) return [];
            query = query.in('id', allowedIds);
          }

          const { data, error } = await query;
          if (error) {
            console.error('❌ Fehler beim Laden der Unternehmen:', error);
            return [];
          }
          return (data || []).map(u => ({ value: u.id, label: u.firmenname || 'Unbekanntes Unternehmen' }));
        };

        if (entity === 'kooperation') {
          const { data: kampUnternehmen, error: kampUError } = await window.supabase
            .from('kampagne')
            .select('unternehmen_id')
            .not('unternehmen_id', 'is', null);
          if (kampUError) {
            console.error('❌ Fehler beim Laden der Kampagnen-Unternehmen:', kampUError);
            break;
          }
          const uniqIds = Array.from(new Set((kampUnternehmen || []).map(row => row.unternehmen_id).filter(Boolean)));
          options = await buildFilteredQuery(uniqIds);
        } else if (entity === 'kampagne') {
          const { data: auftragUnternehmen, error: aErr } = await window.supabase
            .from('auftrag')
            .select('unternehmen_id')
            .not('unternehmen_id', 'is', null);
          if (aErr) {
            console.error('❌ Fehler beim Laden der Auftrag-Unternehmen:', aErr);
            break;
          }
          const uniqIds = Array.from(new Set((auftragUnternehmen || []).map(row => row.unternehmen_id).filter(Boolean)));
          options = await buildFilteredQuery(uniqIds);
        } else {
          options = await buildFilteredQuery();
        }
      } catch (e) {
        console.error('❌ Fehler beim Laden der Unternehmen (kontext-spezifisch):', e);
      }
      break;
    }

    case 'auftrag_id': {
      const auftraege = await this.dataService.loadEntities('auftrag');
      options = auftraege.filter(isFinalisiert).map(a => ({
        value: a.id,
        label: a.auftragsname || 'Unbekannter Auftrag'
      }));
      break;
    }

    case 'creator_id': {
      const creators = await loadAllCreators(window.supabase);
      options = creators.map(c => ({
        value: c.id,
        label: creatorDisplayName(c) || 'Unbekannter Creator'
      }));
      break;
    }

    case 'kampagne_id': {
      const kampagnen = await this.dataService.loadEntities('kampagne');
      options = kampagnen.map(k => ({
        value: k.id,
        label: KampagneUtils.getDisplayName(k)
      }));
      break;
    }

    case 'creator_type_id': {
      const { data: creatorTypes, error: ctError } = await window.supabase
        .from('creator_type')
        .select('id, name')
        .order('name');

      if (!ctError && creatorTypes) {
        options = creatorTypes.map(ct => ({
          value: ct.id,
          label: ct.name || 'Unbekannter Typ'
        }));
      }
      break;
    }

    case 'branche_id': {
      const { data: branchen, error: brError } = await window.supabase
        .from('branchen')
        .select('id, name, beschreibung')
        .order('name');

      if (!brError && branchen) {
        options = branchen.map(s => ({
          value: s.id,
          label: s.name || 'Unbekannte Branche',
          description: s.beschreibung
        }));
      }
      break;
    }

    case 'art_der_kampagne': {
      const { data: kampagneArtTypen, error: katError } = await window.supabase
        .from('kampagne_art_typen')
        .select('id, name')
        .order('sort_order, name');

      if (!katError && kampagneArtTypen) {
        options = kampagneArtTypen.map(kat => ({
          value: kat.id,
          label: kat.name || 'Unbekannte Art'
        }));
      }
      break;
    }

    case 'format_anpassung': {
      const { data: formatAnpassungTypen, error: fatError } = await window.supabase
        .from('format_anpassung_typen')
        .select('id, name')
        .order('sort_order, name');

      if (!fatError && formatAnpassungTypen) {
        options = formatAnpassungTypen.map(fat => ({
          value: fat.id,
          label: fat.name || 'Unbekanntes Format'
        }));
      }
      break;
    }

    case 'mitarbeiter_ids':
    case 'cutter_ids':
    case 'copywriter_ids':
    case 'strategie_ids':
    case 'creator_sourcing_ids': {
      options = await this.loadBenutzerOptions();
      break;
    }

    case 'ansprechpartner_id': {
      options = await this.loadAnsprechpartnerOptions(field, form);
      break;
    }

    default:
      break;
  }
  return options;
}

// Kooperationen fuer das Rechnung-Formular laden (mit Mitarbeiter-Filterung).
// Freigabe ueber den Restbetrag (ADR 0004/0015): solange die gestellten
// Rechnungen das Soll nicht erreichen und keine Schlussrechnung existiert,
// bleibt die Kooperation abrechenbar. Ein fehlendes Video sperrt nur, solange
// RECHNUNG_ERFORDERT_VIDEO_UPLOAD an ist. Das Vertrags-Flag
// mehrere_rechnungen_erlaubt hat keine Funktion mehr.
export async function loadKooperationenOhneRechnung() {
  if (!window.supabase) return [];
  try {
    const allowedUnternehmenIds = await window.getAllowedUnternehmenIds?.();
    const isAdmin = allowedUnternehmenIds === null;

    if (!isAdmin && (!allowedUnternehmenIds || allowedUnternehmenIds.length === 0)) {
      return [];
    }

    // Seitenweise laden (fetchAllRows / fetchAllRowsWave), damit das PostgREST-Limit
    // aeltere Zeilen nicht still abschneidet. Die drei Ladungen sind voneinander
    // unabhaengig und laufen parallel statt als Wasserfall. Grosse Tabellen
    // (kooperationen, kooperation_videos) ohne COUNT(*) per Welle.
    const [rechnungenRes, koopsRes, videosRes] = await Promise.allSettled([
      fetchAllRows(window.supabase, 'rechnung', RECHNUNG_ABRECHEN_SELECT),
      fetchAllRowsWave(
        window.supabase,
        'kooperationen',
        'id, name, kampagne_id, creator_id, created_at, einkaufspreis_netto, ksk_selbstzahler, ksk_betrag'
      ),
      fetchAllRowsWave(window.supabase, 'kooperation_videos', VIDEO_ABRECHEN_SELECT)
    ]);

    if (rechnungenRes.status === 'rejected') {
      console.error('❌ Fehler beim Laden vorhandener Rechnungen:', rechnungenRes.reason);
      return [];
    }
    const rechnungen = rechnungenRes.value;
    const mitRechnung = new Set((rechnungen || []).map(r => r.kooperation_id).filter(Boolean));

    if (koopsRes.status === 'rejected') {
      console.error('❌ Fehler beim Laden der Kooperationen:', koopsRes.reason);
      return [];
    }
    const alleKoops = koopsRes.value;
    alleKoops.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    // Solange der Upload die Rechnung sperrt, ist ein unbekannter Stand ein
    // leerer Selektor. Sonst bleibt die Liste nutzbar, der Video-EK faellt
    // dann auf den Kooperations-EK zurueck.
    if (videosRes.status === 'rejected' && RECHNUNG_ERFORDERT_VIDEO_UPLOAD) {
      console.error('❌ Fehler beim Laden der Kooperations-Videos:', videosRes.reason);
      return [];
    }
    if (videosRes.status === 'rejected') {
      console.warn('⚠️ Kooperations-Videos konnten nicht geladen werden:', videosRes.reason);
    }
    const videos = videosRes.status === 'fulfilled' ? videosRes.value : [];
    const mitUpload = koopsMitUpload(videos);

    // Video-EK schlaegt den Kooperations-EK (Konvention aus koopFakturierung).
    const abrechenbarkeit = calculateKoopAbrechenbarkeit({
      kooperationen: alleKoops,
      videos,
      rechnungen
    });
    const koops = alleKoops.filter(k =>
      !uploadSperrtRechnung(mitUpload, k.id) && abrechenbarkeit.get(k.id)?.abrechenbar !== false
    );

    let kampagneMap = {};
    let kampagneUnternehmenMap = {};
    try {
      const kampIds = Array.from(new Set((koops || []).map(k => k.kampagne_id).filter(Boolean)));
      if (kampIds.length > 0) {
        const { data: kamp } = await window.supabase
          .from('kampagne')
          .select('id, kampagnenname, eigener_name, unternehmen_id')
          .in('id', kampIds);
        kampagneMap = (kamp || []).reduce((acc, row) => { acc[row.id] = KampagneUtils.getDisplayName(row); return acc; }, {});
        kampagneUnternehmenMap = (kamp || []).reduce((acc, row) => { acc[row.id] = row.unternehmen_id; return acc; }, {});
      }
    } catch (err) {
    }

    let filteredKoops = koops || [];
    if (!isAdmin && allowedUnternehmenIds && allowedUnternehmenIds.length > 0) {
      filteredKoops = filteredKoops.filter(k => {
        const unternehmenId = kampagneUnternehmenMap[k.kampagne_id];
        return unternehmenId && allowedUnternehmenIds.includes(unternehmenId);
      });
    }

    // Tags pro Kooperation laden für Subtitle-Anzeige im Dropdown
    let tagMap = {};
    const koopIds = filteredKoops.map(k => k.id);
    if (koopIds.length > 0) {
      try {
        const { data: tagRows } = await window.supabase
          .from('kooperation_tags')
          .select('kooperation_id, kooperation_tag_typen(name)')
          .in('kooperation_id', koopIds);
        tagMap = (tagRows || []).reduce((acc, row) => {
          const name = row.kooperation_tag_typen?.name;
          if (name) {
            if (!acc[row.kooperation_id]) acc[row.kooperation_id] = [];
            acc[row.kooperation_id].push(name);
          }
          return acc;
        }, {});
      } catch (tagErr) {
        console.warn('⚠️ Tags konnten nicht geladen werden:', tagErr);
      }
    }

    // Duplikate erkennen (gleicher name + kampagne_id) und fortlaufend nummerieren
    const duplicateCountMap = {};
    filteredKoops.forEach(k => {
      const key = `${k.name || ''}__${k.kampagne_id || ''}`;
      duplicateCountMap[key] = (duplicateCountMap[key] || 0) + 1;
    });

    const numberMap = {};
    const counterMap = {};
    const chronological = [...filteredKoops].sort((a, b) =>
      new Date(a.created_at) - new Date(b.created_at)
    );
    chronological.forEach(k => {
      const key = `${k.name || ''}__${k.kampagne_id || ''}`;
      counterMap[key] = (counterMap[key] || 0) + 1;
      if (duplicateCountMap[key] > 1) {
        numberMap[k.id] = counterMap[key];
      }
    });

    return filteredKoops.map(k => {
      const suffix = numberMap[k.id] ? ` (${numberMap[k.id]}. Kooperation)` : '';
      const baseName = k.name ? `${k.name}${suffix}` : (kampagneMap[k.kampagne_id] || k.id);
      const label = k.name && k.kampagne_id
        ? `${baseName} — ${kampagneMap[k.kampagne_id] || 'Kampagne'}`
        : baseName;

      const subtitleParts = [];
      if (tagMap[k.id]?.length) subtitleParts.push(tagMap[k.id].join(', '));
      if (mitRechnung.has(k.id)) {
        const info = abrechenbarkeit.get(k.id);
        if (info && info.soll > 0) {
          subtitleParts.push(`Bereits fakturiert: ${formatEuro(info.fakturiert)} · Noch abrechenbar: ${formatEuro(Math.max(info.rest, 0))}`);
        } else {
          subtitleParts.push('Bereits fakturiert – Soll nicht gepflegt');
        }
        if (info?.fakturiertKsk > 0) {
          subtitleParts.push(`KSK (Creator führt selbst ab): ${formatEuro(info.fakturiertKsk)}`);
        }
      }

      return {
        value: k.id,
        label,
        subtitle: subtitleParts.length > 0 ? subtitleParts.join(' · ') : null
      };
    });
  } catch (e) {
    console.error('❌ Unerwarteter Fehler beim Laden der kooperation_id Optionen:', e);
    return [];
  }
}

// Benutzeroptionen laden (Mitarbeiter, keine Kunden)
export async function loadBenutzerOptions(filter = {}) {
  if (!window.supabase) return [];
  try {
    let query = window.supabase
      .from('benutzer')
      .select('id, name, vorname, nachname, rolle')
      .neq('rolle', 'kunde')
      .neq('rolle', 'gast')
      .neq('rolle', 'archiv')
      .order('name');

    if (filter.role) {
      query = query.eq('rolle', filter.role);
    }

    const { data, error } = await query;

    if (error) {
      console.error('❌ Fehler beim Laden der Benutzer:', error);
      return [];
    }

    return (data || []).map(benutzer => ({
      value: benutzer.id,
      label: `${benutzer.vorname} ${benutzer.nachname} (${benutzer.rolle})`
    }));
  } catch (e) {
    console.error('❌ Unerwarteter Fehler beim Laden der Benutzer-Optionen:', e);
    return [];
  }
}

// Ziele-Optionen aus Lookup-Tabelle laden (statisch, kein Filter)
export async function loadZieleOptions(tableName) {
  if (!window.supabase) return [];
  try {
    const { data, error } = await window.supabase
      .from(tableName)
      .select('id, name')
      .order('sort_order');

    if (error) {
      console.error(`❌ Fehler beim Laden der Ziele aus ${tableName}:`, error);
      return [];
    }

    return (data || []).map(ziel => ({
      value: ziel.id,
      label: ziel.name
    }));
  } catch (e) {
    console.error(`❌ Unerwarteter Fehler beim Laden der Ziele aus ${tableName}:`, e);
    return [];
  }
}

// Ansprechpartneroptionen fuer das aktuell gewaehlte Unternehmen laden
export async function loadAnsprechpartnerOptions(field, form) {
  try {
    const unternehmenSelect = form?.querySelector('select[name="unternehmen_id"]');
    const unternehmenId = unternehmenSelect?.value || null;

    if (!unternehmenId) {
      return [];
    }

    const hiddenSelect = unternehmenSelect.parentNode?.querySelector('select[style*="display: none"]');
    const effectiveUnternehmenId = hiddenSelect && hiddenSelect !== unternehmenSelect
      ? hiddenSelect.value
      : unternehmenId;

    let query = window.supabase
      .from('ansprechpartner')
      .select('id, vorname, nachname, email, unternehmen_id')
      .eq('unternehmen_id', effectiveUnternehmenId)
      .order('nachname');

    const { data, error } = await query;
    if (error) {
      console.error('❌ Fehler beim Laden der Ansprechpartner:', error);
      return [];
    }

    const selectedValue = field?.value || field?.dataset?.value || null;

    return (data || []).map(ap => ({
      value: ap.id,
      label: [ap.vorname, ap.nachname, ap.email].filter(Boolean).join(' | '),
      selected: selectedValue && selectedValue === ap.id
    }));
  } catch (error) {
    console.error('❌ Unerwarteter Fehler beim Laden der Ansprechpartner:', error);
    return [];
  }
}
