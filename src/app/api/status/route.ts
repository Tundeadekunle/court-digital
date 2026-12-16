import { NextResponse } from 'next/server';
import type { SystemStatus } from '@/types';

export async function GET() {
  const supabase = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  const livekit = Boolean(
    process.env.NEXT_PUBLIC_LIVEKIT_URL &&
      process.env.LIVEKIT_API_KEY &&
      process.env.LIVEKIT_API_SECRET
  );
  const aiProvider: SystemStatus['aiProvider'] = process.env.GEMINI_API_KEY
    ? 'gemini'
    : process.env.OPENAI_API_KEY
    ? 'openai'
    : 'local-engine';

  const status: SystemStatus = { supabase, livekit, aiProvider };
  return NextResponse.json(status);
}
