import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Playlist, Track } from '@/types';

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

function mapTracksForTuneTracker(tracks: Track[] = [], existingTracks: any[] = []) {
  return tracks.map((t, idx) => {
    const existing = existingTracks.find(
      (et: any) =>
        (et.id && et.id === t.id) ||
        (et.uri && t.uri && et.uri === t.uri) ||
        ((et.name || et.title) === t.title && et.artist === t.artist)
    ) || existingTracks[idx] || {};

    const uri = t.uri || existing.uri || (t.spotify_track_id ? `spotify:track:${t.spotify_track_id}` : undefined);

    return {
      ...existing,
      id: t.id || existing.id || uri || `track-${idx + 1}`,
      name: t.title,
      title: t.title,
      artist: t.artist,
      album: t.album ?? existing.album ?? '',
      duration_ms: t.duration_ms ?? existing.duration_ms,
      plays: typeof t.plays === 'number' ? t.plays : (existing.plays ?? existing.count ?? 0),
      count: typeof t.plays === 'number' ? t.plays : (existing.count ?? existing.plays ?? 0),
      notes: t.notes ?? existing.notes ?? '',
      uri,
      spotify_track_id: t.spotify_track_id ?? existing.spotify_track_id ?? '',
      youtube_video_id: t.youtube_video_id ?? existing.youtube_video_id,
    };
  });
}

function deriveCycleFromReleaseDate(releaseDate?: string): { cycle_year: string; cycle_half: string } | null {
  if (!releaseDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(releaseDate.trim());
  if (!match) return null;
  const year = match[1];
  const month = parseInt(match[2], 10);
  if (isNaN(month) || month < 1 || month > 12) return null;
  return {
    cycle_year: year,
    cycle_half: month <= 5 ? '1' : '2',
  };
}

export async function POST(req: NextRequest) {
  try {
    const playlist: Playlist = await req.json();

    if (!playlist || !playlist.id || !playlist.title) {
      return NextResponse.json(
        { success: false, error: 'Datos de playlist inválidos (id y title son requeridos).' },
        { status: 400 }
      );
    }

    let supabase = getSupabase();

    // Verificar si ya existe la fila en spotitracker_curator
    let { data: existingRow, error: fetchError } = await supabase
      .from('spotitracker_curator')
      .select('*')
      .eq('id', playlist.id)
      .maybeSingle();

    if (fetchError && (fetchError.message.includes('Invalid API key') || fetchError.code === 'PGRST301')) {
      supabase = getSupabase(true);
      const retry = await supabase
        .from('spotitracker_curator')
        .select('*')
        .eq('id', playlist.id)
        .maybeSingle();
      existingRow = retry.data;
      fetchError = retry.error;
    }

    if (fetchError) {
      console.error('Error consultando spotitracker_curator en /api/playlist/save:', fetchError);
      return NextResponse.json(
        { success: false, error: fetchError.message },
        { status: 500 }
      );
    }

    const existingSettings = existingRow?.settings || {};
    const trackNotesMap: Record<string, string> = {};
    if (playlist.tracks) {
      playlist.tracks.forEach((t) => {
        if (t.notes) trackNotesMap[t.id] = t.notes;
      });
    }

    const updatedSettings = {
      ...existingSettings,
      playlist_name: playlist.title,
      molva: {
        title: playlist.title,
        slug: playlist.slug,
        description: playlist.description || '',
        story: playlist.story || '',
        cover_url: playlist.cover_url || '',
        dominant_color: playlist.dominant_color || '#262626',
        release_date: playlist.release_date || new Date().toISOString().split('T')[0],
        release_type: playlist.release_type || 'Semestral',
        catalog_number: playlist.catalog_number || '',
        upcoming_album: playlist.upcoming_album || '',
        spotify_url: playlist.spotify_url || '',
        youtube_url: playlist.youtube_url || '',
        tags: playlist.tags || ['TUNE TRACKER'],
        creator_name: playlist.creator_name || 'Vrak23',
        creator_avatar: playlist.creator_avatar || '',
        trackNotes: trackNotesMap,
        synced_at: new Date().toISOString(),
      },
    };

    const existingTracks = Array.isArray(existingRow?.selected_tracks) ? existingRow.selected_tracks : [];
    const updatedTracks = mapTracksForTuneTracker(playlist.tracks || [], existingTracks);

    const isDefaultRow = playlist.id === 'default';
    const derivedCycle = deriveCycleFromReleaseDate(playlist.release_date);

    let cycleYear: string | null = null;
    let cycleHalf: string | null = null;

    if (isDefaultRow) {
      cycleYear = playlist.cycle_year || existingRow?.cycle_year || new Date().getFullYear().toString();
      cycleHalf = playlist.cycle_half || existingRow?.cycle_half || (new Date().getMonth() < 6 ? '1' : '2');
    } else {
      // Para playlists creadas o importadas en Molva (incluyendo playlists antiguas):
      // nunca asignar automáticamente el ciclo actual para que Tune Tracker marque sus canciones como ya usadas.
      const hasExplicitCycle = typeof playlist.cycle_year === 'string' && playlist.cycle_year.trim() !== '';
      if (hasExplicitCycle) {
        cycleYear = playlist.cycle_year!.trim();
        cycleHalf = playlist.cycle_half?.trim() || derivedCycle?.cycle_half || '1';
      } else if (playlist.cycle_year === '') {
        // Marcada explícitamente como histórica / sin ciclo activo
        cycleYear = null;
        cycleHalf = null;
      } else if (existingRow?.cycle_year) {
        cycleYear = existingRow.cycle_year;
        cycleHalf = existingRow.cycle_half || null;
      } else if (derivedCycle && playlist.release_date !== new Date().toISOString().split('T')[0]) {
        cycleYear = derivedCycle.cycle_year;
        cycleHalf = derivedCycle.cycle_half;
      }
    }

    const rowPayload = {
      id: playlist.id,
      user_id: existingRow?.user_id || playlist.creator_id || playlist.creator_username || 'Vrak_23',
      cycle_year: cycleYear,
      cycle_half: cycleHalf,
      target_count: playlist.target_count || existingRow?.target_count || updatedTracks.length || 18,
      selected_tracks: updatedTracks,
      honorable_mentions: existingRow?.honorable_mentions || [],
      year_favorites: existingRow?.year_favorites || [],
      settings: updatedSettings,
      updated_at: new Date().toISOString(),
    };

    const { error: upsertError } = await supabase
      .from('spotitracker_curator')
      .upsert(rowPayload, { onConflict: 'id' });

    if (upsertError) {
      console.error('Error haciendo upsert en spotitracker_curator:', upsertError);
      return NextResponse.json(
        { success: false, error: upsertError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, id: playlist.id });
  } catch (err: any) {
    console.error('Excepción en /api/playlist/save:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error del servidor al guardar la playlist.' },
      { status: 500 }
    );
  }
}
