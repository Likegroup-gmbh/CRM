// FilterDropdownEvents.js
// Event-Handling und DOM-Interaktion für das FilterDropdown.

export function bindGlobalEvents(ctx) {
  if (ctx._eventsBound) return;
  ctx._eventsBound = true;

  ctx._clickHandler = (e) => {
    // --- Submenu Apply ---
    const applyBtn = e.target.closest('.filter-submenu-apply');
    if (applyBtn) {
      e.preventDefault();
      e.stopPropagation();
      const submenu = applyBtn.closest('.filter-submenu');
      if (!submenu) return;
      const { filterId, entityType } = submenu.dataset;
      if (filterId && entityType) {
        ctx.applyFilterFromSubmenu(entityType, filterId, submenu);
      }
      return;
    }

    // --- Toggle Button ---
    const toggle = e.target.closest('.filter-dropdown-toggle');
    if (toggle) {
      e.preventDefault();
      e.stopImmediatePropagation();
      toggleDropdown(ctx, toggle);
      return;
    }

    // --- Close Button ---
    if (e.target.closest('.filter-dropdown-close')) {
      e.preventDefault();
      closeAllDropdowns();
      return;
    }

    // --- Erweiterte Filter ein-/ausklappen ---
    const advancedToggle = e.target.closest('.filter-advanced-toggle');
    if (advancedToggle) {
      e.preventDefault();
      e.stopPropagation();
      const block = advancedToggle.nextElementSibling;
      const willShow = !block?.classList.contains('show');
      block?.classList.toggle('show', willShow);
      advancedToggle.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      advancedToggle.textContent = willShow ? 'Weniger anzeigen' : 'Mehr anzeigen';
      return;
    }

    // --- Filter-Option → Submenu öffnen ---
    const filterOption = e.target.closest('.filter-option');
    if (filterOption) {
      e.preventDefault();
      e.stopPropagation();
      showFilterSubmenu(ctx, filterOption);
      return;
    }

    // --- Klick außerhalb → schließen (Tags im Button verarbeitet filterTags.js) ---
    if (!e.target.isConnected) return;
    if (!e.target.closest('.filter-dropdown-container') && !e.target.closest('.filter-submenu')) {
      closeAllDropdowns();
    }
  };

  document.addEventListener('click', ctx._clickHandler);
}

// ---------------------------------------------------------------------------
// Dropdown öffnen / schließen
// ---------------------------------------------------------------------------

export function toggleDropdown(ctx, toggleButton) {
  const container = toggleButton.closest('.filter-dropdown-container');
  const dropdown = container?.querySelector('.filter-dropdown');
  const isOpen = dropdown?.classList.contains('show');

  closeAllDropdowns();

  if (!isOpen && dropdown) {
    dropdown.classList.add('show');
    toggleButton.setAttribute('aria-expanded', 'true');
    positionDropdown(dropdown, toggleButton);
  }
}

export function positionDropdown(dropdown, toggle) {
  const toggleRect = toggle.getBoundingClientRect();
  const viewportHeight = window.innerHeight;
  const dropdownHeight = dropdown.offsetHeight;
  const spaceBelow = viewportHeight - toggleRect.bottom;

  if (spaceBelow < dropdownHeight && toggleRect.top > dropdownHeight) {
    dropdown.style.bottom = '100%';
    dropdown.style.top = 'auto';
    dropdown.style.marginBottom = '8px';
  } else {
    dropdown.style.top = '100%';
    dropdown.style.bottom = 'auto';
    dropdown.style.marginTop = '8px';
  }
}

export function closeAllDropdowns() {
  document.querySelectorAll('.filter-dropdown.show').forEach(d => {
    d.classList.remove('show', 'filter-dropdown--side');
    d.style.position = '';
    d.style.right = '';
    d.style.left = '';
    d.style.top = '';
    d.style.bottom = '';
    d.style.marginTop = '';
  });
  document.querySelectorAll('.filter-dropdown-toggle').forEach(t => t.setAttribute('aria-expanded', 'false'));
  document.querySelectorAll('.filter-submenu').forEach(s => s.remove());
}

/** Tag im Filter-Button angeklickt: Dropdown auf, bei filterId gleich dessen Submenu. */
export async function openDropdownForFilter(ctx, entityType, filterId) {
  const container = ctx.instances.get(entityType)?.containerElement;
  const dropdown = container?.querySelector('.filter-dropdown');
  const toggle = container?.querySelector('.filter-dropdown-toggle');
  if (!dropdown) return;

  closeAllDropdowns();
  dropdown.classList.add('show');
  toggle?.setAttribute('aria-expanded', 'true');
  // Kampagnen-Liste blendet den Toggle aus, dann richtet sich das Dropdown an den Tags aus
  const anchor = toggle?.offsetParent ? toggle : container.querySelector('.filter-trigger');
  if (anchor) positionDropdown(dropdown, anchor);
  if (!filterId) return;

  const option = [...dropdown.querySelectorAll('.filter-option')].find((el) => el.dataset.filterId === filterId);
  if (!option) return;
  const advanced = option.closest('.filter-advanced-options');
  if (advanced && !advanced.classList.contains('show')) {
    advanced.classList.add('show');
    const advancedToggle = advanced.previousElementSibling;
    advancedToggle?.setAttribute('aria-expanded', 'true');
    if (advancedToggle) advancedToggle.textContent = 'Weniger anzeigen';
  }
  await showFilterSubmenu(ctx, option);
}

export function openDropdownAt(ctx, entityType, anchorEl) {
  const instance = ctx.instances.get(entityType);
  const container = instance?.containerElement;
  const dropdown = container?.querySelector('.filter-dropdown');
  const toggle = container?.querySelector('.filter-dropdown-toggle');
  if (!dropdown || !anchorEl) return;

  closeAllDropdowns();
  dropdown.classList.add('show', 'filter-dropdown--side');
  toggle?.setAttribute('aria-expanded', 'true');

  // Panel klappt seitlich (links) vom Anker aus, statt die Leiste darunter
  // zu ueberlagern – gleiches Muster wie das Sortierung-Submenu (right: 100%).
  const rect = anchorEl.getBoundingClientRect();
  const gap = 8;
  const panelWidth = dropdown.offsetWidth || 320;
  const panelHeight = dropdown.offsetHeight || 0;
  const right = Math.min(
    Math.max(gap, window.innerWidth - rect.left + gap),
    Math.max(gap, window.innerWidth - panelWidth - gap)
  );
  const top = panelHeight
    ? Math.min(rect.top, Math.max(gap, window.innerHeight - panelHeight - gap))
    : rect.top;

  dropdown.style.position = 'fixed';
  dropdown.style.right = `${right}px`;
  dropdown.style.left = 'auto';
  dropdown.style.top = `${top}px`;
  dropdown.style.bottom = 'auto';
  dropdown.style.marginTop = '0';
}

// ---------------------------------------------------------------------------
// Submenu anzeigen / positionieren
// ---------------------------------------------------------------------------

export async function showFilterSubmenu(ctx, filterOption) {
  const container = filterOption.closest('.filter-dropdown-container');
  const entityType = container?.dataset.entityType;
  const filterId = filterOption.dataset.filterId;
  if (!entityType || !filterId) return;

  document.querySelectorAll('.filter-submenu').forEach(s => s.remove());

  const instance = ctx.instances.get(entityType);
  const filterConfig = instance?.config.filters.find(f => f.id === filterId);
  if (!filterConfig) return;

  const submenu = document.createElement('div');
  submenu.className = 'filter-submenu';
  submenu.dataset.filterId = filterId;
  submenu.dataset.entityType = entityType;
  submenu.innerHTML = await ctx.renderFilterSubmenu(filterConfig, entityType);

  document.body.appendChild(submenu);
  positionSubmenu(submenu, filterOption);
  submenu.querySelector('[data-filter-search]')?.addEventListener('input', (event) => {
    const query = event.target.value.trim().toLowerCase();
    submenu.querySelectorAll('.filter-checkbox-option').forEach((label) => {
      label.hidden = Boolean(query) && !label.textContent.toLowerCase().includes(query);
    });
  });

  const firstInput = submenu.querySelector('input, select');
  if (firstInput) setTimeout(() => firstInput.focus(), 50);
}

export function positionSubmenu(submenu, filterOption) {
  const optionRect = filterOption.getBoundingClientRect();
  const submenuWidth = submenu.offsetWidth;
  const submenuHeight = submenu.offsetHeight;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;

  let left = optionRect.right + 8;
  let top = optionRect.top;

  if (left + submenuWidth > viewportWidth - 20) {
    left = optionRect.left - submenuWidth - 8;
  }
  if (top + submenuHeight > viewportHeight - 20) {
    top = Math.max(20, viewportHeight - submenuHeight - 20);
  }

  submenu.style.left = `${left}px`;
  submenu.style.top = `${top}px`;
}
