'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Playlist } from '@/types';
import { Disc, Calendar, User, Play, Sparkles, Lock } from 'lucide-react';
import { formatLocalDateEs, getDisplayTitle } from '@/lib/format-export';

interface PlaylistCardProps {
  playlist: Playlist;
}

export function PlaylistCard({ playlist }: PlaylistCardProps) {
  const [isHovered, setIsHovered] = useState(false);

  const isAnnounced = playlist.status === 'announced';
  const isDraft = playlist.status === 'draft';
  const displayTitle = getDisplayTitle(playlist);

  const tracks = playlist.tracks || [];
  const revealedTracks = tracks.filter(t => !t.is_tba);
  const singlesCount = revealedTracks.filter(t => t.is_single).length;
  const totalExpected = Math.max(playlist.target_count || 0, tracks.length);

  const dateLabel = isAnnounced && playlist.expected_release_label
    ? playlist.expected_release_label
    : formatLocalDateEs(playlist.release_date, playlist.created_at, 'short');

  const rolloutSummary = isAnnounced && totalExpected > 0
    ? `${revealedTracks.length}/${totalExpected} reveladas`
    : singlesCount > 0
      ? `${singlesCount} ${singlesCount === 1 ? 'single' : 'singles'}`
      : null;

  return (
    <article
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`group relative flex flex-col h-full bg-[#0d0d12] border rounded-xl overflow-hidden transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 shadow-lg hover:shadow-[0_18px_36px_-15px_rgba(0,0,0,0.9)] ${
        isAnnounced
          ? 'border-cyan-400/25 hover:border-cyan-400/50'
          : 'border-white/[0.08] hover:border-white/[0.22]'
      }`}
    >
      {/* Resplandor ambiental adaptativo */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-500 rounded-xl"
        style={{
          background: `radial-gradient(circle at 50% 0%, ${
            isAnnounced ? '#00f0ff' : (playlist.dominant_color || '#333')
          } 0%, transparent 72%)`,
          opacity: isHovered ? (isAnnounced ? 0.16 : 0.30) : 0,
        }}
      />

      {/* Portada / Artwork */}
      <Link
        href={`/playlist/${playlist.slug}`}
        className="relative aspect-square w-full bg-[#14141a] overflow-hidden border-b border-white/[0.06] block flex-shrink-0"
      >
        {playlist.cover_url ? (
          <Image
            src={playlist.cover_url}
            alt={displayTitle}
            fill
            unoptimized={playlist.cover_url.startsWith('data:')}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-[#0a0a0f] text-[#555560] space-y-2.5 p-4 text-center">
            {isAnnounced ? (
              <>
                <div className="w-12 h-12 rounded-full border border-dashed border-cyan-400/35 flex items-center justify-center bg-cyan-400/[0.05]">
                  <Sparkles className="w-5 h-5 text-cyan-400/80" />
                </div>
                <span className="text-[11px] font-mono uppercase tracking-[0.26em] text-cyan-300/90 font-semibold">
                  Portada TBA
                </span>
                {playlist.expected_release_label && (
                  <span className="text-[10px] font-mono text-[#7c7c8a]">
                    {playlist.expected_release_label}
                  </span>
                )}
              </>
            ) : (
              <>
                <Disc className="w-12 h-12 text-[#3a3a44]" />
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#707080]">Tune Tracker</span>
              </>
            )}
          </div>
        )}

        {/* Badges de estado */}
        {(isAnnounced || isDraft) && (
          <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10">
            {isAnnounced && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/80 backdrop-blur-md border border-cyan-400/40 text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-cyan-300 shadow-lg">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                Próximamente
              </span>
            )}
            {isDraft && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/80 backdrop-blur-md border border-amber-400/40 text-[10px] font-mono font-semibold uppercase tracking-[0.14em] text-amber-300 shadow-lg">
                <Lock className="w-2.5 h-2.5" />
                Borrador
              </span>
            )}
          </div>
        )}

        {/* Gradiente oscuro inferior */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent opacity-55 group-hover:opacity-80 transition-opacity" />

        {/* Botón Flotante Play Estilo Tidal */}
        <div className="absolute bottom-3 right-3 w-9 h-9 rounded-full bg-white text-black flex items-center justify-center shadow-[0_8px_20px_rgba(0,0,0,0.6)] transform translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-300 ease-out">
          <Play className="w-3.5 h-3.5 fill-black text-black ml-0.5" />
        </div>
      </Link>

      {/* Información del Lanzamiento */}
      <div className="relative z-10 p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          {/* Fila Superior: Curador y Formato */}
          <div className="flex min-w-0 items-center justify-between gap-2 text-[11px]">
            <Link
              href={`/u/${playlist.creator_username}`}
              className="flex min-w-0 items-center gap-1.5 text-[#9a9aa4] hover:text-white transition-colors"
            >
              {playlist.creator_avatar ? (
                <div className="relative w-4 h-4 rounded-full overflow-hidden border border-zinc-700 flex-shrink-0">
                  <Image
                    src={playlist.creator_avatar}
                    alt={playlist.creator_username}
                    fill
                    unoptimized={playlist.creator_avatar.startsWith('data:')}
                    className="object-cover"
                  />
                </div>
              ) : (
                <User className="w-3.5 h-3.5 text-[#6c6c76] flex-shrink-0" />
              )}
              <span className="truncate font-mono text-[11px]">
                @{playlist.creator_username}
              </span>
            </Link>

            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 bg-white/[0.05] px-2 py-0.5 rounded-full flex-shrink-0">
              {playlist.release_type || 'Semestral'}
            </span>
          </div>

          {/* Título de la Playlist */}
          <Link href={`/playlist/${playlist.slug}`} className="block pt-0.5">
            <h2 className="text-[15px] sm:text-base font-bold tracking-tight text-white line-clamp-1 group-hover:text-cyan-300 transition-colors font-sans leading-snug">
              {displayTitle}
            </h2>
          </Link>

          {/* Descripción con altura consistente */}
          <p className="text-xs text-[#8c8c96] line-clamp-2 leading-relaxed font-sans min-h-[2.45rem]">
            {isAnnounced && !playlist.description
              ? (rolloutSummary ? `Lanzamiento anunciado — ${rolloutSummary}.` : 'Lanzamiento anunciado. Detalles próximamente.')
              : (playlist.description || playlist.period_str || 'Selección curada en Tune Tracker.')}
          </p>
        </div>

        {/* Pie de Tarjeta */}
        <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[#7e7e8a] font-mono">
          <div className="flex items-center gap-1.5 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-[#5a5a66] flex-shrink-0" />
            <span className={`text-[11px] truncate tabular-nums ${isAnnounced && playlist.expected_release_label ? 'text-cyan-300/90' : ''}`}>
              {dateLabel}
            </span>
          </div>

          <span className="text-[10px] text-[#92929e] uppercase tracking-[0.12em] font-mono flex-shrink-0 tabular-nums">
            {rolloutSummary && isAnnounced ? rolloutSummary : (playlist.catalog_number || 'TT-01')}
          </span>
        </div>
      </div>
    </article>
  );
}
