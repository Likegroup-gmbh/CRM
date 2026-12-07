import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { VideoTableUIHelpers } from '../modules/kampagne/VideoTableUIHelpers.js';

function rect(top, bottom, left = 0, width = 800) {
  return () => ({ top, bottom, left, width, right: left + width, height: bottom - top });
}

function aufbauen({ gridBottom, tabsTop }) {
  document.body.innerHTML = `
    <div class="main-wrapper">
      <div class="workflow-pane">
        <div class="grid-wrapper"><table class="kooperation-video-grid"></table></div>
        <div class="kampagne-filter-tabs"></div>
      </div>
    </div>`;
  const grid = document.querySelector('.grid-wrapper');
  const table = document.querySelector('.kooperation-video-grid');
  grid.getBoundingClientRect = rect(100, gridBottom);
  document.querySelector('.kampagne-filter-tabs').getBoundingClientRect = rect(tabsTop, tabsTop + 30);
  Object.defineProperty(grid, 'clientWidth', { value: 800 });
  Object.defineProperty(table, 'scrollWidth', { value: 2000 });
}

const bar = () => document.getElementById('floating-scrollbar-kampagne');

describe('Kooperationstabelle – schwebende Leiste', () => {
  let helpers;

  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true });
    helpers = new VideoTableUIHelpers({});
  });

  afterEach(() => {
    helpers.destroy();
    document.body.innerHTML = '';
    vi.unstubAllGlobals();
  });

  it('bleibt aus, wenn die native Leiste über den Reitern zu sehen ist', () => {
    aufbauen({ gridBottom: 560, tabsTop: 560 });
    helpers.initFloatingScrollbar();
    expect(bar().classList.contains('visible')).toBe(false);
  });

  it('springt ein, wenn die native Leiste hinter den Reitern liegt, und sitzt über ihnen', () => {
    aufbauen({ gridBottom: 900, tabsTop: 560 });
    helpers.initFloatingScrollbar();
    expect(bar().classList.contains('visible')).toBe(true);
    expect(bar().style.bottom).toBe('40px');
  });
});
