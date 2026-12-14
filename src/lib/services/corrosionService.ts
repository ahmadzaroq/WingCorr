import { createClient } from '@/lib/supabase/client';
import { CorrosionRecord } from '@/lib/wingcorrData';

// DB row → app model
function toRecord(row: any): CorrosionRecord {
  return {
    id: row.id,
    wingSection: row.wing_section ?? '',
    sparLocation: row.spar_location,
    ribLocation: row.rib_location,
    zone: row.zone ?? null,
    nominalThickness1: Number(row.nominal_thickness_1),
    reductionLimit1: Number(row.reduction_limit_1),
    documentRef1: row.document_ref_1,
    drawingRef1: row.drawing_ref_1 ?? '',
    lastUpdated: row.last_updated,
  };
}

// App model → DB row (for insert/update)
function toRow(record: CorrosionRecord) {
  return {
    id: record.id,
    wing_section: record.wingSection,
    spar_location: record.sparLocation,
    rib_location: record.ribLocation,
    zone: record.zone ?? null,
    nominal_thickness_1: record.nominalThickness1,
    reduction_limit_1: record.reductionLimit1,
    document_ref_1: record.documentRef1,
    drawing_ref_1: record.drawingRef1,
    last_updated: record.lastUpdated,
  };
}

export const corrosionService = {
  async getAll(): Promise<CorrosionRecord[]> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('corrosion_records')
      .select('*')
      .order('wing_section', { ascending: true })
      .order('spar_location', { ascending: true })
      .order('rib_location', { ascending: true })
      .order('zone', { ascending: true, nullsFirst: false });

    if (error) {
      console.error('Failed to fetch corrosion records:', error.message);
      return [];
    }
    return (data ?? []).map(toRecord);
  },

  async upsert(record: CorrosionRecord): Promise<CorrosionRecord | null> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('corrosion_records')
      .upsert(toRow(record), { onConflict: 'id' })
      .select()
      .single();

    if (error) {
      console.error('Failed to save corrosion record:', error.message);
      return null;
    }
    return toRecord(data);
  },

  async delete(id: string): Promise<boolean> {
    const supabase = createClient();
    const { error } = await supabase
      .from('corrosion_records')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Failed to delete corrosion record:', error.message);
      return false;
    }
    return true;
  },
};
