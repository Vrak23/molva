import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Playlist, Track } from '@/types';
import { isRequestAuthenticated } from '@/lib/auth';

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

function slugifyClean(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '') || 'playlist';
}

function mapTracksForTuneTracker(tracks: Track[] = [], existingTracks: any[] = []) {
  return tracks.map((t, idx) => {
    const existing = existingTracks.find(
      (et: any) =>
        (et.id && t.id && et.id === t.id) ||
        (et.uri && t.uri && et.uri === t.uri) ||
        (!t.is_tba && (et.name || et.title) === t.title && et.artist === t.artist)
    ) || {};

    const uri = t.is_tba
      ? undefined
      : (t.uri || existing.uri || (t.spotify_track_id ? `spotify:track:${t.spotify_track_id}` : undefined));

    const trackId = t.id || existing.id || uri || `track-${idx + 1}`;

    return {
      ...existing,
      id: trackId,
      name: t.title,
      title: t.title,
      artist: t.artist,
      album: t.album ?? existing.album ?? '',
      duration_ms: t.duration_ms ?? existing.duration_ms,
      plays: typeof t.plays === 'number' ? t.plays : (existing.plays ?? existing.count ?? 0),
      count: typeof t.plays === 'number' ? t.plays : (existing.count ?? existing.plays ?? 0),
      notes: t.notes ?? '',
      uri,
      spotify_track_id: t.is_tba ? '' : (t.spotify_track_id ?? existing.spotify_track_id ?? ''),
      youtube_video_id: t.youtube_video_id ?? existing.youtube_video_id,
      is_single: Boolean(t.is_single),
      single_release_date: t.single_release_date || '',
      is_tba: Boolean(t.is_tba),
      is_featured: Boolean(t.is_featured),
      cover_url: t.cover_url ?? existing.cover_url ?? '',
      first: t.first_played ?? existing.first ?? '',
      isSurgeOrPeak: Boolean(t.is_surge_or_peak ?? existing.isSurgeOrPeak),
      isPastYear: Boolean(t.is_past_stage ?? existing.isPastYear),
      isFromPastStage: Boolean(t.is_past_stage ?? existing.isFromPastStage),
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
    if (!isRequestAuthenticated(req)) {
      return NextResponse.json(
        { success: false, error: 'No autorizado. Inicia sesión en el Estudio.' },
        { status: 401 }
      );
    }

    const playlist: Playlist = await req.json();

    const isAnnouncedPayload = playlist?.status === 'announced';
    const trimmedTitle = typeof playlist?.title === 'string' ? playlist.title.trim() : '';

    if (!playlist || !playlist.id || (!isAnnouncedPayload && !trimmedTitle)) {
      return NextResponse.json(
        { success: false, error: 'Datos de playlist inválidos (id y title son requeridos).' },
        { status: 400 }
      );
    }

    let supabase = getSupabase();

    // Verificar si ya existe la fila y obtener slugs existentes para garantizar unicidad
    let { data: allRows, error: fetchError } = await supabase
      .from('spotitracker_curator')
      .select('*');

    if (fetchError && (fetchError.message.includes('Invalid API key') || fetchError.code === 'PGRST301')) {
      supabase = getSupabase(true);
      const retry = await supabase.from('spotitracker_curator').select('*');
      allRows = retry.data;
      fetchError = retry.error;
    }

    if (fetchError) {
      console.error('Error consultando spotitracker_curator en /api/playlist/save:', fetchError);
      return NextResponse.json(
        { success: false, error: fetchError.message },
        { status: 500 }
      );
    }

    const rowsList = allRows || [];
    const existingRow = rowsList.find((r: any) => r.id === playlist.id) || null;

    // Resolver slug único entre todas las demás playlists
    const baseSlug = slugifyClean(
      playlist.slug ||
      trimmedTitle ||
      existingRow?.settings?.molva?.slug ||
      (playlist.cycle_year ? `top-${playlist.cycle_year}-${playlist.cycle_half || '1'}` : '') ||
      'proximo-lanzamiento'
    );
    const takenSlugs = new Set<string>(
      rowsList
        .filter((r: any) => r.id !== playlist.id)
        .map((r: any) => {
          const m = r.settings?.molva || {};
          return (m.slug || slugifyClean(m.title || r.settings?.playlist_name || r.id)).toLowerCase();
        })
    );
    let finalSlug = baseSlug;
    let suffix = 2;
    while (takenSlugs.has(finalSlug.toLowerCase())) {
      finalSlug = `${baseSlug}-${suffix}`;
      suffix++;
    }

    const existingSettings = existingRow?.settings || {};
    const existingTracks = Array.isArray(existingRow?.selected_tracks) ? existingRow.selected_tracks : [];
    const updatedTracks = mapTracksForTuneTracker(playlist.tracks || [], existingTracks);

    const trackNotesMap: Record<string, string> = {};
    const trackMetaMap: Record<string, { is_single?: boolean; single_release_date?: string; is_tba?: boolean; is_featured?: boolean }> = {};
    let featuredTrackId = playlist.featured_track_id || '';

    updatedTracks.forEach((t) => {
      if (t.notes) trackNotesMap[t.id] = t.notes;
      if (t.is_single || t.single_release_date || t.is_tba || t.is_featured) {
        trackMetaMap[t.id] = {
          ...(t.is_single ? { is_single: true } : {}),
          ...(t.single_release_date ? { single_release_date: t.single_release_date } : {}),
          ...(t.is_tba ? { is_tba: true } : {}),
          ...(t.is_featured ? { is_featured: true } : {}),
        };
      }
      if (t.is_featured && !featuredTrackId) {
        featuredTrackId = t.id;
      }
    });

    const resolvedStatus =
      playlist.status === 'announced' || playlist.status === 'draft' || playlist.status === 'published'
        ? playlist.status
        : 'published';

    const updatedSettings = {
      ...existingSettings,
      playlist_name: trimmedTitle || (resolvedStatus === 'announced' ? '' : existingSettings.playlist_name || ''),
      molva: {
        title: trimmedTitle,
        slug: finalSlug,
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
        creator_name: playlist.creator_name || 'Vrak',
        creator_avatar: playlist.creator_avatar || '',
        status: resolvedStatus,
        expected_release_label: playlist.expected_release_label || '',
        hide_title_tba: resolvedStatus === 'announced' ? (Boolean(playlist.hide_title_tba) || !trimmedTitle) : false,
        use_collage_cover: resolvedStatus === 'announced' ? false : Boolean(playlist.use_collage_cover),
        featured_track_id: featuredTrackId,
        source_draft_key: playlist.source_draft_key || existingSettings?.molva?.source_draft_key || '',
        range_start: playlist.range_start || '',
        range_end: playlist.range_end || '',
        trackNotes: trackNotesMap,
        trackMeta: trackMetaMap,
        synced_at: new Date().toISOString(),
      },
    };

    const isDefaultRow = playlist.id === 'default';
    const isCompilation = (playlist.release_type || '').toLowerCase().includes('compilaci');
    const derivedCycle = deriveCycleFromReleaseDate(playlist.release_date);

    let cycleYear: string | null = null;
    let cycleHalf: string | null = null;

    if (isDefaultRow) {
      cycleYear = playlist.cycle_year || existingRow?.cycle_year || new Date().getFullYear().toString();
      cycleHalf = playlist.cycle_half || existingRow?.cycle_half || (new Date().getMonth() < 6 ? '1' : '2');
    } else if (!isCompilation) {
      // Para playlists creadas o importadas en Molva (incluyendo playlists antiguas):
      // nunca asignar automáticamente el ciclo actual para que Tune Tracker marque sus canciones como ya usadas.
      const hasExplicitCycle = typeof playlist.cycle_year === 'string' && playlist.cycle_year.trim() !== '';
      if (hasExplicitCycle) {
        cycleYear = playlist.cycle_year!.trim();
        cycleHalf = playlist.cycle_half?.trim() || derivedCycle?.cycle_half || '1';
      } else if (playlist.cycle_year === '') {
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

    return NextResponse.json({ success: true, id: playlist.id, slug: finalSlug });
  } catch (err: any) {
    console.error('Excepción en /api/playlist/save:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error del servidor al guardar la playlist.' },
      { status: 500 }
    );
  }
}
