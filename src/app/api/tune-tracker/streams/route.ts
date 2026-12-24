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
const DEFAULT_TUNE_TRACKER_API_URL = 'https://spotify-tracker-ruby.vercel.app';
const TUNE_TRACKER_API_TIMEOUT_MS = 15000;

export const dynamic = 'force-dynamic';

function getTuneTrackerApiBaseUrl() {
  const envUrl = process.env.TUNE_TRACKER_API_URL?.trim().replace(/^["']|["']$/g, '');
  const base = envUrl && /^https?:\/\//.test(envUrl) ? envUrl : DEFAULT_TUNE_TRACKER_API_URL;
  return base.replace(/\/+$/, '');
}

function getTuneTrackerApiKey() {
  return (process.env.TUNE_TRACKER_API_KEY || process.env.MOLVA_API_KEY || '')
    .trim()
    .replace(/^["']|["']$/g, '');
}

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

async function tryFetchStreamsFromTuneTrackerApi(payload: Record<string, any>): Promise<
  | { status: 'ok'; data: any }
  | { status: 'error'; httpStatus: number; error: string }
  | { status: 'fallback'; reason: string }
> {
  const endpoint = `${getTuneTrackerApiBaseUrl()}/api/v1/molva/streams`;
  const apiKey = getTuneTrackerApiKey();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) {
    headers['x-api-key'] = apiKey;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TUNE_TRACKER_API_TIMEOUT_MS);

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      cache: 'no-store',
      signal: controller.signal,
    });

    const rawText = await res.text();
    let json: any = null;
    try {
      json = rawText ? JSON.parse(rawText) : null;
    } catch {
      json = null;
    }

    if (res.ok && json?.success && Array.isArray(json?.results)) {
      return { status: 'ok', data: json };
    }

    // Errores de autenticación o validación explícitos del servidor remoto no deben ocultarse
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      return {
        status: 'error',
        httpStatus: res.status,
        error: json?.error || `Tune-Tracker API devolvió HTTP ${res.status}.`,
      };
    }

    // 404 (endpoint aún no desplegado) o 5xx -> fallback local seguro
    return {
      status: 'fallback',
      reason: `Tune-Tracker API respondió HTTP ${res.status}`,
    };
  } catch (err: any) {
    return {
      status: 'fallback',
      reason: err?.name === 'AbortError'
        ? 'Tiempo de espera agotado al consultar Tune-Tracker API'
        : (err?.message || 'Error de red al consultar Tune-Tracker API'),
    };
  } finally {
    clearTimeout(timer);
  }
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

    // 1. Prioridad: consumir la API oficial de Tune-Tracker como fuente única de verdad
    const remoteResult = await tryFetchStreamsFromTuneTrackerApi({
      tracks,
      release_type: body?.release_type,
      release_date: body?.release_date,
      cycle_year: body?.cycle_year,
      cycle_half: body?.cycle_half,
      title: body?.title,
      range_start: rangeStart,
      range_end: rangeEnd,
      allowYearFallback,
    });

    if (remoteResult.status === 'ok') {
      return NextResponse.json({
        success: true,
        range_start: remoteResult.data.range_start || rangeStart,
        range_end: remoteResult.data.range_end || rangeEnd,
        results: remoteResult.data.results,
        meta: {
          ...(remoteResult.data.meta || {}),
          source_mode: 'tune_tracker_api',
        },
      });
    }

    if (remoteResult.status === 'error') {
      return NextResponse.json(
        { success: false, error: remoteResult.error },
        { status: remoteResult.httpStatus }
      );
    }

    console.warn(`[molva] Fallback local de streams (${remoteResult.reason}).`);

    // 2. Respaldo local (mientras Tune-Tracker API no esté desplegada o ante caída temporal)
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
      meta: {
        served_by: 'molva-local-fallback',
        source_mode: 'local_fallback',
        fallback_reason: remoteResult.reason,
      },
    });
  } catch (err: any) {
    console.error('Error en /api/tune-tracker/streams:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error calculando streams desde Tune Tracker.' },
      { status: 500 }
    );
  }
}
