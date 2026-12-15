// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { UploaderField } from '../core/form/fields/UploaderField.js';

function aufbauen(opts = {}) {
  const root = document.createElement('div');
  root.className = 'uploader';
  document.body.appendChild(root);
  const uploader = new UploaderField({ multiple: true, ...opts });
  uploader.mount(root);
  return { root, uploader };
}

describe('UploaderField – Listenansicht', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    URL.createObjectURL = vi.fn(() => 'blob:vorschau');
    URL.revokeObjectURL = vi.fn();
  });

  it('rendert ohne Dateien eine leere Liste statt eines Platzhaltertexts', () => {
    const { root } = aufbauen();
    expect(root.querySelector('.uploader-list').innerHTML).toBe('');
    expect(root.querySelector('.uploader-drop__titel').textContent).toBe('Dateien hierher ziehen');
  });

  it('zeigt eine neue PDF mit Dateityp-Icon, Größe und Neu-Badge', () => {
    const { root, uploader } = aufbauen();
    uploader.handleFiles([new File([new Uint8Array(2048)], 'AB.pdf', { type: 'application/pdf' })]);
    const zeile = root.querySelector('.uploader-item');
    expect(zeile.querySelector('.uploader-datei-icon--pdf')).not.toBeNull();
    expect(zeile.querySelector('.uploader-name').textContent).toBe('AB.pdf');
    expect(zeile.querySelector('.uploader-size').textContent).toBe('2 KB');
    expect(zeile.querySelector('.uploader-badge--new').textContent).toBe('Neu');
    expect(zeile.querySelector('.uploader-remove').getAttribute('aria-label')).toBe('AB.pdf entfernen');
  });

  it('markiert gespeicherte Dateien und merkt sich entfernte', () => {
    const { root, uploader } = aufbauen();
    uploader.setExistingFiles([{ id: 'd1', name: 'Alt.pdf', url: 'https://x/alt.pdf', size: 3 * 1024 * 1024 }]);
    const zeile = root.querySelector('.uploader-item--existing');
    expect(zeile.querySelector('a.uploader-name--link').getAttribute('href')).toBe('https://x/alt.pdf');
    expect(zeile.querySelector('.uploader-size').textContent).toBe('3 MB');
    expect(zeile.querySelector('.uploader-badge').textContent).toBe('Gespeichert');

    zeile.querySelector('.uploader-remove').click();
    expect(uploader.getDeletedFileIds()).toEqual(['d1']);
    expect(root.querySelector('.uploader-list').innerHTML).toBe('');
  });

  it('formatiert Größen deutsch: KB ganzzahlig, ab MB mit einer Nachkommastelle', () => {
    const { uploader } = aufbauen();
    expect(uploader.formatSize(512)).toBe('512 B');
    expect(uploader.formatSize(188006)).toBe('184 KB');
    expect(uploader.formatSize(2.45 * 1024 * 1024)).toBe('2,5 MB');
  });
});
