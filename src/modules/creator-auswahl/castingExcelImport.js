// castingExcelImport.js
// "Aus Excel" in der schwebenden Leiste: Datei waehlen, Zeilen pruefen, alle neuen
// Eintraege in einem Insert anlegen (Prototype-Mixin von CreatorAuswahlDetail).
// Ein Profilabruf startet nicht automatisch; bei vielen Zeilen waeren das sonst
// Dutzende Apify-Laeufe auf einmal. Der Abruf-Button jeder Zeile bleibt.

import * as XLSX from 'xlsx';
import { leererCastingEintrag } from './leererCastingEintrag.js';
import { listeHatInstagram, listeHatTiktok } from './castingDetailDrawerView.js';
import { VORLAGE_KOPF, bereiteImportVor, importZusammenfassung } from './castingExcelImportMapping.js';

export const EXCEL_IMPORT_ACTION = 'excel-import';
export const EXCEL_VORLAGE_ACTION = 'excel-vorlage';

const INSERT_BLOCK = 200;

function waehleDatei() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.xlsx,.xls,.csv';
    input.addEventListener('change', () => resolve(input.files?.[0] || null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

/** Erstes Blatt als Zeilen-Array, alle Zellen als Text */
export async function leseTabelle(file) {
  const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const blatt = workbook.Sheets[workbook.SheetNames[0]];
  if (!blatt) return [];
  return XLSX.utils.sheet_to_json(blatt, { header: 1, defval: '', raw: false, blankrows: false });
}

async function legeAn(payloads) {
  const angelegt = [];
  for (let i = 0; i < payloads.length; i += INSERT_BLOCK) {
    const { data, error } = await window.supabase
      .from('creator_auswahl_items')
      .insert(payloads.slice(i, i + INSERT_BLOCK))
      .select();
    if (error) {
      if (angelegt.length) error.angelegt = angelegt;
      throw error;
    }
    angelegt.push(...(data || []));
  }
  return angelegt;
}

export async function handleExcelImport() {
  if (this.isKunde || !this._canSourcing('create') || this._excelImportBusy) return;
  const file = await waehleDatei();
  if (!file) return;

  this._excelImportBusy = true;
  try {
    const tabelle = await leseTabelle(file);
    const vorbereitet = bereiteImportVor(tabelle, this.items, {
      tiktok: listeHatTiktok(this.liste),
      instagram: listeHatInstagram(this.liste)
    });
    if (vorbereitet.fehler) {
      window.toastSystem?.show(`${vorbereitet.fehler}. Die Vorlage zeigt die erwarteten Spalten.`, 'warning');
      return;
    }
    if (!vorbereitet.neu.length) {
      window.toastSystem?.show(importZusammenfassung({ ...vorbereitet, angelegt: 0 }), 'info');
      return;
    }

    const createdBy = window.currentUser?.id;
    const payloads = vorbereitet.neu.map((felder, index) => ({
      ...leererCastingEintrag(this.listeId, this.items.length + index, felder),
      created_by: createdBy
    }));
    const angelegt = await legeAn(payloads);
    this._uebernimmImport(angelegt);
    window.toastSystem?.show(importZusammenfassung({ ...vorbereitet, angelegt: angelegt.length }), 'success');
  } catch (error) {
    console.error('Fehler beim Excel-Import:', error);
    if (error?.angelegt?.length) this._uebernimmImport(error.angelegt);
    const teil = error?.angelegt?.length ? `${error.angelegt.length} angelegt, dann: ` : '';
    window.toastSystem?.show(`${teil}${error?.message || 'Datei konnte nicht gelesen werden'}`, 'error');
  } finally {
    this._excelImportBusy = false;
  }
}

export function _uebernimmImport(items) {
  this.items.push(...items);
  this.ensureNewItemVisible();
  this.rerenderTable();
}

export function ladeExcelVorlage() {
  const blatt = XLSX.utils.aoa_to_sheet([
    [...VORLAGE_KOPF],
    ['Max Muster', 'https://www.instagram.com/maxmuster/', '', 'max@example.com', 'Berlin', 'Passt zur Zielgruppe', '12K']
  ]);
  blatt['!cols'] = VORLAGE_KOPF.map(kopf => ({ wch: Math.max(kopf.length + 4, 18) }));
  const mappe = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(mappe, blatt, 'Creator');
  XLSX.writeFile(mappe, 'casting-vorlage.xlsx');
}

export const castingExcelImportMethods = {
  handleExcelImport,
  _uebernimmImport
};
