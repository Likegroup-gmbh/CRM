// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { ActionsDropdown } from '../core/ActionsDropdown.js';
import { renderToolbarMenu, renderToolbarMenuItem } from '../core/components/ToolbarMenu.js';

function setup(onShare = vi.fn()) {
  document.body.innerHTML = `<div id="seite">${renderToolbarMenu({
    toggleId: 'plus',
    itemsHtml: `
      ${renderToolbarMenuItem({ id: 'teilen', label: 'Teilen' })}
      <label class="action-submenu"><input id="tkp" type="text"></label>`
  })}</div>`;
  document.getElementById('teilen').addEventListener('click', onShare);
  const dd = new ActionsDropdown();
  dd.bindGlobalEvents();
  return dd;
}

afterEach(() => {
  document.body.innerHTML = '';
  delete window.matchMedia;
});

describe('Toolbar-Plus-Menue als Live-Portal', () => {
  it('hebt das echte Dropdown ins Portal und stellt es beim Schliessen zurueck', () => {
    window.matchMedia = () => ({ matches: true });
    const dd = setup();
    const toggle = document.getElementById('plus');
    const dropdown = document.querySelector('.toolbar-menu .actions-dropdown');
    const eingabe = document.getElementById('tkp');

    dd.toggleDropdown(toggle);
    expect(dropdown.classList.contains('actions-dropdown-portal')).toBe(true);
    expect(dropdown.parentElement).toBe(document.body);
    expect(document.getElementById('tkp')).toBe(eingabe);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    dd.closeAllDropdowns({ immediate: true });
    expect(dropdown.parentElement.classList.contains('toolbar-menu')).toBe(true);
    expect(dropdown.className).toBe('actions-dropdown');
    expect(dropdown.hasAttribute('style')).toBe(false);
    expect(dropdown.querySelector('[data-menu-item]')).toBeNull();
    expect(toggle.nextElementSibling).toBe(dropdown);
  });

  it('Eintrag behaelt seinen Listener und schliesst das Menue', () => {
    window.matchMedia = () => ({ matches: true });
    const onShare = vi.fn();
    const dd = setup(onShare);
    const toggle = document.getElementById('plus');

    dd.toggleDropdown(toggle);
    document.getElementById('teilen').click();

    expect(onShare).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.actions-dropdown-portal')).toBeNull();
    expect(document.querySelector('.toolbar-menu .actions-dropdown')).not.toBeNull();
  });

  it('Eingabezeile schliesst das Menue nicht und laesst sich erneut oeffnen', () => {
    window.matchMedia = () => ({ matches: true });
    const dd = setup();
    const toggle = document.getElementById('plus');

    dd.toggleDropdown(toggle);
    document.getElementById('tkp').click();
    expect(document.querySelector('.actions-dropdown-portal')).not.toBeNull();

    dd.closeAllDropdowns({ immediate: true });
    dd.toggleDropdown(toggle);
    expect(document.querySelectorAll('.actions-dropdown-portal')).toHaveLength(1);
  });
});
