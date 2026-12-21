// Tabs einer Kooperation im Dashboard (PRD 3): ein Tab erscheint nur, wenn es dafür etwas gibt.
// Rechnungen steht immer da, notfalls mit dem Sperrgrund. Zahl = Aufgaben, bei denen der Creator dran ist.

import type { Admin } from './daten.ts';
import type { KoopRow } from './zugriff.ts';
import { vertragOffen, vertragZustand } from './vertragAnsicht.ts';
import type { VertragRow } from './vertragAnsicht.ts';
import { videosDran } from './videos.ts';
import { rechnungenDran } from './rechnungen.ts';
import { skripteDerKooperation } from './skripte.ts';
import { konzepteSichtbar } from './konzepte.ts';
import { insightsTab } from './insights.ts';

export interface Tab {
  key: string;
  label: string;
  zahl: number;
}

export async function kooperationsTabs(admin: Admin, koop: KoopRow, vertrag: VertragRow | null): Promise<Tab[]> {
  const tabs: Tab[] = [{ key: 'briefing', label: 'Briefing', zahl: 0 }];
  if (vertrag) tabs.push({ key: 'vertrag', label: 'Vertrag', zahl: vertragOffen(vertragZustand(vertrag)) ? 1 : 0 });
  const [konzepte, skripte, videos, insights, rechnungen] = await Promise.all([
    konzepteSichtbar(admin, koop),
    skripteDerKooperation(admin, koop.id),
    videosDran(admin, koop, vertrag),
    insightsTab(admin, koop),
    rechnungenDran(admin, koop.id),
  ]);
  if (konzepte) tabs.push({ key: 'konzepte', label: 'Konzepte', zahl: 0 });
  if (skripte.length) tabs.push({ key: 'skripte', label: 'Skripte', zahl: 0 });
  if (videos !== null) tabs.push({ key: 'videos', label: 'Videos', zahl: videos });
  if (insights !== null) tabs.push({ key: 'insights', label: 'Insights', zahl: insights });
  tabs.push({ key: 'rechnungen', label: 'Rechnungen', zahl: rechnungen });
  return tabs;
}
