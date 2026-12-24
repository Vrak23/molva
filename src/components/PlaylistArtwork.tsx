'use client';

import React from 'react';
import Image from 'next/image';
import { Playlist } from '@/types';
import { Disc, Sparkles } from 'lucide-react';
import { getDisplayTitle } from '@/lib/format-export';

interface PlaylistArtworkProps {
  playlist: Playlist;
  sizes?: string;
  priority?: boolean;
  hoverScale?: boolean;
  compact?: boolean;
}

export function getPlaylistCollageUrls(playlist: Playlist): string[] {
  const seen = new Set<string>();
  const urls: string[] = [];
  for (const t of playlist.tracks || []) {
    if (t.is_tba || !t.cover_url) continue;
    if (!seen.has(t.cover_url)) {
      seen.add(t.cover_url);
      urls.push(t.cover_url);
      if (urls.length >= 4) break;
    }
  }
  return urls;
}

export function PlaylistArtwork({
  playlist,
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw',
  priority = false,
  hoverScale = true,
  compact = false,
}: PlaylistArtworkProps) {
  const displayTitle = getDisplayTitle(playlist);
  const isAnnounced = playlist.status === 'announced';
  const scaleClass = hoverScale ? 'transition-transform duration-700 ease-out group-hover:scale-[1.04]' : '';

  // 1. Portada personalizada explícita
  if (playlist.cover_url) {
    return (
      <Image
        src={playlist.cover_url}
        alt={displayTitle}
        fill
        priority={priority}
        unoptimized={playlist.cover_url.startsWith('data:') || playlist.cover_url.startsWith('http')}
        sizes={sizes}
        className={`object-cover ${scaleClass}`}
      />
    );
  }

  // 2. Álbum anunciado sin portada (y sin collage activado) -> Portada TBA
  if (isAnnounced && !playlist.use_collage_cover) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#0a0a0f] text-[#555560] space-y-2 p-3 text-center">
        <div className={`${compact ? 'w-8 h-8' : 'w-12 h-12'} rounded-full border border-dashed border-cyan-400/40 flex items-center justify-center bg-cyan-400/[0.05]`}>
          <Sparkles className={`${compact ? 'w-3.5 h-3.5' : 'w-5 h-5'} text-cyan-400/80`} />
        </div>
        <span className={`${compact ? 'text-[9px]' : 'text-[11px]'} font-mono uppercase tracking-[0.24em] text-cyan-300/90 font-semibold`}>
          {compact ? 'TBA' : 'Portada TBA'}
        </span>
        {!compact && playlist.expected_release_label && (
          <span className="text-[10px] font-mono text-[#7c7c8a] truncate max-w-full">
            {playlist.expected_release_label}
          </span>
        )}
      </div>
    );
  }

  // 3. Collage automático 2x2 con las carátulas de spotitracker_listens
  const collageUrls = getPlaylistCollageUrls(playlist);

  if (collageUrls.length >= 4) {
    return (
      <div className={`grid grid-cols-2 grid-rows-2 w-full h-full bg-[#0a0a0f] ${scaleClass}`}>
        {collageUrls.slice(0, 4).map((url, idx) => (
          <div key={`${url}-${idx}`} className="relative w-full h-full overflow-hidden border-[0.5px] border-black/40">
            <Image
              src={url}
              alt=""
              fill
              unoptimized
              sizes={sizes}
              className="object-cover"
            />
          </div>
        ))}
      </div>
    );
  }

  if (collageUrls.length >= 2) {
    return (
      <div className={`grid grid-cols-2 w-full h-full bg-[#0a0a0f] ${scaleClass}`}>
        {collageUrls.slice(0, 2).map((url, idx) => (
          <div key={`${url}-${idx}`} className="relative w-full h-full overflow-hidden border-[0.5px] border-black/40">
            <Image
              src={url}
              alt=""
              fill
              unoptimized
              sizes={sizes}
              className="object-cover"
            />
          </div>
        ))}
      </div>
    );
  }

  if (collageUrls.length === 1) {
    return (
      <Image
        src={collageUrls[0]}
        alt={displayTitle}
        fill
        priority={priority}
        unoptimized
        sizes={sizes}
        className={`object-cover ${scaleClass}`}
      />
    );
  }

  // 4. Placeholder genérico
  return (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[#101015] text-[#555560] space-y-2">
      <Disc className={`${compact ? 'w-7 h-7' : 'w-12 h-12'} text-[#3a3a44]`} />
      {!compact && (
        <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#707080]">Tune Tracker</span>
      )}
    </div>
  );
}
