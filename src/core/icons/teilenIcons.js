// teilenIcons.js
// Hugeicons des Teilen-Dropdowns (Paper „Components – Icons (Hugeicons)“): Duplizieren und Gesperrt.
// „Link kopieren“ (link-04) liegt als `produktions-link`, der Alias `link-kopieren` steht in iconDefs.js.
// 24x24, Stroke 1.5. Einbindung in iconDefs.js per Spread.

const RUND = 'stroke-linecap="round" stroke-linejoin="round"';

export const TEILEN_ICON_DEFS = {
  // copy-01 („Link für Konten“, Kopieren-Knopf am Link und am Code)
  duplizieren: {
    viewBox: '0 0 24 24',
    body: `<path ${RUND} d="M7.5 14.5C7.5 11.2 7.5 9.55 8.525 8.525C9.55 7.5 11.2 7.5 14.5 7.5C17.8 7.5 19.45 7.5 20.475 8.525C21.5 9.55 21.5 11.2 21.5 14.5C21.5 17.8 21.5 19.45 20.475 20.475C19.45 21.5 17.8 21.5 14.5 21.5C11.2 21.5 9.55 21.5 8.525 20.475C7.5 19.45 7.5 17.8 7.5 14.5Z" />`
      + `<path ${RUND} d="M7.5 16.5C6.104 16.5 5.405 16.5 4.844 16.304C3.839 15.952 3.048 15.161 2.696 14.156C2.5 13.595 2.5 12.896 2.5 11.5V9.5C2.5 6.2 2.5 4.55 3.525 3.525C4.55 2.5 6.2 2.5 9.5 2.5H11.5C12.896 2.5 13.595 2.5 14.156 2.696C15.161 3.048 15.952 3.839 16.304 4.844C16.5 5.405 16.5 6.104 16.5 7.5" />`
  },
  // square-lock-02 (Rechte fest, z. B. „Nur ansehen“ bei Zugang ohne Code)
  gesperrt: {
    viewBox: '0 0 24 24',
    body: `<path ${RUND} d="M12 14.5V17.5M13 14.5C13 15.052 12.552 15.5 12 15.5C11.448 15.5 11 15.052 11 14.5C11 13.948 11.448 13.5 12 13.5C12.552 13.5 13 13.948 13 14.5Z" />`
      + `<path ${RUND} d="M16.5 9V6.5C16.5 4.015 14.485 2 12 2C9.515 2 7.5 4.015 7.5 6.5V9" />`
      + `<path ${RUND} d="M4.268 18.845C4.493 20.515 5.876 21.823 7.56 21.901C8.976 21.966 10.415 22 12 22C13.585 22 15.024 21.966 16.44 21.901C18.124 21.823 19.507 20.515 19.732 18.845C19.879 17.755 20 16.638 20 15.5C20 14.362 19.879 13.245 19.732 12.155C19.507 10.485 18.124 9.176 16.44 9.099C15.024 9.034 13.585 9 12 9C10.415 9 8.976 9.034 7.56 9.099C5.876 9.176 4.493 10.485 4.268 12.155C4.121 13.245 4 14.362 4 15.5C4 16.638 4.121 17.755 4.268 18.845Z" />`
  }
};
