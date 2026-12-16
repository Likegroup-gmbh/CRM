// Spalten-Sichtbarkeit der Kooperationstabelle: eine Quelle je Seite,
// kampagneData.video_table_hidden_columns. Tabelle (auch nach Kanban -> Tabelle)
// und Drawer lesen und schreiben nur darüber (ADR 0098).

export function sichtbarkeitFuerTabelle(detail) {
  const liste = detail?.kampagneData?.video_table_hidden_columns;
  return Array.isArray(liste) ? liste : [];
}

export function sichtbarkeitUebernehmen(detail, liste) {
  const neu = Array.isArray(liste) ? liste : [];
  if (detail.kampagneData) detail.kampagneData.video_table_hidden_columns = neu;
  const table = detail.kooperationenVideoTable;
  if (!table) return;
  table.hiddenColumns = neu;
  table.refilter?.();
}
