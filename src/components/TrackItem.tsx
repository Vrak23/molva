'use client';

import React, { useState } from 'react';
import { Track } from '@/types';
import { ChevronDown, ChevronUp, FileText, Play } from 'lucide-react';

interface TrackItemProps {
  track: Track;
  index: number;
  showPlays?: boolean;
  showDuration?: boolean;
  showNotesColumn?: boolean;
}

export function TrackItem({
  track,
  index,
  showPlays = false,
  showDuration = false,
  showNotesColumn = false,
}: TrackItemProps) {
  const [isOpen, setIsOpen] = useState(Boolean(track.notes));
  const [isHovered, setIsHovered] = useState(false);

  const formatDuration = (ms?: number) => {
    if (!ms) return '—';
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const hasNotes = Boolean(track.notes && track.notes.trim().length > 0);

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group py-2.5 px-2.5 sm:px-3.5 rounded-lg transition-colors duration-150 hover:bg-[#14141a]"
    >
      <div className="flex items-center gap-2.5 sm:gap-3.5">
        {/* Número de Pista / Play Icon */}
        <div className="w-6 text-right flex-shrink-0 flex items-center justify-end font-mono text-xs text-[#6e6e78]">
          {isHovered ? (
            <Play className="w-3.5 h-3.5 text-white fill-white translate-x-0.5" />
          ) : (
            <span className="tabular-nums">{String(index + 1).padStart(2, '0')}</span>
          )}
        </div>

        {/* Título, Artista y Álbum */}
        <div className="min-w-0 flex-1">
          <h4 className="text-[13px] sm:text-sm font-semibold text-white truncate group-hover:text-cyan-300 transition-colors leading-snug">
            {track.title}
          </h4>
          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#8c8c96] truncate mt-0.5">
            <span className="truncate group-hover:text-zinc-200 transition-colors">{track.artist}</span>
            {track.album && (
              <>
                <span className="text-[#454550] flex-shrink-0 hidden xs:inline">•</span>
                <span className="text-[#656570] truncate hidden xs:inline">{track.album}</span>
              </>
            )}
          </div>
        </div>

        {/* Columna fija: Streams */}
        {showPlays && (
          <div className="w-14 sm:w-20 flex-shrink-0 flex justify-end">
            {track.plays !== undefined && track.plays > 0 ? (
              <div
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0a0a0e] border border-white/[0.08] text-[10px] sm:text-[11px] font-mono text-zinc-300 group-hover:border-cyan-500/30 transition-colors"
                title={`${track.plays} reproducciones en Tune Tracker`}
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
        <div className="mt-2.5 ml-2 sm:ml-[38px] pl-3.5 pr-3.5 py-2.5 border-l-2 border-cyan-400/75 bg-[#08080c] rounded-r-xl border-y border-r border-white/[0.05]">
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
