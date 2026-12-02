import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bindEmbedChromeClicks,
  clearEmbedChrome,
  embedChromeById,
  renderEmbedChrome,
  setEmbedChrome
} from '../core/list/embedChrome.js';

function fakeList(mountRoot) {
  return {
    searchQuery: 'Senf',
    byId: (id) => mountRoot.querySelector(`#${id}`)
  };
}

describe('Eingebettete Liste mit Titelzeile und Topbar', () => {
  let pane;
  let viewRoot;
  let chromeRoot;
  let list;

  beforeEach(() => {
    document.body.innerHTML = '<div id="view"></div><div id="chrome"></div><div id="pane"></div>';
    pane = document.getElementById('pane');
    viewRoot = document.getElementById('view');
    chromeRoot = document.getElementById('chrome');
    list = fakeList(pane);
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('ist ohne Zonen aus', () => {
    setEmbedChrome(list, {});
    expect(list.embedChrome).toBeNull();
    setEmbedChrome(list);
    expect(list.embedChrome).toBeNull();
  });

  it('legt Suche, Sortierung und Filter in die Titelzeile, Aktionen in die Topbar', () => {
    setEmbedChrome(list, { viewRoot, chromeRoot });
    renderEmbedChrome(list, { entity: 'produkt', placeholder: 'Produkt suchen...', actionsHtml: '<button id="neu">Neu</button>' });

    expect(viewRoot.querySelector('#produkt-search-input').value).toBe('Senf');
    expect(embedChromeById(list, 'sort-dropdown-container').parentElement).toBe(viewRoot);
    expect(embedChromeById(list, 'filter-dropdown-container')).not.toBeNull();
    expect(embedChromeById(list, 'neu').parentElement).toBe(chromeRoot);
  });

  it('findet zuerst im Pane und leitet Topbar-Klicks an den Handler', () => {
    pane.innerHTML = '<div id="sort-dropdown-container" data-pane></div>';
    setEmbedChrome(list, { viewRoot, chromeRoot });
    renderEmbedChrome(list, { entity: 'persona', placeholder: '', actionsHtml: '<button id="neu"></button>' });
    expect(embedChromeById(list, 'sort-dropdown-container').hasAttribute('data-pane')).toBe(true);

    const handler = vi.fn();
    const ctrl = new AbortController();
    bindEmbedChromeClicks(list, handler, ctrl.signal);
    chromeRoot.querySelector('#neu').click();
    ctrl.abort();
    chromeRoot.querySelector('#neu').click();
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('leert beide Zonen beim Abbau', () => {
    setEmbedChrome(list, { viewRoot, chromeRoot });
    renderEmbedChrome(list, { entity: 'produkt', placeholder: '', actionsHtml: '<button></button>' });
    clearEmbedChrome(list);

    expect(viewRoot.innerHTML).toBe('');
    expect(chromeRoot.innerHTML).toBe('');
    expect(list.embedChrome).toBeNull();
    expect(() => clearEmbedChrome(list)).not.toThrow();
  });
});
