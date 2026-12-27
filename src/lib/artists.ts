import { Playlist, Track } from '@/types';

export interface ArtistTrackEntry {
  track: Track;
  playlist: Playlist;
  position: number;
}

export interface ArtistSummary {
  slug: string;
  name: string;
  trackCount: number;
  releaseCount: number;
  totalPlays: number;
  singlesCount: number;
  coverUrl?: string;
  entries: ArtistTrackEntry[];
  releases: Playlist[];
}

export function artistSlug(name: string): string {
  return (
    name
      .toString()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '') || 'artista'
  );
}

/**
 * Divide un campo `artist` con colaboraciones ("A, B", "A feat. B", "A ft. B", "A & B")
 * en nombres individuales únicos conservando el orden de aparición.
 */
export function splitArtists(artistField?: string): string[] {
  if (!artistField || typeof artistField !== 'string') return [];

  const cleaned = artistField
    .replace(/\s*\((?:feat\.?|ft\.?|featuring)\s+([^)]+)\)/gi, ', $1')
    .replace(/\s+(?:feat\.?|ft\.?|featuring|with)\s+/gi, ', ')
    .replace(/\s+[x×]\s+/g, ', ')
    .replace(/\s*&\s*/g, ', ');

  const parts = cleaned
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of parts) {
    const key = artistSlug(part);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(part);
    }
  }
  return result;
}

export function extractSpotifyTrackId(track: Pick<Track, 'spotify_track_id' | 'uri'>): string {
  if (track.spotify_track_id && track.spotify_track_id.trim()) {
    return track.spotify_track_id.trim();
  }
  if (track.uri && track.uri.startsWith('spotify:track:')) {
    return track.uri.replace('spotify:track:', '').trim();
  }
  return '';
}

export function isTrackPlayable(track: Track): boolean {
  if (track.is_tba) return false;
  return Boolean(extractSpotifyTrackId(track) || (track.youtube_video_id && track.youtube_video_id.trim()));
}

/**
 * Agrega todos los artistas presentes en las playlists públicas,
 * contando cada aparición de pista individual (separando colaboraciones).
 */
export function buildArtistSummaries(playlists: Playlist[]): ArtistSummary[] {
  const map = new Map<
    string,
    {
      slug: string;
      name: string;
      totalPlays: number;
      singlesCount: number;
      coverUrl?: string;
      entries: ArtistTrackEntry[];
      releaseMap: Map<string, Playlist>;
    }
  >();

  for (const playlist of playlists) {
    if (playlist.status === 'draft') continue;
    const tracks = playlist.tracks || [];

    tracks.forEach((track, idx) => {
      if (track.is_tba) return;
      const names = splitArtists(track.artist);
      if (names.length === 0) return;

      for (const name of names) {
        const slug = artistSlug(name);
        let group = map.get(slug);
        if (!group) {
          group = {
            slug,
            name,
            totalPlays: 0,
            singlesCount: 0,
            coverUrl: track.cover_url || undefined,
            entries: [],
            releaseMap: new Map(),
          };
          map.set(slug, group);
        }

        group.entries.push({ track, playlist, position: idx + 1 });
        group.totalPlays += track.plays || 0;
        if (track.is_single) group.singlesCount += 1;
        if (!group.coverUrl && track.cover_url) group.coverUrl = track.cover_url;
        if (!group.releaseMap.has(playlist.id)) {
          group.releaseMap.set(playlist.id, playlist);
        }
      }
    });
  }

  return Array.from(map.values())
    .map((g) => {
      const releases = Array.from(g.releaseMap.values()).sort((a, b) => {
        const dA = new Date(a.release_date || a.created_at).getTime();
        const dB = new Date(b.release_date || b.created_at).getTime();
        return dB - dA;
      });
      const entries = [...g.entries].sort((a, b) => (b.track.plays || 0) - (a.track.plays || 0));

      return {
        slug: g.slug,
        name: g.name,
        trackCount: entries.length,
        releaseCount: releases.length,
        totalPlays: g.totalPlays,
        singlesCount: g.singlesCount,
        coverUrl: g.coverUrl,
        entries,
        releases,
      };
    })
    .sort((a, b) => {
      if (b.trackCount !== a.trackCount) return b.trackCount - a.trackCount;
      if (b.totalPlays !== a.totalPlays) return b.totalPlays - a.totalPlays;
      return a.name.localeCompare(b.name, 'es');
    });
}
