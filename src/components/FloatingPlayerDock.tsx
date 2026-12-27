'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Disc3, ExternalLink, X } from 'lucide-react';
import { usePlayer } from '@/components/PlayerContext';

export function FloatingPlayerDock() {
  const { activeTrack, switchPlatform, closePlayer } = usePlayer();

  if (!activeTrack) return null;

  const hasBoth = Boolean(activeTrack.spotifyTrackId && activeTrack.youtubeVideoId);
  const externalUrl =
    activeTrack.platform === 'spotify' && activeTrack.spotifyTrackId
      ? `https://open.spotify.com/track/${encodeURIComponent(activeTrack.spotifyTrackId)}`
      : activeTrack.youtubeVideoId
      ? `https://www.youtube.com/watch?v=${encodeURIComponent(activeTrack.youtubeVideoId)}`
      : '';

  return (
    <aside
      aria-label="Reproductor de pista"
      className="fixed bottom-0 inset-x-0 lg:left-[268px] z-50 border-t border-white/[0.12] bg-[#08080c]/95 backdrop-blur-xl shadow-[0_-16px_48px_rgba(0,0,0,0.8)] animate-fadeIn"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-10 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
        {/* Información de pista + acciones */}
        <div className="flex items-center justify-between gap-3 sm:w-[270px] flex-shrink-0 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="relative w-10 h-10 rounded-md overflow-hidden bg-[#14141a] border border-white/[0.08] flex-shrink-0 flex items-center justify-center">
              {activeTrack.coverUrl ? (
                <Image
                  src={activeTrack.coverUrl}
                  alt=""
                  fill
                  unoptimized
                  sizes="40px"
                  className="object-cover"
                />
              ) : (
                <Disc3 className="w-4 h-4 text-[#585866]" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{activeTrack.title}</p>
              <p className="text-[11px] text-[#8c8c96] truncate">
                {activeTrack.artist}
                {activeTrack.playlistSlug && activeTrack.playlistTitle ? (
                  <>
                    <span className="text-zinc-700 mx-1">•</span>
                    <Link
                      href={`/playlist/${activeTrack.playlistSlug}`}
                      className="hover:text-cyan-300 transition-colors"
                    >
                      {activeTrack.playlistTitle}
                    </Link>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:hidden flex-shrink-0">
            {hasBoth && (
              <div className="inline-flex rounded-full bg-[#121218] border border-white/[0.08] p-0.5 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() => switchPlatform('spotify')}
                  className={`px-2 py-0.5 rounded-full transition-colors ${
                    activeTrack.platform === 'spotify' ? 'bg-cyan-400 text-black font-semibold' : 'text-[#8c8c96]'
                  }`}
                >
                  SP
                </button>
                <button
                  type="button"
                  onClick={() => switchPlatform('youtube')}
                  className={`px-2 py-0.5 rounded-full transition-colors ${
                    activeTrack.platform === 'youtube' ? 'bg-cyan-400 text-black font-semibold' : 'text-[#8c8c96]'
                  }`}
                >
                  YT
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={closePlayer}
              aria-label="Cerrar reproductor"
              className="w-8 h-8 rounded-full bg-[#121218] border border-white/[0.08] text-[#9a9aa6] hover:text-white flex items-center justify-center"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Iframe oficial de reproducción */}
        <div className="flex-1 min-w-0">
          {activeTrack.platform === 'spotify' && activeTrack.spotifyTrackId ? (
            <iframe
              key={`sp-${activeTrack.spotifyTrackId}`}
              src={`https://open.spotify.com/embed/track/${encodeURIComponent(activeTrack.spotifyTrackId)}?utm_source=generator&theme=0`}
              title={`Reproducir ${activeTrack.title} en Spotify`}
              width="100%"
              height="80"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
              className="w-full rounded-xl border-0 bg-[#121218]"
            />
          ) : activeTrack.youtubeVideoId ? (
            <iframe
              key={`yt-${activeTrack.youtubeVideoId}`}
              src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeTrack.youtubeVideoId)}?rel=0`}
              title={`Reproducir ${activeTrack.title} en YouTube`}
              width="100%"
              height="80"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              loading="lazy"
              className="w-full rounded-xl border-0 bg-black"
            />
          ) : null}
        </div>

        {/* Controles de escritorio */}
        <div className="hidden sm:flex items-center gap-2 flex-shrink-0">
          {hasBoth && (
            <div className="inline-flex rounded-full bg-[#121218] border border-white/[0.08] p-0.5 text-[10px] font-mono uppercase">
              <button
                type="button"
                onClick={() => switchPlatform('spotify')}
                className={`px-2.5 py-1 rounded-full transition-colors ${
                  activeTrack.platform === 'spotify'
                    ? 'bg-cyan-400 text-black font-semibold'
                    : 'text-[#8c8c96] hover:text-white'
                }`}
              >
                Spotify
              </button>
              <button
                type="button"
                onClick={() => switchPlatform('youtube')}
                className={`px-2.5 py-1 rounded-full transition-colors ${
                  activeTrack.platform === 'youtube'
                    ? 'bg-cyan-400 text-black font-semibold'
                    : 'text-[#8c8c96] hover:text-white'
                }`}
              >
                YouTube
              </button>
            </div>
          )}

          {externalUrl && (
            <a
              href={externalUrl}
              target="_blank"
              rel="noreferrer"
              title="Abrir en la app"
              aria-label="Abrir pista en la aplicación externa"
              className="w-8 h-8 rounded-full bg-[#121218] border border-white/[0.08] text-[#9a9aa6] hover:text-cyan-300 hover:border-cyan-400/40 transition-colors flex items-center justify-center"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}

          <button
            type="button"
            onClick={closePlayer}
            title="Cerrar reproductor"
            aria-label="Cerrar reproductor"
            className="w-8 h-8 rounded-full bg-[#121218] border border-white/[0.08] text-[#9a9aa6] hover:text-white hover:border-white/20 transition-colors flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
