import { createClient } from '@supabase/supabase-js';
import { Playlist, Track, UserProfile } from '@/types';
import { INITIAL_MOCK_PLAYLISTS } from './mock-data';
import { getLocalPlaylists, saveLocalPlaylist, deleteLocalPlaylist } from './local-storage-db';
import { formatRangePeriodLabel, getDefaultRangeForPlaylist } from './tune-tracker-streams';
import { upgradeSpotifyImageUrl } from './tune-tracker';

const DEFAULT_SUPABASE_URL = 'https://znbihwazambtwjwizmsn.supabase.co';
const DEFAULT_ANON_KEY = 'sb_publishable_C7JjbD4TMFzBGysYO835GQ_s1rRzvm-';

const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/^["']|["']$/g, '');
const rawKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim().replace(/^["']|["']$/g, '');

const supabaseUrl = (rawUrl && rawUrl.startsWith('https://')) ? rawUrl : DEFAULT_SUPABASE_URL;
const supabaseAnonKey = (rawKey && (rawKey.startsWith('sb_publishable_') || rawKey.startsWith('eyJ')))
  ? rawKey
  : DEFAULT_ANON_KEY;

export const isSupabaseConfigured = Boolean(
  supabaseUrl && 
  supabaseAnonKey && 
  !supabaseUrl.includes('your-supabase-project')
);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

// Función auxiliar para generar slug limpio
export function slugify(text: string): string {
  return text
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '') || 'playlist';
}

// Convertir fila de spotitracker_curator en objeto Playlist de Molva
function mapCuratorRowToPlaylist(row: any, localCustomization?: Partial<Playlist>): Playlist {
  const molvaMeta = row.settings?.molva || {};
  const mergedMeta = { ...molvaMeta, ...(localCustomization || {}) };

  const isAnnouncedStatus = mergedMeta.status === 'announced';
  const rawTitle = isAnnouncedStatus && typeof mergedMeta.title === 'string'
    ? mergedMeta.title
    : (mergedMeta.title || row.settings?.playlist_name || (row.cycle_year ? `Top ${row.cycle_year} - ${row.cycle_half === '1' ? '1ra Mitad' : '2da Mitad'}` : 'Selección Tune Tracker'));
  const slug = mergedMeta.slug || slugify(rawTitle || row.settings?.playlist_name || (row.cycle_year ? `top-${row.cycle_year}-${row.cycle_half || '1'}` : row.id)) || row.id || 'tune-tracker-playlist';

  const releaseType = mergedMeta.release_type || 'Semestral';
  const isCompilation = releaseType === 'Compilación';
  const releaseDate = mergedMeta.release_date || (row.updated_at ? row.updated_at.split('T')[0] : new Date().toISOString().split('T')[0]);
  const cycleYear = isCompilation ? '' : (row.cycle_year || '');
  const cycleHalf = isCompilation ? '' : (row.cycle_half || '');

  const defaultRange = getDefaultRangeForPlaylist({
    releaseType,
    releaseDate,
    cycleYear,
    cycleHalf,
    title: rawTitle,
  });
  const rangeStart = mergedMeta.range_start || defaultRange?.range_start || '';
  const rangeEnd = mergedMeta.range_end || defaultRange?.range_end || '';

  const rangeLabel = formatRangePeriodLabel(rangeStart, rangeEnd);
  const periodStr = rangeLabel
    ? rangeLabel
    : cycleYear && cycleHalf
      ? (cycleHalf === '1' ? `21 Nov ${Number(cycleYear) - 1} — 20 May ${cycleYear}` : `21 May — 20 Nov ${cycleYear}`)
      : isCompilation
        ? 'Compilación Anual'
        : 'Periodo Semestral';

  const defaultDesc = cycleYear && cycleHalf
    ? `Selección curada en Tune Tracker para el ciclo ${cycleYear} (${cycleHalf === '1' ? '1ra Mitad' : '2da Mitad'}). Generada con historial analítico y curaduría discográfica personal.`
    : isCompilation
      ? 'Compilación anual curada en Tune Tracker. Generada con historial analítico y curaduría discográfica personal.'
      : 'Selección curada en Tune Tracker. Generada con historial analítico y curaduría discográfica personal.';

  // Mapear pistas de selected_tracks
  const rawTracks = Array.isArray(row.selected_tracks) ? row.selected_tracks : [];
  const trackMetaMap = mergedMeta.trackMeta || {};
  const tracks: Track[] = rawTracks.map((t: any, index: number) => {
    const trackId = t.id || t.uri || `track-${row.id}-${index + 1}`;
    const cleanSpotifyId = t.uri && t.uri.startsWith('spotify:track:')
      ? t.uri.replace('spotify:track:', '')
      : (t.spotify_track_id || '');

    const meta = trackMetaMap[trackId] || {};
    // Buscar si hay notas guardadas localmente para esta pista
    const localTrack = localCustomization?.tracks?.find(
      lt => lt.id === trackId || (lt.title === (t.name || t.title) && lt.artist === t.artist)
    );

    return {
      id: trackId,
      playlist_id: row.id || 'default',
      position: typeof t.position === 'number' && t.position > 0 ? t.position : index + 1,
      title: t.name || t.title || 'Pista sin título',
      artist: t.artist || 'Artista desconocido',
      album: t.album || '',
      duration_ms: t.duration_ms,
      plays: typeof t.plays === 'number' ? t.plays : (t.count || 0),
      notes: mergedMeta.trackNotes?.[trackId] || localTrack?.notes || t.notes || '',
      spotify_track_id: cleanSpotifyId,
      uri: t.uri,
      youtube_video_id: t.youtube_video_id,
      is_single: Boolean(localTrack?.is_single ?? t.is_single ?? meta.is_single),
      single_release_date: localTrack?.single_release_date || t.single_release_date || meta.single_release_date || '',
      is_tba: Boolean(localTrack?.is_tba ?? t.is_tba ?? meta.is_tba),
      is_featured: Boolean(localTrack?.is_featured ?? t.is_featured ?? meta.is_featured ?? (mergedMeta.featured_track_id && mergedMeta.featured_track_id === trackId)),
      cover_url: upgradeSpotifyImageUrl(localTrack?.cover_url || t.cover_url || ''),
      first_played: localTrack?.first_played || t.first_played || t.first || '',
      is_surge_or_peak: Boolean(localTrack?.is_surge_or_peak ?? t.is_surge_or_peak ?? t.isSurgeOrPeak),
      is_past_stage: Boolean(localTrack?.is_past_stage ?? t.is_past_stage ?? t.isPastYear ?? t.isFromPastStage),
    };
  });

  const resolvedStatus =
    mergedMeta.status === 'announced' || mergedMeta.status === 'draft' || mergedMeta.status === 'published'
      ? mergedMeta.status
      : 'published';

  return {
    id: row.id || 'default',
    slug: slug,
    title: rawTitle,
    description: mergedMeta.description || defaultDesc,
    story: mergedMeta.story || '',
    cover_url: upgradeSpotifyImageUrl(mergedMeta.cover_url || ''),
    dominant_color: mergedMeta.dominant_color || '#262626',
    spotify_url: mergedMeta.spotify_url || '',
    youtube_url: mergedMeta.youtube_url || '',
    tags: mergedMeta.tags && mergedMeta.tags.length > 0 ? mergedMeta.tags : ['TUNE TRACKER', 'CURADURÍA'],
    status: resolvedStatus,
    expected_release_label: mergedMeta.expected_release_label || '',
    hide_title_tba: Boolean(mergedMeta.hide_title_tba),
    use_collage_cover: Boolean(mergedMeta.use_collage_cover),
    featured_track_id: mergedMeta.featured_track_id || '',
    source_draft_key: mergedMeta.source_draft_key || '',
    release_date: releaseDate,
    release_type: releaseType,
    catalog_number: mergedMeta.catalog_number || (cycleYear ? `TT-${cycleYear}-${cycleHalf || '01'}` : 'TT-01'),
    upcoming_album: mergedMeta.upcoming_album || '',
    cycle_year: cycleYear,
    cycle_half: cycleHalf,
    period_str: periodStr,
    range_start: rangeStart,
    range_end: rangeEnd,
    target_count: row.target_count || tracks.length,
    creator_id: row.user_id || 'Vrak_23',
    creator_username: 'Vrak_23',
    creator_name: mergedMeta.creator_name || 'Vrak',
    creator_avatar: mergedMeta.creator_avatar || '',
    created_at: row.updated_at || new Date().toISOString(),
    updated_at: row.updated_at || new Date().toISOString(),
    tracks: tracks
  };
}

// Obtener todas las playlists desde la base de datos de Tune Tracker (spotitracker_curator)
export async function getPlaylists(): Promise<Playlist[]> {
  let localCustomizations: Record<string, any> = {};

  if (typeof window !== 'undefined') {
    try {
      const rawLocal = localStorage.getItem('molva_customizations_map');
      if (rawLocal) {
        localCustomizations = JSON.parse(rawLocal);
      }
    } catch {}

    // 1. En el navegador, consultar prioritariamente a través de /api/playlists con no-cache
    try {
      const res = await fetch('/api/playlists', {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
        },
      });

      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.rows) && json.rows.length > 0) {
          return json.rows.map((row: any) => {
            const custom = localCustomizations[row.id] || localCustomizations[row.settings?.playlist_name] || {};
            return mapCuratorRowToPlaylist(row, custom);
          });
        }
      }
    } catch (e) {
      console.warn('Fallo al obtener playlists mediante /api/playlists, usando cliente directo:', e);
    }
  }

  // 2. Consulta directa a Supabase (SSR o fallback)
  if (supabase) {
    try {
      const { data: rows, error } = await supabase
        .from('spotitracker_curator')
        .select('*')
        .order('updated_at', { ascending: false });

      if (!error && rows && rows.length > 0) {
        const playlists = rows.map(row => {
          const custom = localCustomizations[row.id] || localCustomizations[row.settings?.playlist_name] || {};
          return mapCuratorRowToPlaylist(row, custom);
        });
        return playlists;
      }
    } catch (err) {
      console.warn('Error conectando a spotitracker_curator en Supabase:', err);
    }
  }

  // 3. Fallback a almacenamiento local IndexedDB
  if (typeof window !== 'undefined') {
    const local = await getLocalPlaylists();
    if (local && local.length > 0) {
      return local;
    }
  }

  return INITIAL_MOCK_PLAYLISTS;
}

// Verificar si el usuario es el curador propietario (Vrak23 / Rodrigo)
export function isUserCreator(playlistCreator?: string, currentUsername?: string): boolean {
  if (!currentUsername) return true; // En modo portafolio personal, el admin tiene control total
  const curr = currentUsername.toLowerCase();
  return curr === 'vrak_23' || curr === 'vrak23' || curr === 'admin' || curr === 'rodrigo';
}

// Obtener playlists por creador
export async function getPlaylistsByCreator(username: string): Promise<Playlist[]> {
  const all = await getPlaylists();
  return all;
}

// Obtener una playlist por slug o id
export async function getPlaylistBySlug(slug: string): Promise<Playlist | null> {
  const all = await getPlaylists();
  const clean = slug.toLowerCase();
  return all.find(p => p.slug.toLowerCase() === clean || p.id.toLowerCase() === clean) || null;
}

// Guardar o actualizar la personalización de la playlist
export async function savePlaylist(playlist: Playlist): Promise<{ success: boolean; error?: string; slug?: string }> {
  // 1. Si estamos en el navegador, guardar siempre a través de /api/playlist/save para garantizar persistencia en la nube
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch('/api/playlist/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(playlist),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        return {
          success: false,
          error: data.error || 'No se pudo sincronizar la personalización en Supabase.',
        };
      }

      const resolvedSlug = data.slug || playlist.slug;
      const savedPlaylist: Playlist = { ...playlist, slug: resolvedSlug };

      // Al guardarse con éxito en la nube, actualizar también copia local
      try {
        const rawMap = localStorage.getItem('molva_customizations_map') || '{}';
        const map = JSON.parse(rawMap);
        map[playlist.id] = {
          ...savedPlaylist,
          synced_at: new Date().toISOString(),
        };
        localStorage.setItem('molva_customizations_map', JSON.stringify(map));
        await saveLocalPlaylist(savedPlaylist);
      } catch {}

      return { success: true, slug: resolvedSlug };
    } catch (err: any) {
      console.error('Error de red al invocar /api/playlist/save:', err);
      return {
        success: false,
        error: 'Error de conexión con el servidor al guardar la playlist. Por favor verifica tu conexión.',
      };
    }
  }

  // 2. Persistencia directa en Supabase si se llama en Node / SSR
  if (supabase) {
    try {
      const { data: existingRow } = await supabase
        .from('spotitracker_curator')
        .select('*')
        .eq('id', playlist.id)
        .single();

      const existingSettings = existingRow?.settings || {};
      const trackNotesMap: Record<string, string> = {};
      if (playlist.tracks) {
        playlist.tracks.forEach(t => {
          if (t.notes) trackNotesMap[t.id] = t.notes;
        });
      }

      const updatedSettings = {
        ...existingSettings,
        playlist_name: playlist.title,
        molva: {
          title: playlist.title,
          slug: playlist.slug,
          description: playlist.description,
          story: playlist.story,
          cover_url: playlist.cover_url,
          dominant_color: playlist.dominant_color,
          release_date: playlist.release_date,
          release_type: playlist.release_type,
          range_start: playlist.range_start || '',
          range_end: playlist.range_end || '',
          catalog_number: playlist.catalog_number,
          upcoming_album: playlist.upcoming_album,
          spotify_url: playlist.spotify_url,
          youtube_url: playlist.youtube_url,
          tags: playlist.tags,
          creator_name: playlist.creator_name,
          creator_avatar: playlist.creator_avatar,
          trackNotes: trackNotesMap,
          synced_at: new Date().toISOString(),
        },
      };

      let updatedTracks = existingRow?.selected_tracks || [];
      if (Array.isArray(updatedTracks) && updatedTracks.length > 0 && playlist.tracks) {
        updatedTracks = updatedTracks.map((rawT: any, idx: number) => {
          const editedT = playlist.tracks?.find(pt => pt.title === (rawT.name || rawT.title) && pt.artist === rawT.artist) || playlist.tracks?.[idx];
          return {
            ...rawT,
            notes: editedT?.notes || rawT.notes || '',
          };
        });
      }

      const { error: updError } = await supabase
        .from('spotitracker_curator')
        .update({
          settings: updatedSettings,
          selected_tracks: updatedTracks,
          updated_at: new Date().toISOString(),
        })
        .eq('id', playlist.id);

      if (updError) {
        console.error('Error al actualizar en Supabase:', updError);
        return { success: false, error: updError.message };
      }

      return { success: true };
    } catch (err: any) {
      console.error('Excepción guardando en Supabase:', err);
      return { success: false, error: err.message };
    }
  }

  return { success: true };
}

// Eliminar playlist de Supabase y localmente
export async function deletePlaylist(id: string): Promise<{ success: boolean; error?: string }> {
  if (typeof window !== 'undefined') {
    try {
      const res = await fetch('/api/playlist/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Error al eliminar en el servidor.' };
      }

      // Limpieza local
      const rawMap = localStorage.getItem('molva_customizations_map') || '{}';
      const map = JSON.parse(rawMap);
      delete map[id];
      localStorage.setItem('molva_customizations_map', JSON.stringify(map));
      await deleteLocalPlaylist(id);

      return { success: true };
    } catch (err: any) {
      console.error('Error al invocar /api/playlist/delete:', err);
      return { success: false, error: err.message || 'Error de conexión al eliminar la playlist.' };
    }
  }

  if (supabase) {
    const { error } = await supabase
      .from('spotitracker_curator')
      .delete()
      .eq('id', id);
    if (error) return { success: false, error: error.message };
  }

  return { success: true };
}

// Obtener perfil de curador principal (Vrak23 / Rodrigo)
export async function getUserProfile(username: string = 'Vrak_23'): Promise<UserProfile | null> {
  let customProfile: Partial<UserProfile> = {};

  if (typeof window !== 'undefined') {
    try {
      const local = localStorage.getItem('canon_profile_vrak_23') || localStorage.getItem('canon_user_session');
      if (local) {
        customProfile = JSON.parse(local);
      }
    } catch {}
  }

  return {
    username: 'Vrak_23',
    displayName: customProfile.displayName || 'Vrak',
    email: customProfile.email || 'rodrigodanielllanos2@gmail.com',
    bio: customProfile.bio || 'Curador y creador sonoro en Tune Tracker y Molva. Compilaciones discográficas semestrales y memoria musical.',
    avatarUrl: customProfile.avatarUrl || '',
    spotifyUrl: customProfile.spotifyUrl || 'https://open.spotify.com',
    lastfmUrl: customProfile.lastfmUrl || 'https://www.last.fm/user/Vrak_23',
    joined_at: '2026-01-01',
  };
}
