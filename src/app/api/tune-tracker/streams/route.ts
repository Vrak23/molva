import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isRequestAuthenticated } from '@/lib/auth';
import {
  computeStreamsForTracks,
  getDefaultRangeForPlaylist,
  getUnifiedHistoryCached,
} from '@/lib/tune-tracker-streams';

const DEFAULT_SUPABASE_URL = 'https://znbihwazambtwjwizmsn.supabase.co';
const DEFAULT_ANON_KEY = 'sb_publishable_C7JjbD4TMFzBGysYO835GQ_s1rRzvm-';

export const dynamic = 'force-dynamic';

function getSupabase(useDefault = false) {
  if (useDefault) {
    return createClient(DEFAULT_SUPABASE_URL, DEFAULT_ANON_KEY);
  }
  const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/^["']|["']$/g, '');
  const envKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim().replace(/^["']|["']$/g, '');

  const url = (envUrl && envUrl.startsWith('https://')) ? envUrl : DEFAULT_SUPABASE_URL;
  const key = (envKey && (envKey.startsWith('sb_publishable_') || envKey.startsWith('eyJ')))
    ? envKey
    : DEFAULT_ANON_KEY;

  return createClient(url, key);
}

async function fetchListensInRange(rangeStart: string, rangeEnd: string) {
  // Si todo el rango es anterior a 2026-10-16, no hay filas en spotitracker_listens
  if (rangeEnd < '2026-10-16') return [];

  const startIso = `${rangeStart}T00:00:00-05:00`;
  const endIso = `${rangeEnd}T23:59:59-05:00`;
  let supabase = getSupabase();

  const all: any[] = [];
  let from = 0;
  const pageSize = 1000;

  while (from < 10000) {
    let { data, error } = await supabase
      .from('spotitracker_listens')
      .select('played_at,track_name,artist_name,spotify_track_id')
      .gte('played_at', startIso)
      .lte('played_at', endIso)
      .range(from, from + pageSize - 1);

    if (error && (error.message.includes('Invalid API key') || error.code === 'PGRST301')) {
      supabase = getSupabase(true);
      const retry = await supabase
        .from('spotitracker_listens')
        .select('played_at,track_name,artist_name,spotify_track_id')
        .gte('played_at', startIso)
        .lte('played_at', endIso)
        .range(from, from + pageSize - 1);
      data = retry.data;
      error = retry.error;
    }

    if (error || !data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

export async function POST(req: NextRequest) {
  try {
    if (!isRequestAuthenticated(req)) {
      return NextResponse.json(
        { success: false, error: 'No autorizado. Inicia sesión en el Estudio.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    const tracks = Array.isArray(body?.tracks) ? body.tracks : [];
    const allowYearFallback = body?.allowYearFallback !== false;

    const fallbackRange = getDefaultRangeForPlaylist({
      releaseType: body?.release_type,
      releaseDate: body?.release_date,
      cycleYear: body?.cycle_year,
      cycleHalf: body?.cycle_half,
      title: body?.title,
    });

    const rangeStart = String(body?.range_start || fallbackRange?.range_start || '').trim();
    const rangeEnd = String(body?.range_end || fallbackRange?.range_end || '').trim();

    if (!rangeStart || !rangeEnd) {
      return NextResponse.json(
        { success: false, error: 'Debes indicar fecha de inicio y fin para calcular los streams.' },
        { status: 400 }
      );
    }

    let supabase = getSupabase();
    const [unifiedHistory, listensInRange, profileRes] = await Promise.all([
      getUnifiedHistoryCached(),
      fetchListensInRange(rangeStart, rangeEnd),
      supabase.from('spotitracker_profile').select('state').eq('id', 'default').maybeSingle(),
    ]);

    const streamOverridesTracks = profileRes.data?.state?.streamOverrides?.tracks || {};

    const results = computeStreamsForTracks({
      tracks,
      rangeStart,
      rangeEnd,
      unifiedHistory,
      listensInRange,
      streamOverridesTracks,
      allowYearFallback,
    });

    return NextResponse.json({
      success: true,
      range_start: rangeStart,
      range_end: rangeEnd,
      results,
    });
  } catch (err: any) {
    console.error('Error en /api/tune-tracker/streams:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error calculando streams desde Tune Tracker.' },
      { status: 500 }
    );
  }
}
