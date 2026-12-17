import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { resolveHidden, visibleColumns } from '../modules/creator/masterliste.js';
import { renderMasterlisteHead, renderMasterlisteRow } from '../modules/creator/masterlisteTable.js';

const mitglied = {
  memberId: 'mem-1',
  hatDatensatz: true,
  creator: {
    id: 'cr-1',
    vorname: 'Ada',
    nachname: 'Lovelace',
    name: 'Ada Lovelace',
    instagram: 'ada',
    tiktok: '',
    branchen: [],
    sprachen: [],
    creatorTypes: []
  }
};

function zelle(html, selektor) {
  const vorlage = document.createElement('template');
  vorlage.innerHTML = `<table><thead><tr>${html}</tr></thead><tbody><tr>${html}</tr></tbody></table>`;
  return vorlage.content.querySelector(selektor);
}

function css(datei) {
  return readFileSync(resolve(__dirname, `../../assets/styles/${datei}`), 'utf8');
}

describe('Masterliste: Name-Spalte im Kopf', () => {
  const columns = visibleColumns(resolveHidden(null), { canManage: true });

  it('der Kopf der Name-Spalte trägt kein cell-textarea (sonst sitzt „Name“ höher als die anderen Köpfe)', () => {
    const kopf = zelle(renderMasterlisteHead(columns), 'thead th.cp-col-name');
    expect(kopf).toBeTruthy();
    expect(kopf.classList.contains('cell-textarea')).toBe(false);
  });

  it('die Zelle der Name-Spalte trägt cell-textarea (Padding der Zeilen)', () => {
    const html = renderMasterlisteRow(mitglied, columns, 'liste-1');
    const vorlage = document.createElement('template');
    vorlage.innerHTML = `<table><tbody>${html}</tbody></table>`;
    const td = vorlage.content.querySelector('td.cp-col-name');
    expect(td).toBeTruthy();
    expect(td.classList.contains('cell-textarea')).toBe(true);
  });
});

describe('Masterliste: Tabellenkopf auf gray-50', () => {
  it('Detail und Übersicht überschreiben den weißen Kopf aus tables.css', () => {
    const regel = css('masterliste-zonen.css');
    expect(regel).toMatch(/\.masterliste-seite \.data-table\.data-table thead th,[^{]*#masterlisten-inhalt \.data-table\.data-table thead th\s*\{\s*background:\s*var\(--gray-50\);/);
  });

  it('Gast-Tabelle (Link-Zugang) nutzt denselben Grund', () => {
    const regel = css('link-zugang.css');
    expect(regel).toMatch(/\.link-zugang__tabelle th\s*\{[^}]*background:\s*var\(--gray-50\);/);
  });
});
