'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Track } from '@/types';
import { extractSpotifyTrackId } from '@/lib/artists';

export type PlayerPlatform = 'spotify' | 'youtube';

export interface ActiveTrackState {
  id: string;
  title: string;
  artist: string;
  coverUrl?: string;
  playlistSlug?: string;
  playlistTitle?: string;
  spotifyTrackId?: string;
  youtubeVideoId?: string;
  platform: PlayerPlatform;
}

interface PlayerContextValue {
  activeTrack: ActiveTrackState | null;
  playTrack: (
    track: Track,
    options?: {
      playlistSlug?: string;
      playlistTitle?: string;
      preferredPlatform?: PlayerPlatform;
    }
  ) => void;
  switchPlatform: (platform: PlayerPlatform) => void;
  closePlayer: () => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [activeTrack, setActiveTrack] = useState<ActiveTrackState | null>(null);

  const playTrack = useCallback(
    (
      track: Track,
      options?: {
        playlistSlug?: string;
        playlistTitle?: string;
        preferredPlatform?: PlayerPlatform;
      }
    ) => {
      const spotifyTrackId = extractSpotifyTrackId(track);
      const youtubeVideoId = track.youtube_video_id?.trim() || '';

      if (!spotifyTrackId && !youtubeVideoId) return;

      let platform: PlayerPlatform = options?.preferredPlatform || 'spotify';
      if (platform === 'spotify' && !spotifyTrackId && youtubeVideoId) {
        platform = 'youtube';
      } else if (platform === 'youtube' && !youtubeVideoId && spotifyTrackId) {
        platform = 'spotify';
      }

      setActiveTrack({
        id: track.id,
        title: track.title,
        artist: track.artist,
        coverUrl: track.cover_url,
        playlistSlug: options?.playlistSlug,
        playlistTitle: options?.playlistTitle,
        spotifyTrackId: spotifyTrackId || undefined,
        youtubeVideoId: youtubeVideoId || undefined,
        platform,
      });
    },
    []
  );

  const switchPlatform = useCallback((platform: PlayerPlatform) => {
    setActiveTrack((prev) => {
      if (!prev) return null;
      if (platform === 'spotify' && !prev.spotifyTrackId) return prev;
      if (platform === 'youtube' && !prev.youtubeVideoId) return prev;
      return { ...prev, platform };
    });
  }, []);

  const closePlayer = useCallback(() => {
    setActiveTrack(null);
  }, []);

  const value = useMemo<PlayerContextValue>(
    () => ({ activeTrack, playTrack, switchPlatform, closePlayer }),
    [activeTrack, playTrack, switchPlatform, closePlayer]
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('usePlayer debe usarse dentro de PlayerProvider');
  }
  return ctx;
}
