import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isRequestAuthenticated } from '@/lib/auth';
import {
  buildListenArtworkIndex,
  extractSpotifyIdFromTrack,
  hasDraftSyncDiff,
  mergeDraftIntoCuratorRow,
  resolveTrackArtwork,
  upgradeSpotifyImageUrl,
} from '@/lib/tune-tracker';

const DEFAULT_SUPABASE_URL = 'https://znbihwazambtwjwizmsn.supabase.co';
const DEFAULT_ANON_KEY = 'sb_publishable_C7JjbD4TMFzBGysYO835GQ_s1rRzvm-';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const oembedCoverCache = new Map<string, string>();

async function fetchSpotifyOembedCover(spId: string): Promise<string> {
  if (oembedCoverCache.has(spId)) return oembedCoverCache.get(spId)!;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(`https://open.spotify.com/track/${spId}`)}`,
      { signal: controller.signal, next: { revalidate: 86400 } }
    );
    clearTimeout(timer);
    if (!res.ok) return '';
    const data = await res.json();
    const rawUrl = typeof data?.thumbnail_url === 'string' ? data.thumbnail_url.trim() : '';
    const url = upgradeSpotifyImageUrl(rawUrl);
    if (url) oembedCoverCache.set(spId, url);
    return url;
  } catch {
    return '';
  }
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

function sanitizeRowForPublic(row: any) {
  const molva = row?.settings?.molva || {};
  const isAnnounced = molva.status === 'announced';
  const hasRealTitle = Boolean(String(molva.title || '').trim());
  const hideTitle = isAnnounced && (Boolean(molva.hide_title_tba) || !hasRealTitle);

  const rawTracks = Array.isArray(row.selected_tracks) ? row.selected_tracks : [];
  const totalExpected = Math.max(Number(row.target_count) || 0, rawTracks.length);

  const sanitizedTracks = rawTracks
    .map((t: any, idx: number) => {
      const trackId = t.id || t.uri || `track-${row.id}-${idx + 1}`;
      const meta = molva.trackMeta?.[trackId] || {};
      const isTba = Boolean(t.is_tba || meta.is_tba);
      const realPosition = typeof t.position === 'number' && t.position > 0 ? t.position : idx + 1;

      if (!isTba) {
        return { ...t, position: realPosition };
      }

      if (isAnnounced) {
        return null;
      }

      return {
        id: trackId,
        position: realPosition,
        name: 'Pista por anunciar',
        title: 'Pista por anunciar',
        artist: 'TBA',
        album: '',
        duration_ms: 0,
        plays: 0,
        notes: '',
        cover_url: '',
        first: '',
        isSurgeOrPeak: false,
        isPastYear: false,
        isFromPastStage: false,
        is_tba: true,
        is_single: false,
        is_featured: false,
      };
    })
    .filter(Boolean);

  return {
    ...row,
    ...(totalExpected > 0 ? { target_count: totalExpected } : {}),
    selected_tracks: sanitizedTracks,
    settings: {
      ...row.settings,
      playlist_name: hideTitle ? 'Próximo Lanzamiento' : row.settings?.playlist_name,
      molva: {
        ...molva,
        ...(hideTitle ? { title: 'Próximo Lanzamiento', story: '' } : {}),
      },
    },
  };
}

export async function GET(req: NextRequest) {
  try {
    const isAdmin = isRequestAuthenticated(req);
    let supabase = getSupabase();

    let [curatorRes, profileRes, listensRes] = await Promise.all([
      supabase.from('spotitracker_curator').select('*').order('updated_at', { ascending: false }),
      supabase.from('spotitracker_profile').select('state').eq('id', 'default').maybeSingle(),
      supabase
        .from('spotitracker_listens')
        .select('spotify_track_id,track_name,artist_name,image_url')
        .not('image_url', 'is', null)
        .order('played_at', { ascending: false })
        .limit(4000),
    ]);

    // Si la clave del entorno de Vercel falló por "Invalid API key", reintentar con la clave pública verificada
    if (curatorRes.error && (curatorRes.error.message.includes('Invalid API key') || curatorRes.error.code === 'PGRST301')) {
      console.warn('Clave de Supabase en Vercel inválida, aplicando clave de respaldo garantizada.');
      supabase = getSupabase(true);
      [curatorRes, profileRes, listensRes] = await Promise.all([
        supabase.from('spotitracker_curator').select('*').order('updated_at', { ascending: false }),
        supabase.from('spotitracker_profile').select('state').eq('id', 'default').maybeSingle(),
        supabase
          .from('spotitracker_listens')
          .select('spotify_track_id,track_name,artist_name,image_url')
          .not('image_url', 'is', null)
          .order('played_at', { ascending: false })
          .limit(4000),
      ]);
    }

    if (curatorRes.error) {
      console.error('Error obteniendo spotitracker_curator en /api/playlists:', curatorRes.error);
      return NextResponse.json(
        { success: false, error: curatorRes.error.message },
        { status: 500 }
      );
    }

    const draftsMap = profileRes.data?.state?.curatorDrafts || {};
    const artworkIndex = buildListenArtworkIndex(listensRes.data || []);
    const dirtyRowIds = new Set<string>();

    const enrichedRows = (curatorRes.data || []).map((row: any) => {
      const molva = row?.settings?.molva || {};
      const status = molva.status || 'published';
      const releaseType = String(molva.release_type || '').toLowerCase();
      const isCompilation = releaseType === 'compilación' || releaseType === 'compilacion';
      const inferredCycleKey =
        !isCompilation && row.cycle_year && row.cycle_half
          ? `${row.cycle_year}-${row.cycle_half}`
          : '';
      const draftKey = molva.source_draft_key || inferredCycleKey;

      // Si no está publicada (draft o announced), manda Tune Tracker: sincronizar tracklist en vivo
      let nextRow = row;
      if (status !== 'published' && draftKey && draftsMap[draftKey]) {
        nextRow = mergeDraftIntoCuratorRow(row, draftsMap[draftKey]);
        if (hasDraftSyncDiff(row, nextRow)) {
          dirtyRowIds.add(String(row.id));
        }
      }

      // Enriquecer cada pista no-TBA con su carátula de spotitracker_listens o caché oEmbed
      const tracks = Array.isArray(nextRow.selected_tracks) ? nextRow.selected_tracks : [];
      const tracksWithArt = tracks.map((t: any, idx: number) => {
        const trackId = t.id || t.uri || `track-${nextRow.id}-${idx + 1}`;
        const meta = molva.trackMeta?.[trackId] || {};
        const isTba = Boolean(t.is_tba || meta.is_tba);
        if (isTba) return t;
        const cover = resolveTrackArtwork(t, artworkIndex);
        if (cover) return { ...t, cover_url: cover };
        const spId = extractSpotifyIdFromTrack(t);
        if (spId && oembedCoverCache.has(spId)) {
          return { ...t, cover_url: oembedCoverCache.get(spId)! };
        }
        return t;
      });

      const upgradedCover = molva.cover_url ? upgradeSpotifyImageUrl(molva.cover_url) : molva.cover_url;

      return {
        ...nextRow,
        settings: upgradedCover
          ? {
              ...(nextRow.settings || {}),
              molva: {
                ...(nextRow.settings?.molva || {}),
                cover_url: upgradedCover,
              },
            }
          : nextRow.settings,
        selected_tracks: tracksWithArt,
      };
    });

    // Resolver hasta 15 portadas aún faltantes vía Spotify oEmbed (solo pistas nuevas/no cacheadas)
    const missingSpIds = new Set<string>();
    for (const row of enrichedRows) {
      for (const t of row.selected_tracks || []) {
        if (t.is_tba || t.cover_url) continue;
        const spId = extractSpotifyIdFromTrack(t);
        if (spId && !oembedCoverCache.has(spId)) {
          missingSpIds.add(spId);
          if (missingSpIds.size >= 15) break;
        }
      }
      if (missingSpIds.size >= 15) break;
    }

    if (missingSpIds.size > 0) {
      await Promise.all(Array.from(missingSpIds).map((id) => fetchSpotifyOembedCover(id)));
      for (const row of enrichedRows) {
        row.selected_tracks = (row.selected_tracks || []).map((t: any) => {
          if (t.is_tba || t.cover_url) return t;
          const spId = extractSpotifyIdFromTrack(t);
          if (spId && oembedCoverCache.has(spId)) {
            return { ...t, cover_url: oembedCoverCache.get(spId)! };
          }
          return t;
        });
      }
    }

    // Persistir automáticamente en Supabase las playlists no publicadas sincronizadas desde Tune Tracker
    if (dirtyRowIds.size > 0) {
      const rowsToPersist = enrichedRows.filter((r: any) => dirtyRowIds.has(String(r.id)));
      await Promise.all(
        rowsToPersist.map((r: any) =>
          supabase
            .from('spotitracker_curator')
            .update({
              selected_tracks: r.selected_tracks,
              cycle_year: r.cycle_year,
              cycle_half: r.cycle_half,
              target_count: r.target_count,
              settings: r.settings,
              updated_at: new Date().toISOString(),
            })
            .eq('id', r.id)
        )
      ).catch((err) => {
        console.warn('No se pudieron persistir cambios sincronizados en Supabase:', err);
      });
    }

    const filteredRows = isAdmin
      ? enrichedRows
      : enrichedRows
          .filter((row: any) => row?.settings?.molva?.status !== 'draft')
          .map(sanitizeRowForPublic);

    const response = NextResponse.json({
      success: true,
      rows: filteredRows,
    });

    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');

    return response;
  } catch (err: any) {
    console.error('Excepción en /api/playlists:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error del servidor al obtener playlists.' },
      { status: 500 }
    );
  }
}
