// Größe pro Beleg-Datei in der Rechnungserstellung (Rechnung und Contracting-Rechnung).
// Creator schicken mehrere Belege in einer PDF; die ist schnell größer als 10 MB.
// Der Upload geht in Stücken direkt nach SharePoint, der Server erlaubt bis 200 MB
// (MAX_BYTES in netlify/functions/_shared/ablage/dokument.js) und das Limit gilt nur hier im Client.

export const BELEG_MAX_BYTES = 50 * 1024 * 1024;
