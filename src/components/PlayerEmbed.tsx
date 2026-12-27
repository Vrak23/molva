'use client';

import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';

interface PlayerEmbedProps {
  spotifyUrl?: string;
  youtubeUrl?: string;
}

export function PlayerEmbed({ spotifyUrl, youtubeUrl }: PlayerEmbedProps) {
  const [activeTab, setActiveTab] = useState<'spotify' | 'youtube'>(
    spotifyUrl ? 'spotify' : youtubeUrl ? 'youtube' : 'spotify'
  );

  // Extraer ID de Spotify (playlist, album o track)
  const getSpotifyEmbedUrl = (url: string) => {
    try {
      const match = url.match(/(playlist|album|track)\/([a-zA-Z0-9]+)/);
      if (match && match[1] && match[2]) {
        return `https://open.spotify.com/embed/${match[1]}/${match[2]}?utm_source=generator&theme=0`;
      }
      return url;
    } catch {
      return url;
    }
  };

  // Extraer ID de YouTube Playlist o video
  const getYoutubeEmbedUrl = (url: string) => {
    try {
      const match = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        return `https://www.youtube-nocookie.com/embed/videoseries?list=${match[1]}`;
      }
      const vMatch = url.match(/(?:youtu\.be\/|watch\?v=)([a-zA-Z0-9_-]+)/);
      if (vMatch && vMatch[1]) {
        return `https://www.youtube-nocookie.com/embed/${vMatch[1]}`;
      }
      return url;
    } catch {
      return url;
    }
  };

  const hasSpotify = Boolean(spotifyUrl);
  const hasYoutube = Boolean(youtubeUrl);

  if (!hasSpotify && !hasYoutube) {
    return null;
  }

  return (
    <div className="bg-[#0d0d12] border border-white/[0.08] rounded-xl overflow-hidden shadow-xl">
      {/* Selector de plataforma */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.06] bg-[#08080c]/80">
        <div className="flex items-center gap-2">
          {hasSpotify && (
            <button
              type="button"
              onClick={() => setActiveTab('spotify')}
              className={`h-7 px-3 text-[11px] font-mono uppercase tracking-wider rounded-full transition-colors border ${
                activeTab === 'spotify'
                  ? 'bg-cyan-400 text-black border-cyan-300 font-semibold'
                  : 'text-[#9a9aa6] hover:text-white bg-[#121218] border-white/[0.08]'
              }`}
            >
              Spotify
            </button>
          )}

          {hasYoutube && (
            <button
              type="button"
              onClick={() => setActiveTab('youtube')}
              className={`h-7 px-3 text-[11px] font-mono uppercase tracking-wider rounded-full transition-colors border ${
                activeTab === 'youtube'
                  ? 'bg-cyan-400 text-black border-cyan-300 font-semibold'
                  : 'text-[#9a9aa6] hover:text-white bg-[#121218] border-white/[0.08]'
              }`}
            >
              YouTube
            </button>
          )}
        </div>

        <div>
          {activeTab === 'spotify' && spotifyUrl && (
            <a
              href={spotifyUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-mono text-[#9a9aa6] hover:text-cyan-300 flex items-center gap-1 transition-colors"
            >
              <span>Abrir App</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
          {activeTab === 'youtube' && youtubeUrl && (
            <a
              href={youtubeUrl}
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-mono text-[#9a9aa6] hover:text-cyan-300 flex items-center gap-1 transition-colors"
            >
              <span>Abrir App</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>

      {/* Frame del Reproductor */}
      <div className="w-full bg-black/60">
        {activeTab === 'spotify' && spotifyUrl && (
          <iframe
            src={getSpotifyEmbedUrl(spotifyUrl)}
            title="Reproductor de Spotify"
            width="100%"
            height="352"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            className="w-full border-0 rounded-b-xl"
          />
        )}

        {activeTab === 'youtube' && youtubeUrl && (
          <div className="aspect-video w-full">
            <iframe
              src={getYoutubeEmbedUrl(youtubeUrl)}
              title="Reproductor de YouTube"
              width="100%"
              height="100%"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
              className="w-full h-full border-0 rounded-b-xl"
            />
          </div>
        )}
      </div>
    </div>
  );
}
