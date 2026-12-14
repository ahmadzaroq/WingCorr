// BACKEND INTEGRATION POINT: Replace this module with API calls to fetch
// corrosion limit records from your database (e.g., GET /api/corrosion-records)

export interface CorrosionRecord {
  id: string;
  wingSection: string;
  sparLocation: string;
  ribLocation: string;
  zone?: string | null; // 'Forward' | 'Aft' | null (null for non-Reinforcement Plate records)
  nominalThickness1: number;
  reductionLimit1: number;
  documentRef1: string;
  drawingRef1: string;
  lastUpdated: string;
}

// Helper: get unique wing sections from records
export function getWingSections(records: CorrosionRecord[]): string[] {
  const sections = [...new Set(records.map((r) => r.wingSection))];
  return sections.sort();
}

// Helper: get spars for a given wing section
export function getSparsForWingSection(records: CorrosionRecord[], wingSection: string): string[] {
  const spars = [
    ...new Set(
      records.filter((r) => r.wingSection === wingSection).map((r) => r.sparLocation)
    ),
  ];
  return spars.sort();
}

// Helper: get ribs for a given wing section + spar
export function getRibsForSpar(records: CorrosionRecord[], sparLocation: string, wingSection?: string): string[] {
  const filtered = wingSection
    ? records.filter((r) => r.wingSection === wingSection && r.sparLocation === sparLocation)
    : records.filter((r) => r.sparLocation === sparLocation);
  const ribs = [...new Set(filtered.map((r) => r.ribLocation))];
  return ribs.sort();
}

// Helper: find a specific record by wing section + spar + rib + optional zone
export function findRecord(
  records: CorrosionRecord[],
  sparLocation: string,
  ribLocation: string,
  wingSection?: string,
  zone?: string | null
): CorrosionRecord | undefined {
  if (wingSection) {
    return records.find(
      (r) =>
        r.wingSection === wingSection &&
        r.sparLocation === sparLocation &&
        r.ribLocation === ribLocation &&
        (zone != null ? r.zone === zone : true)
    );
  }
  return records.find(
    (r) =>
      r.sparLocation === sparLocation &&
      r.ribLocation === ribLocation &&
      (zone != null ? r.zone === zone : true)
  );
}

export const INITIAL_RECORDS: CorrosionRecord[] = [];

export const SPAR_LOCATIONS = [
  'Front Spar',
  'Rear Spar',
  'Intermediate Spar',
  'Lower Skin Panel',
  'Upper Skin Panel',
];

export const PLATE_ZONES = ['Forward', 'Aft'] as const;
export type PlateZone = typeof PLATE_ZONES[number];