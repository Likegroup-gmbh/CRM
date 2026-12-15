// uploaderListe.js
// Listenansicht des UploaderField (Prototype-Mixin): eine Zeile je Datei mit
// Vorschau oder Dateityp-Icon, Name, Größe, Status und Entfernen.

import { icon } from '../../icons/IconSystem.js';

const ENTFERNEN_ICON = icon('trash-alt');
const BILD = /\.(png|jpe?g|webp|gif|avif|svg)$/i;

function dateiArt(name, type = '') {
  if (type === 'application/pdf' || /\.pdf$/i.test(name || '')) return 'pdf';
  if (type.startsWith('image/') || BILD.test(name || '')) return 'bild';
  return 'datei';
}

const ART_ICON = { pdf: 'pdf', bild: 'photo', datei: 'document' };

/**
 * @param {object} proto UploaderField.prototype
 * @param {object} opts
 * @param {string} opts.extractMarker Marker automatisch übernommener Dateien
 */
export function installUploaderListe(proto, { extractMarker }) {
  proto.renderDateiVorschau = function(src, name, type) {
    if (src) return this.renderThumb(src, name);
    const art = dateiArt(name, type);
    return `<span class="uploader-datei-icon uploader-datei-icon--${art}" aria-hidden="true">${icon(ART_ICON[art])}</span>`;
  };

  proto.renderEntfernen = function(attr, name) {
    const label = `${name || 'Datei'} entfernen`;
    return `<button type="button" class="uploader-remove uploader-remove--icon" ${attr}
              title="Entfernen" aria-label="${this.escapeHtml(label)}">${ENTFERNEN_ICON}</button>`;
  };

  proto.renderListenZeile = function({ klasse = '', vorschau, name, info, sort, entfernen }) {
    return `
      <div class="uploader-item${klasse ? ` ${klasse}` : ''}">
        ${vorschau}
        <div class="uploader-meta">
          ${name}
          <div class="uploader-meta__info">${info}</div>
        </div>
        ${sort}
        ${entfernen}
      </div>
    `;
  };

  proto.renderList = function() {
    if (!this.listEl) return;

    this.releaseObjectUrls();
    this.previewItems = [];

    const keptExisting = this.existingFiles.filter(f => !this.deletedFileIds.includes(f.id));

    if (!keptExisting.length && !this.files.length) {
      this.listEl.innerHTML = '';
      return;
    }

    if (this.variant === 'table') {
      this.renderTable(keptExisting);
      return;
    }

    const zeilen = keptExisting.map((f, idx) => {
      const name = this.escapeHtml(f.name);
      const titel = f.url
        ? `<a href="${this.escapeHtml(f.url)}" target="_blank" rel="noopener noreferrer" class="uploader-name uploader-name--link" title="${name}">${name}</a>`
        : `<span class="uploader-name" title="${name}">${name}</span>`;
      const badge = f.isTemporary
        ? '<span class="uploader-badge uploader-badge--extracted">Von der Webseite</span>'
        : '<span class="uploader-badge">Gespeichert</span>';
      return this.renderListenZeile({
        klasse: 'uploader-item--existing',
        vorschau: this.renderDateiVorschau(this.existingPreviewUrl(f), f.name),
        name: titel,
        info: `${f.size != null ? `<span class="uploader-size">${this.formatSize(f.size)}</span>` : ''}${badge}${this.renderPrimary(`existing:${f.id}`)}`,
        sort: this.renderSort('existing', idx, keptExisting.length),
        entfernen: this.renderEntfernen(`data-existing-id="${this.escapeHtml(String(f.id))}"`, f.name)
      });
    });

    this.files.forEach((f, idx) => {
      const vonWebseite = Boolean(f[extractMarker]);
      const badge = vonWebseite
        ? '<span class="uploader-badge uploader-badge--extracted">Von der Webseite</span>'
        : '<span class="uploader-badge uploader-badge--new">Neu</span>';
      const hint = vonWebseite ? '<span class="uploader-hint">Wird beim Anlegen gespeichert</span>' : '';
      const name = this.escapeHtml(f.name);
      zeilen.push(this.renderListenZeile({
        vorschau: this.renderDateiVorschau(this.previewUrlFor(f), f.name, f.type),
        name: `<span class="uploader-name" title="${name}">${name}</span>`,
        info: `<span class="uploader-size">${this.formatSize(f.size)}</span>${badge}${hint}${this.renderPrimary(`new:${idx}`)}`,
        sort: this.renderSort('new', idx, this.files.length),
        entfernen: this.renderEntfernen(`data-index="${idx}"`, f.name)
      }));
    });

    this.listEl.innerHTML = zeilen.join('');
    this.bindRemove();
    this.bindSortAndPrimary(keptExisting);
  };
}
