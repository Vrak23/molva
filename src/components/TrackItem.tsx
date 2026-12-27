'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Track } from '@/types';
import { ChevronDown, ChevronUp, FileText, Play, Lock, Star, Disc, TrendingUp, History } from 'lucide-react';
import { formatFirstPlayedEs, formatLocalDateEs } from '@/lib/format-export';
import { artistSlug, isTrackPlayable, splitArtists } from '@/lib/artists';
import { usePlayer } from '@/components/PlayerContext';

interface TrackItemProps {
  track: Track;
  index: number;
  playlistSlug?: string;
  playlistTitle?: string;
  showPlays?: boolean;
  showDuration?: boolean;
  showNotesColumn?: boolean;
  showCovers?: boolean;
  isTopStreamed?: boolean;
}

export function TrackItem({
  track,
  index,
  playlistSlug,
  playlistTitle,
  showPlays = false,
  showDuration = false,
  showNotesColumn = false,
  showCovers = true,
  isTopStreamed = false,
}: TrackItemProps) {
  const { activeTrack, playTrack } = usePlayer();
  const [isOpen, setIsOpen] = useState(Boolean(track.notes));
  const [isHovered, setIsHovered] = useState(false);

  const formatDuration = (ms?: number) => {
    if (!ms) return '—';
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const displayPos = track.position || index + 1;

  // Fila de pista por anunciar (TBA)
  if (track.is_tba) {
    return (
      <div className="py-2.5 px-2.5 sm:px-3.5 rounded-lg opacity-55 select-none">
        <div className="flex items-center gap-2.5 sm:gap-3.5">
          <div className="w-6 text-right flex-shrink-0 font-mono text-xs text-[#565660] tabular-nums">
            {String(displayPos).padStart(2, '0')}
          </div>

          {showCovers && (
            <div className="w-9 h-9 rounded-md bg-[#0a0a0f] border border-dashed border-white/[0.1] flex items-center justify-center flex-shrink-0">
              <Lock className="w-3.5 h-3.5 text-[#5e5e6a]" />
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="text-[13px] sm:text-sm font-medium text-[#7e7e8a] italic truncate pr-1">
              Pista por anunciar
            </p>
            <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-[#555562]">
              TBA
            </p>
          </div>

          {showPlays && (
            <div className="w-14 sm:w-20 flex-shrink-0 flex justify-end">
              <span className="text-[11px] font-mono text-[#3d3d46] pr-2">—</span>
            </div>
          )}

          {showDuration && (
            <div className="hidden sm:flex w-12 flex-shrink-0 justify-end font-mono text-xs text-[#3d3d46]">
              —
            </div>
          )}

          {showNotesColumn && (
            <div className="w-8 sm:w-[70px] flex-shrink-0" />
          )}
        </div>
      </div>
    );
  }

  const hasNotes = Boolean(track.notes && track.notes.trim().length > 0);
  const singleDate = track.single_release_date
    ? formatLocalDateEs(track.single_release_date, undefined, 'short')
    : '';
  const firstPlayedLabel = formatFirstPlayedEs(track.first_played);
  const playable = isTrackPlayable(track);
  const isPlaying = activeTrack?.id === track.id;
  const artists = splitArtists(track.artist);

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`group py-2.5 px-2.5 sm:px-3.5 rounded-lg transition-colors duration-150 ${
        isPlaying
          ? 'bg-cyan-400/[0.08]'
          : track.is_featured
          ? 'bg-cyan-400/[0.04] hover:bg-cyan-400/[0.08]'
          : 'hover:bg-[#14141a]'
      }`}
    >
      <div className="flex items-center gap-2.5 sm:gap-3.5">
        {/* Número de Pista / Botón Reproducir */}
        <div className="w-6 text-right flex-shrink-0 flex items-center justify-end font-mono text-xs text-[#6e6e78]">
          {playable ? (
            <button
              type="button"
              onClick={() => playTrack(track, { playlistSlug, playlistTitle })}
              aria-label={`Reproducir ${track.title}`}
              title={`Reproducir ${track.title}`}
              className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-cyan-400/15 transition-colors"
            >
              {isHovered || isPlaying ? (
                <Play className={`w-3.5 h-3.5 translate-x-[0.5px] ${isPlaying ? 'text-cyan-400 fill-cyan-400' : 'text-white fill-white'}`} />
              ) : (
                <span className="tabular-nums">{String(displayPos).padStart(2, '0')}</span>
              )}
            </button>
          ) : (
            <span className="tabular-nums">{String(displayPos).padStart(2, '0')}</span>
          )}
        </div>

        {/* Mini-portada desde Tune Tracker (spotitracker_listens) */}
        {showCovers && (
          <div className="relative w-9 h-9 rounded-md overflow-hidden bg-[#101016] border border-white/[0.08] flex-shrink-0 flex items-center justify-center">
            {track.cover_url ? (
              <Image
                src={track.cover_url}
                alt={track.album || track.title}
                fill
                unoptimized
                sizes="36px"
                className="object-cover"
              />
            ) : (
              <Disc className="w-4 h-4 text-[#3e3e48]" />
            )}
          </div>
        )}

        {/* Título, Micro-etiquetas, Artista y Álbum */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <h4 className={`text-[13px] sm:text-sm font-semibold truncate transition-colors leading-snug max-w-full ${isPlaying ? 'text-cyan-300' : 'text-white group-hover:text-cyan-300'}`}>
              {track.title}
            </h4>

            {track.is_single && (
              <span
                title={singleDate ? `Single lanzado el ${singleDate}` : 'Single oficial'}
                className="inline-flex items-center px-1.5 py-0.5 rounded bg-cyan-400/15 border border-cyan-400/30 text-[9px] font-mono font-semibold uppercase tracking-[0.12em] text-cyan-300 flex-shrink-0"
              >
                Single
              </span>
            )}

            {track.is_featured && (
              <span
                title="Pista destacada"
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/[0.08] border border-white/[0.14] text-[9px] font-mono uppercase tracking-wider text-zinc-100 flex-shrink-0"
              >
                <Star className="w-2.5 h-2.5 fill-cyan-400 text-cyan-400" />
                <span className="hidden xs:inline">Clave</span>
              </span>
            )}

            {track.is_surge_or_peak && (
              <span
                title="Pico de escucha en el ciclo (Tune Tracker)"
                className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/12 border border-emerald-500/25 text-[9px] font-mono uppercase tracking-wider text-emerald-300 flex-shrink-0"
              >
                <TrendingUp className="w-2.5 h-2.5" />
                <span>Pico</span>
              </span>
            )}

            {track.is_past_stage && (
              <span
                title="Rescatada de una etapa o año anterior (Tune Tracker)"
                className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-[9px] font-mono uppercase tracking-wider text-amber-300 flex-shrink-0"
              >
                <History className="w-2.5 h-2.5" />
                <span>Rescatada</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#8c8c96] truncate mt-0.5">
            <span className="truncate group-hover:text-zinc-200 transition-colors">
              {artists.length > 0 ? (
                artists.map((name, i) => (
                  <React.Fragment key={artistSlug(name)}>
                    {i > 0 && <span className="text-zinc-600">, </span>}
                    <Link
                      href={`/artistas/${artistSlug(name)}`}
                      className="hover:text-cyan-300 transition-colors"
                    >
                      {name}
                    </Link>
                  </React.Fragment>
                ))
              ) : (
                track.artist
              )}
            </span>
            {track.album && (
              <>
                <span className="text-[#454550] flex-shrink-0 hidden xs:inline">•</span>
                <span className="text-[#656570] truncate hidden xs:inline">{track.album}</span>
              </>
            )}
            {track.is_single && singleDate && (
              <>
                <span className="text-[#454550] flex-shrink-0 hidden sm:inline">•</span>
                <span className="text-cyan-300/75 font-mono text-[10px] flex-shrink-0 hidden sm:inline">
                  {singleDate}
                </span>
              </>
            )}
            {firstPlayedLabel && (
              <>
                <span className="text-[#454550] flex-shrink-0 hidden md:inline">•</span>
                <span className="text-[#5e5e6a] font-mono text-[10px] flex-shrink-0 hidden md:inline">
                  Desc. {firstPlayedLabel}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Columna fija: Streams */}
        {showPlays && (
          <div className="w-14 sm:w-20 flex-shrink-0 flex justify-end">
            {track.plays !== undefined && track.plays > 0 ? (
              <div
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] sm:text-[11px] font-mono transition-colors ${
                  isTopStreamed
                    ? 'bg-cyan-400/12 border-cyan-400/40 text-cyan-200'
                    : 'bg-[#0a0a0e] border-white/[0.08] text-zinc-300 group-hover:border-cyan-500/30'
                }`}
                title={isTopStreamed ? `Más escuchada: ${track.plays} reproducciones` : `${track.plays} reproducciones en Tune Tracker`}
              >
                <Play className="w-2.5 h-2.5 text-cyan-400 fill-cyan-400 flex-shrink-0" />
                <span className="tabular-nums font-semibold">{track.plays.toLocaleString('es-ES')}</span>
              </div>
            ) : (
              <span className="text-[11px] font-mono text-[#484852] pr-2">—</span>
            )}
          </div>
        )}

        {/* Columna fija: Duración */}
        {showDuration && (
          <div className="hidden sm:flex w-12 flex-shrink-0 justify-end font-mono text-xs text-[#7c7c88] tabular-nums">
            {formatDuration(track.duration_ms)}
          </div>
        )}

        {/* Columna fija: Nota curatorial */}
        {showNotesColumn && (
          <div className="w-8 sm:w-[70px] flex-shrink-0 flex justify-end">
            {hasNotes && (
              <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className={`h-7 inline-flex items-center justify-center gap-1 text-[10px] sm:text-[11px] font-mono uppercase px-2 rounded-md border transition-colors ${
                  isOpen
                    ? 'bg-cyan-400/10 border-cyan-400/30 text-cyan-300'
                    : 'bg-[#181820] border-white/[0.08] text-[#9a9aa6] hover:text-white hover:border-white/20'
                }`}
                title={isOpen ? 'Ocultar nota de curaduría' : 'Leer nota de curaduría'}
                aria-expanded={isOpen}
              >
                <FileText className="w-3 h-3 text-cyan-400 flex-shrink-0" />
                <span className="hidden sm:inline">Nota</span>
                {isOpen ? (
                  <ChevronUp className="w-3 h-3 hidden sm:inline flex-shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 hidden sm:inline flex-shrink-0" />
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bloque Desplegable de Notas del Curador */}
      {hasNotes && isOpen && (
        <div className={`mt-2.5 ml-2 ${showCovers ? 'sm:ml-[86px]' : 'sm:ml-[38px]'} pl-3.5 pr-3.5 py-2.5 border-l-2 border-cyan-400/75 bg-[#08080c] rounded-r-xl border-y border-r border-white/[0.05]`}>
          <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-cyan-400 mb-1 flex items-center gap-1.5 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(0,240,255,0.6)]" />
            <span>Memoria Curatorial</span>
          </div>
          <p className="text-xs sm:text-[13px] text-[#d4d4dc] leading-relaxed font-sans italic">
            &ldquo;{track.notes}&rdquo;
          </p>
        </div>
      )}
    </div>
  );
}
