import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isRequestAuthenticated } from '@/lib/auth';
import {
  buildListenArtworkIndex,
  extractSpotifyIdFromTrack,
  isCycleClosed,
  resolveTrackArtwork,
} from '@/lib/tune-tracker';

const DEFAULT_SUPABASE_URL = 'https://znbihwazambtwjwizmsn.supabase.co';
const DEFAULT_ANON_KEY = 'sb_publishable_C7JjbD4TMFzBGysYO835GQ_s1rRzvm-';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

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

export async function GET(req: NextRequest) {
  try {
    if (!isRequestAuthenticated(req)) {
      return NextResponse.json(
        { success: false, error: 'No autorizado. Inicia sesión en el Estudio.' },
        { status: 401 }
      );
    }

    let supabase = getSupabase();

    let [profileRes, listensRes, curatorRes] = await Promise.all([
      supabase.from('spotitracker_profile').select('state').eq('id', 'default').maybeSingle(),
      supabase
        .from('spotitracker_listens')
        .select('spotify_track_id,track_name,artist_name,image_url')
        .not('image_url', 'is', null)
        .order('played_at', { ascending: false })
        .limit(1500),
      supabase.from('spotitracker_curator').select('id,cycle_year,cycle_half,settings'),
    ]);

    if (profileRes.error && (profileRes.error.message.includes('Invalid API key') || profileRes.error.code === 'PGRST301')) {
      supabase = getSupabase(true);
      [profileRes, listensRes, curatorRes] = await Promise.all([
        supabase.from('spotitracker_profile').select('state').eq('id', 'default').maybeSingle(),
        supabase
          .from('spotitracker_listens')
          .select('spotify_track_id,track_name,artist_name,image_url')
          .not('image_url', 'is', null)
          .order('played_at', { ascending: false })
          .limit(1500),
        supabase.from('spotitracker_curator').select('id,cycle_year,cycle_half,settings'),
      ]);
    }

    if (profileRes.error) {
      return NextResponse.json({ success: false, error: profileRes.error.message }, { status: 500 });
    }

    const artworkIndex = buildListenArtworkIndex(listensRes.data || []);
    const draftsMap = profileRes.data?.state?.curatorDrafts || {};

    // Detectar qué borradores ya tienen una playlist en Molva (por source_draft_key o por Año + Semestre)
    const linkedByDraftKey = new Map<string, { id: string; title: string }>();
    (curatorRes.data || []).forEach((r: any) => {
      const molva = r?.settings?.molva || {};
      const info = {
        id: r.id,
        title: molva.title || r?.settings?.playlist_name || r.id,
      };
      const dk = molva.source_draft_key;
      if (dk) {
        linkedByDraftKey.set(String(dk), info);
      }
      const releaseType = String(molva.release_type || '').toLowerCase();
      if (releaseType !== 'compilación' && releaseType !== 'compilacion' && r.cycle_year && r.cycle_half) {
        const cycleKey = `${r.cycle_year}-${r.cycle_half}`;
        if (!linkedByDraftKey.has(cycleKey)) {
          linkedByDraftKey.set(cycleKey, info);
        }
      }
    });

    const allDrafts = Object.entries(draftsMap)
      .map(([key, raw]: [string, any]) => {
        if (!raw || typeof raw !== 'object') return null;
        const cycleKey = String(raw.cycleKey || key);
        const year = String(raw.year || cycleKey.split('-')[0] || '');
        const half = String(raw.half || cycleKey.split('-')[1] || '');
        const closed = isCycleClosed(year, half);
        const rawTracks = Array.isArray(raw.tracks) ? raw.tracks : [];

        const tracks = rawTracks.map((t: any, idx: number) => {
          const spId = extractSpotifyIdFromTrack(t);
          const id = t.id || t.uri || (spId ? `spotify:track:${spId}` : `draft-${cycleKey}-${idx + 1}`);
          return {
            id,
            position: idx + 1,
            title: t.name || t.title || 'Pista sin título',
            artist: t.artist || 'Artista desconocido',
            album: t.album || '',
            duration_ms: t.duration_ms,
            plays: typeof t.plays === 'number' ? t.plays : (t.count ?? 0),
            uri: t.uri || (spId ? `spotify:track:${spId}` : undefined),
            spotify_track_id: spId,
            cover_url: resolveTrackArtwork(t, artworkIndex),
            first_played: t.first || '',
            is_surge_or_peak: Boolean(t.isSurgeOrPeak),
            is_past_stage: Boolean(t.isPastYear || t.isFromPastStage),
          };
        });

        return {
          cycleKey,
          playlistName: raw.playlistName || `Top ${year} - ${half === '1' ? '1ra Mitad' : '2da Mitad'}`,
          year,
          half,
          targetCount: raw.targetCount || tracks.length || 18,
          updatedAt: raw.updatedAt || null,
          isCycleClosed: closed,
          linkedPlaylist: linkedByDraftKey.get(cycleKey) || null,
          tracks,
        };
      })
      .filter(Boolean);

    // Ocultar borradores que ya existen en Molva (en borrador, anunciados o publicados)
    const drafts = allDrafts
      .filter((d: any) => !d.linkedPlaylist)
      .sort((a: any, b: any) => {
        if (a.year !== b.year) return String(b.year).localeCompare(String(a.year));
        return String(b.half).localeCompare(String(a.half));
      });

    return NextResponse.json({
      success: true,
      drafts,
      totalInTuneTracker: allDrafts.length,
    });
  } catch (err: any) {
    console.error('Excepción en /api/tune-tracker/drafts:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error cargando borradores de Tune Tracker.' },
      { status: 500 }
    );
  }
}
