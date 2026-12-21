'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Playlist } from '@/types';
import { Disc, Calendar, User, Play, Music2 } from 'lucide-react';

interface PlaylistCardProps {
  playlist: Playlist;
}

function formatReleaseDate(dateStr?: string, fallbackIso?: string): string {
  const source = dateStr || fallbackIso;
  if (!source) return '';
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(source);
  const date = ymdMatch
    ? new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]))
    : new Date(source);

  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function PlaylistCard({ playlist }: PlaylistCardProps) {
  const [isHovered, setIsHovered] = useState(false);

  const releaseFormatted = formatReleaseDate(playlist.release_date, playlist.created_at);

  return (
    <article
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group relative flex flex-col h-full bg-[#0d0d12] border border-white/[0.08] rounded-xl overflow-hidden transition-[transform,border-color,box-shadow] duration-300 hover:border-white/[0.22] hover:-translate-y-1 shadow-lg hover:shadow-[0_18px_36px_-15px_rgba(0,0,0,0.9)]"
    >
      {/* Resplandor ambiental adaptativo estilo Tidal */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-500 rounded-xl"
        style={{
          background: `radial-gradient(circle at 50% 0%, ${playlist.dominant_color || '#333'} 0%, transparent 72%)`,
          opacity: isHovered ? 0.30 : 0,
        }}
      />

      {/* Portada / Artwork con Play Overlay de Tidal */}
      <Link
        href={`/playlist/${playlist.slug}`}
        className="relative aspect-square w-full bg-[#14141a] overflow-hidden border-b border-white/[0.06] block flex-shrink-0"
      >
        {playlist.cover_url ? (
          <Image
            src={playlist.cover_url}
            alt={playlist.title}
            fill
            unoptimized={playlist.cover_url.startsWith('data:')}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1280px) 33vw, 25vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-[#101015] text-[#555560] space-y-2">
            <Disc className="w-12 h-12 text-[#3a3a44]" />
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#707080]">Tune Tracker</span>
          </div>
        )}

        {/* Gradiente oscuro inferior para legibilidad */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent opacity-55 group-hover:opacity-80 transition-opacity" />

        {/* Botón Flotante Play Estilo Tidal (Aparece en Hover) */}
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
              {playlist.title}
            </h2>
          </Link>

          {/* Descripción con altura consistente para alinear tarjetas */}
          <p className="text-xs text-[#8c8c96] line-clamp-2 leading-relaxed font-sans min-h-[2.45rem]">
            {playlist.description || playlist.period_str || 'Selección curada en Tune Tracker.'}
          </p>
        </div>

        {/* Pie de Tarjeta: Fecha de Lanzamiento y Catálogo */}
        <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[#7e7e8a] font-mono">
          <div className="flex items-center gap-1.5 min-w-0">
            <Calendar className="w-3.5 h-3.5 text-[#5a5a66] flex-shrink-0" />
            <span className="text-[11px] truncate tabular-nums">{releaseFormatted}</span>
          </div>

          <span className="text-[10px] text-[#92929e] uppercase tracking-[0.14em] font-mono flex-shrink-0 tabular-nums">
            {playlist.catalog_number || 'TT-01'}
          </span>
        </div>
      </div>
    </article>
  );
}
