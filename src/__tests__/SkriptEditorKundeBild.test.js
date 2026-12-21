// SkriptEditorKundeBild.test.js
// Kunde und Share-Gast mit Bearbeiten-Recht: Toolbar ausgegraut bis auf
// Bild einfuegen; eigene Bilder (extern) per RPC einfuegen, Breite, entfernen.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../modules/skripte/SkripteService.js', () => ({
  skripteService: {
    saveDokumentBloecke: vi.fn(),
    loadDokumentBloecke: vi.fn(),
    skriptBildUrl: vi.fn((pfad) => `https://cdn/${pfad}`),
    uploadSkriptBild: vi.fn(),
    externBildEinfuegen: vi.fn(),
    externBildBreite: vi.fn(),
    externBildEntfernen: vi.fn(),
    quittiereUploadPruefung: vi.fn(async () => {})
  }
}));

vi.mock('../modules/skripte/editor/dokument/skriptBild.js', async (importOriginal) => ({
  ...(await importOriginal()),
  verkleinereBild: vi.fn(async (file) => ({ blob: file, breite: 800, hoehe: 600 }))
}));

import { skripteService } from '../modules/skripte/SkripteService.js';
import { SkriptEditorBlocks } from '../modules/skripte/editor/SkriptEditorBlocks.js';
import { SkriptEditorToolbar, toolbarHtml } from '../modules/skripte/editor/SkriptEditorToolbar.js';
import { SkriptEditorView } from '../modules/skripte/editor/SkriptEditorViewCore.js';
import { dokumentHtml } from '../modules/skripte/editor/dokument/blockRenderer.js';
import { SKRIPT_TABELLE_ID, normalisiereBloecke } from '../modules/skripte/editor/dokument/blockModell.js';

const TABELLE = { id: SKRIPT_TABELLE_ID, typ: 'skript_tabelle' };
const EIGENES = { id: 'b1', typ: 'bild', pfad: 's1/a.webp', breite: 'mittel', extern: true };
const TEAM_BILD = { id: 'b2', typ: 'bild', pfad: 's1/b.webp', breite: 'voll' };

function setup(bloecke) {
  const skript = { id: 's1', dokument_bloecke: bloecke, dokument_bloecke_rev: 2 };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const view = { skript, kannBloeckeEditieren: false, kannBilderEinfuegen: true, siehtInterneBloecke: false };
  const blocks = new SkriptEditorBlocks(view);
  const toolbar = new SkriptEditorToolbar(view, blocks);
  view._toolbar = toolbar;
  blocks.sync(skript);
  container.innerHTML = `<div class="skripte-editor">${toolbar.html({ nurBild: true })}${dokumentHtml(skript.dokument_bloecke, {
    editierbar: false, mitIntern: false, skriptTabelleHtml: '<table id="grid"></table>'
  })}</div>`;
  blocks.attach(container);
  toolbar.attach(container);
  return { skript, container, blocks, toolbar };
}

const knopf = (c, tb) => c.querySelector(`[data-tb="${tb}"]`);

beforeEach(() => {
  Object.values(skripteService).forEach((fn) => fn.mockClear?.());
  window.toastSystem = { error: vi.fn(), info: vi.fn(), success: vi.fn() };
  window.confirmationModal = { open: vi.fn(async () => ({ confirmed: true })) };
});

afterEach(() => {
  document.body.innerHTML = '';
  delete window.isKunde;
  delete window.isInternal;
  delete window.canEdit;
  delete window.permissionSystem;
  delete window.guestShare;
});

describe('Toolbar nurBild', () => {
  it('graut alles aus ausser Bild einfuegen, ohne Intern-Schalter', () => {
    const el = document.createElement('div');
    el.innerHTML = toolbarHtml({ nurBild: true });
    const aktiv = [...el.querySelectorAll('button[data-tb]:not([disabled])')].map((b) => b.dataset.tb);
    expect(aktiv.filter((tb) => tb !== 'breite')).toEqual(['bild', 'entfernen']);
    expect(el.querySelector('[data-tb-typ]').disabled).toBe(true);
    expect(el.querySelector('[data-tb="fett"]').disabled).toBe(true);
    expect(el.querySelector('[data-tb="intern"]')).toBeNull();
    expect(el.querySelector('.skripte-editor-toolbar--nur-bild')).not.toBeNull();
  });

  it('Team-Toolbar bleibt unveraendert', () => {
    const el = document.createElement('div');
    el.innerHTML = toolbarHtml();
    expect(el.querySelector('[data-tb="fett"]').disabled).toBe(false);
    expect(el.querySelector('[data-tb="intern"]')).not.toBeNull();
    expect(el.querySelector('[data-tb="entfernen"]')).toBeNull();
  });

  it('Bild-Gruppe nur am eigenen Bild', () => {
    const { container, blocks } = setup([TABELLE, EIGENES, TEAM_BILD]);
    const gruppe = container.querySelector('[data-tb-bild]');
    expect(gruppe.hidden).toBe(true);
    container.querySelector('[data-block-id="b2"] img').click();
    expect(blocks.aktiverBlockId).toBe(null);
    expect(gruppe.hidden).toBe(true);
    container.querySelector('[data-block-id="b1"] img').click();
    expect(blocks.aktiverBlockId).toBe('b1');
    expect(gruppe.hidden).toBe(false);
    expect(container.querySelector('[data-breite="mittel"]').classList.contains('is-aktiv')).toBe(true);
  });
});

describe('Extern-Bilder per RPC', () => {
  it('Einfuegen laedt hoch, ruft den RPC statt saveDokumentBloecke und rendert', async () => {
    const { container, blocks, skript } = setup([TABELLE]);
    skripteService.uploadSkriptBild.mockResolvedValue('s1/neu.webp');
    skripteService.externBildEinfuegen.mockResolvedValue({
      bloecke: [TABELLE, { id: 'n1', typ: 'bild', pfad: 's1/neu.webp', breite: 'mittel', extern: true }],
      rev: 3
    });
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    await blocks.externBilderEinfuegen([file]);
    expect(skripteService.externBildEinfuegen).toHaveBeenCalledWith('s1', {
      pfad: 's1/neu.webp', breitePx: 800, hoehePx: 600, nachId: null
    });
    expect(skripteService.saveDokumentBloecke).not.toHaveBeenCalled();
    expect(skript.dokument_bloecke_rev).toBe(3);
    expect(blocks.aktiverBlockId).toBe('n1');
    expect(container.querySelector('[data-block-id="n1"][data-extern] img')).not.toBeNull();
    expect(container.querySelector('#ed-dokument').classList.contains('is-nur-bild')).toBe(true);
  });

  it('Breite und Entfernen ueber die Toolbar am eigenen Bild', async () => {
    const { container, blocks } = setup([TABELLE, EIGENES]);
    container.querySelector('[data-block-id="b1"] img').click();
    skripteService.externBildBreite.mockResolvedValue({ bloecke: [TABELLE, { ...EIGENES, breite: 'voll' }], rev: 3 });
    container.querySelector('[data-breite="voll"]').click();
    await vi.waitFor(() => expect(skripteService.externBildBreite).toHaveBeenCalledWith('s1', 'b1', 'voll'));
    await vi.waitFor(() => expect(blocks.bloecke.find((b) => b.id === 'b1').breite).toBe('voll'));

    skripteService.externBildEntfernen.mockResolvedValue({ bloecke: null, rev: 4 });
    knopf(container, 'entfernen').click();
    await vi.waitFor(() => expect(skripteService.externBildEntfernen).toHaveBeenCalledWith('s1', 'b1'));
    await vi.waitFor(() => expect(container.querySelector('[data-block-id="b1"]')).toBeNull());
    expect(blocks.aktiverBlockId).toBe(null);
  });

  it('Entfernen abgebrochen ruft keinen RPC', async () => {
    const { blocks } = setup([TABELLE, EIGENES]);
    window.confirmationModal.open.mockResolvedValue({ confirmed: false });
    await blocks.externBildEntfernen('b1');
    expect(skripteService.externBildEntfernen).not.toHaveBeenCalled();
  });
});

describe('blockModell: extern', () => {
  it('normalisiereBloecke behaelt extern nur bei true', () => {
    const [, eigen, team] = normalisiereBloecke([TABELLE, EIGENES, { ...TEAM_BILD, extern: 'ja' }]);
    expect(eigen.extern).toBe(true);
    expect('extern' in team).toBe(false);
  });
});

describe('SkriptEditorView.kannBilderEinfuegen', () => {
  const view = () => Object.assign(Object.create(SkriptEditorView.prototype), { skript: { id: 's1' } });

  it('Kunde: ja', () => {
    window.isKunde = () => true;
    window.isInternal = () => false;
    expect(view().kannBilderEinfuegen).toBe(true);
  });

  it('Gast mit Bearbeiten-Recht: ja, mit Ansehen: nein', () => {
    window.permissionSystem = { isGast: true };
    window.guestShare = { rechte: 'feedback' };
    expect(view().kannBilderEinfuegen).toBe(true);
    window.guestShare = { rechte: 'ansehen' };
    expect(view().kannBilderEinfuegen).toBe(false);
  });

  it('Team mit Edit-Recht: nein (volle Toolbar), Investor (view-only): nein', () => {
    window.isInternal = () => true;
    window.canEdit = () => true;
    expect(view().kannBilderEinfuegen).toBe(false);
    window.canEdit = () => false;
    expect(view().kannBilderEinfuegen).toBe(false);
  });
});
