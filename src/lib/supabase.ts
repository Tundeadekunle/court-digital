import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CourtCase, PrecedentItem } from '@/types';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!cachedClient) {
    cachedClient = createClient(supabaseUrl, supabaseAnonKey, {
      realtime: {
        params: {
          eventsPerSecond: 15,
        },
      },
    });
  }
  return cachedClient;
}

export async function fetchCloudCases(): Promise<CourtCase[] | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from('court_cases')
    .select('payload')
    .order('created_at', { ascending: false })
    .limit(40);

  if (error || !data || data.length === 0) return null;
  return data.map((row) => row.payload as CourtCase);
}

export async function upsertCloudCase(courtCase: CourtCase): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.from('court_cases').upsert({
    id: courtCase.id,
    category: courtCase.category,
    court_name: courtCase.courtName,
    status: courtCase.status,
    mode: courtCase.mode,
    title: courtCase.title,
    plaintiff_handle: courtCase.plaintiffHandle,
    defense_handle: courtCase.defenseHandle,
    judge_name: courtCase.judgeName,
    guilty_pct: courtCase.guiltyPct,
    gallery_count: courtCase.galleryCount,
    upvotes: courtCase.upvotes,
    proposed_sentence: courtCase.proposedSentence,
    payload: courtCase,
  });
}

export async function fetchCloudPrecedents(): Promise<PrecedentItem[] | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data, error } = await client
    .from('court_precedents')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (error || !data || data.length === 0) return null;
  return data.map((row) => ({
    id: row.id,
    category: row.category,
    courtName: row.court_name,
    title: row.title,
    summary: row.summary,
    ruling: row.ruling,
    pct: row.pct,
    citations: row.citations,
    sentence: row.sentence,
  })) as PrecedentItem[];
}

export async function upsertCloudPrecedent(p: PrecedentItem): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.from('court_precedents').upsert({
    id: p.id,
    category: p.category,
    court_name: p.courtName,
    title: p.title,
    summary: p.summary,
    ruling: p.ruling,
    pct: p.pct,
    citations: p.citations,
    sentence: p.sentence,
  });
}
