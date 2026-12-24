'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Playlist, Track } from '@/types';
import { formatDurationMs, parseDurationToMs } from '@/lib/format-export';
import {
  Plus,
  Lock,
  GripVertical,
  ArrowUp,
  ArrowDown,
  Trash2,
  Star,
  SlidersHorizontal,
  Play,
  Disc3,
  Disc,
  Check,
  TrendingUp,
  History,
} from 'lucide-react';

interface AdminTrackEditorProps {
  playlistId: string;
  tracks: Track[];
  allPlaylists: Playlist[];
  onChange: (tracks: Track[]) => void;
}

function normalizeTrackKey(title?: string, artist?: string): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  return `${norm(title || '')}:::${norm(artist || '')}`;
}

function reindexTracks(list: Track[]): Track[] {
  return list.map((t, idx) => ({ ...t, position: idx + 1 }));
}

export function AdminTrackEditor({
  playlistId,
  tracks,
  allPlaylists,
  onChange,
}: AdminTrackEditorProps) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [durationDrafts, setDurationDrafts] = useState<Record<string, string>>({});

  // Mapa de duplicados en otras playlists
  const usedByKey = new Map<string, string>();
  const usedByUri = new Map<string, string>();
  allPlaylists.forEach(p => {
    if (p.id === playlistId) return;
    (p.tracks || []).forEach(pt => {
      if (pt.is_tba) return;
      const k = normalizeTrackKey(pt.title, pt.artist);
      if (k !== ':::' && !usedByKey.has(k)) usedByKey.set(k, p.title);
      const uri = pt.uri || (pt.spotify_track_id ? `spotify:track:${pt.spotify_track_id}` : '');
      if (uri && !usedByUri.has(uri)) usedByUri.set(uri, p.title);
    });
  });

  const updateTrack = (index: number, patch: Partial<Track>) => {
    const updated = [...tracks];
    updated[index] = { ...updated[index], ...patch };
    onChange(reindexTracks(updated));
  };

  const handleAddTrack = (isTba = false) => {
    const newTrack: Track = {
      id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      playlist_id: playlistId,
      position: tracks.length + 1,
      title: isTba ? 'Pista por anunciar' : '',
      artist: isTba ? 'TBA' : '',
      album: '',
      plays: 0,
      notes: '',
      is_tba: isTba,
      is_single: false,
      single_release_date: '',
      is_featured: false,
    };
    const next = reindexTracks([...tracks, newTrack]);
    onChange(next);
    if (!isTba) {
      setExpandedIndex(next.length - 1);
    }
  };

  const handleRemoveTrack = (index: number) => {
    const next = reindexTracks(tracks.filter((_, i) => i !== index));
    onChange(next);
    if (expandedIndex === index) setExpandedIndex(null);
    else if (expandedIndex !== null && expandedIndex > index) setExpandedIndex(expandedIndex - 1);
  };

  const handleMove = (from: number, to: number) => {
    if (to < 0 || to >= tracks.length || from === to) return;
    const next = [...tracks];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(reindexTracks(next));
    if (expandedIndex === from) setExpandedIndex(to);
  };

  const handleToggleFeatured = (index: number) => {
    const nextVal = !tracks[index].is_featured;
    const updated = tracks.map((t, i) => ({
      ...t,
      is_featured: i === index ? nextVal : t.is_featured,
    }));
    onChange(reindexTracks(updated));
  };

  const handleDrop = (targetIndex: number) => {
    if (dragIndex !== null && dragIndex !== targetIndex) {
      handleMove(dragIndex, targetIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const singlesCount = tracks.filter(t => t.is_single && !t.is_tba).length;
  const tbaCount = tracks.filter(t => t.is_tba).length;

  return (
    <div className="space-y-4">
      {/* Barra de acciones superiores del tracklist */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#9a9aa6]">
          <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] tabular-nums">
            {tracks.length} {tracks.length === 1 ? 'pista' : 'pistas'}
          </span>
          {singlesCount > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-cyan-400/10 border border-cyan-400/25 text-cyan-300 tabular-nums">
              {singlesCount} {singlesCount === 1 ? 'single' : 'singles'}
            </span>
          )}
          {tbaCount > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/[0.08] text-zinc-400 tabular-nums">
              {tbaCount} TBA
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleAddTrack(true)}
            className="h-9 px-3.5 rounded-full bg-[#16161d] border border-white/[0.1] hover:border-cyan-400/40 text-xs font-mono text-zinc-300 hover:text-cyan-300 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>+ Pista TBA</span>
          </button>
          <button
            type="button"
            onClick={() => handleAddTrack(false)}
            className="h-9 px-3.5 rounded-full bg-white text-black font-semibold text-xs font-mono hover:bg-zinc-200 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Añadir canción</span>
          </button>
        </div>
      </div>

      {/* Lista editable */}
      <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#060608] overflow-hidden">
        {tracks.length > 0 ? (
          tracks.map((track, idx) => {
            const trackUri = track.uri || (track.spotify_track_id ? `spotify:track:${track.spotify_track_id}` : '');
            const duplicateIn = !track.is_tba
              ? (usedByKey.get(normalizeTrackKey(track.title, track.artist)) || (trackUri ? usedByUri.get(trackUri) : undefined))
              : undefined;
            const isExpanded = expandedIndex === idx;
            const isDragOver = dragOverIndex === idx && dragIndex !== idx;
            const draftDuration = durationDrafts[track.id] ?? formatDurationMs(track.duration_ms);

            return (
              <div
                key={track.id || idx}
                draggable
                onDragStart={() => setDragIndex(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverIndex(idx);
                }}
                onDragLeave={() => setDragOverIndex(null)}
                onDrop={() => handleDrop(idx)}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={`p-3 sm:px-4 sm:py-3 space-y-2.5 transition-colors ${
                  isDragOver
                    ? 'bg-cyan-400/10 border-t-2 border-cyan-400'
                    : track.is_tba
                      ? 'bg-[#09090d]/85'
                      : 'hover:bg-white/[0.02]'
                }`}
              >
                {/* Fila principal compacta */}
                <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 lg:gap-3">
                  {/* Handle + # + mini-portada + info */}
                  <div className="flex items-center gap-2 min-w-0 lg:w-[42%]">
                    <span
                      className="text-[#4d4d58] hover:text-zinc-300 cursor-grab active:cursor-grabbing flex-shrink-0 hidden sm:inline-flex"
                      title="Arrastrar para reordenar"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>

                    <span className="font-mono text-xs text-[#6e6e78] w-5 text-right flex-shrink-0 tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    <div className="relative w-8 h-8 rounded bg-[#101016] border border-white/[0.08] flex-shrink-0 flex items-center justify-center overflow-hidden">
                      {track.cover_url ? (
                        <Image src={track.cover_url} alt="" fill unoptimized className="object-cover" />
                      ) : track.is_tba ? (
                        <Lock className="w-3.5 h-3.5 text-[#5c5c68]" />
                      ) : (
                        <Disc className="w-3.5 h-3.5 text-[#3e3e48]" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className={`text-xs font-semibold truncate pr-1 ${track.is_tba ? 'text-[#a0a0ac] italic' : 'text-white'}`}>
                          {track.title || (track.is_tba ? 'Pista por anunciar' : 'Sin título')}
                        </p>
                        {track.is_tba && (
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/[0.1] text-[9px] font-mono uppercase text-zinc-300">
                            TBA (Oculta)
                          </span>
                        )}
                        {track.is_single && !track.is_tba && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-400/15 border border-cyan-400/30 text-[9px] font-mono uppercase text-cyan-300">
                            Single
                          </span>
                        )}
                        {track.is_featured && !track.is_tba && (
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.08] border border-white/[0.14] text-[9px] font-mono uppercase text-zinc-200 inline-flex items-center gap-0.5">
                            <Star className="w-2.5 h-2.5 fill-cyan-400 text-cyan-400" />
                            Clave
                          </span>
                        )}
                        {track.is_surge_or_peak && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/12 border border-emerald-500/25 text-[9px] font-mono uppercase text-emerald-300 inline-flex items-center gap-0.5">
                            <TrendingUp className="w-2.5 h-2.5" />
                            Pico
                          </span>
                        )}
                        {track.is_past_stage && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-[9px] font-mono uppercase text-amber-300 inline-flex items-center gap-0.5">
                            <History className="w-2.5 h-2.5" />
                            Rescatada
                          </span>
                        )}
                        {duplicateIn && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[9px] font-mono text-amber-300">
                            Ya en &ldquo;{duplicateIn}&rdquo;
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[#8c8c96] truncate">
                        {track.artist || (track.is_tba ? 'TBA' : 'Artista sin definir')}
                        {track.album ? ` • ${track.album}` : ''}
                      </p>
                    </div>

                    {track.plays !== undefined && track.plays > 0 && (
                      <div className="flex-shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#121217] border border-white/[0.08] text-[10px] font-mono text-zinc-300 tabular-nums">
                        <Play className="w-2.5 h-2.5 text-cyan-400 fill-cyan-400" />
                        <span>{track.plays}</span>
                      </div>
                    )}
                  </div>

                  {/* Nota rápida */}
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      placeholder={track.is_tba ? 'Nota interna (visible al revelar)...' : 'Nota curatorial rápida...'}
                      value={track.notes || ''}
                      onChange={(e) => updateTrack(idx, { notes: e.target.value })}
                      className="w-full h-9 px-3 bg-[#0c0c10] border border-white/[0.08] rounded-lg text-xs text-zinc-200 placeholder-[#555560] focus:outline-none focus:border-cyan-400/80 font-sans italic"
                    />
                  </div>

                  {/* Acciones por pista */}
                  <div className="flex items-center justify-end gap-1 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => updateTrack(idx, {
                        is_tba: !track.is_tba,
                        ...(!track.is_tba ? { is_single: false, is_featured: false } : {}),
                      })}
                      title={track.is_tba ? 'Revelar al público (quitar TBA)' : 'Ocultar al público (marcar TBA)'}
                      className={`h-8 px-2 rounded-lg border text-[10px] font-mono uppercase transition-colors inline-flex items-center gap-1 ${
                        track.is_tba
                          ? 'bg-amber-400/15 border-amber-400/40 text-amber-300'
                          : 'bg-[#101016] border-white/[0.08] text-[#8c8c96] hover:text-white'
                      }`}
                    >
                      <Lock className="w-3 h-3" />
                      <span className="hidden xl:inline">TBA</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateTrack(idx, { is_single: !track.is_single, is_tba: false })}
                      title="Marcar/desmarcar como Single"
                      className={`h-8 px-2 rounded-lg border text-[10px] font-mono uppercase transition-colors inline-flex items-center gap-1 ${
                        track.is_single && !track.is_tba
                          ? 'bg-cyan-400/15 border-cyan-400/40 text-cyan-300'
                          : 'bg-[#101016] border-white/[0.08] text-[#8c8c96] hover:text-white'
                      }`}
                    >
                      <Disc3 className="w-3 h-3" />
                      <span className="hidden xl:inline">Single</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleFeatured(idx)}
                      title="Marcar/desmarcar como pista clave"
                      className={`h-8 w-8 rounded-lg border inline-flex items-center justify-center transition-colors ${
                        track.is_featured && !track.is_tba
                          ? 'bg-cyan-400/15 border-cyan-400/40 text-cyan-300'
                          : 'bg-[#101016] border-white/[0.08] text-[#8c8c96] hover:text-white'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${track.is_featured && !track.is_tba ? 'fill-cyan-400 text-cyan-400' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                      title="Editar detalles de la canción"
                      className={`h-8 px-2 rounded-lg border text-[10px] font-mono uppercase inline-flex items-center gap-1 transition-colors ${
                        isExpanded
                          ? 'bg-white text-black border-white font-semibold'
                          : 'bg-[#101016] border-white/[0.08] text-[#9a9aa6] hover:text-white'
                      }`}
                    >
                      {isExpanded ? <Check className="w-3 h-3" /> : <SlidersHorizontal className="w-3 h-3" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleMove(idx, idx - 1)}
                      disabled={idx === 0}
                      title="Subir"
                      aria-label="Subir pista"
                      className="h-8 w-7 rounded-lg bg-[#101016] border border-white/[0.08] text-[#8c8c96] hover:text-white disabled:opacity-30 inline-flex items-center justify-center transition-colors"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleMove(idx, idx + 1)}
                      disabled={idx === tracks.length - 1}
                      title="Bajar"
                      aria-label="Bajar pista"
                      className="h-8 w-7 rounded-lg bg-[#101016] border border-white/[0.08] text-[#8c8c96] hover:text-white disabled:opacity-30 inline-flex items-center justify-center transition-colors"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveTrack(idx)}
                      title="Eliminar pista"
                      aria-label="Eliminar pista"
                      className="h-8 w-8 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 inline-flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Panel expandido de edición completa */}
                {isExpanded && (
                  <div className="p-3.5 rounded-xl bg-[#0d0d13] border border-white/[0.08] space-y-3 animate-fadeIn">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#8c8c96] mb-1">
                          Título
                        </label>
                        <input
                          type="text"
                          value={track.title}
                          onChange={(e) => updateTrack(idx, { title: e.target.value })}
                          placeholder="Nombre de la canción"
                          className="w-full h-9 px-3 bg-[#060608] border border-white/[0.1] rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#8c8c96] mb-1">
                          Artista
                        </label>
                        <input
                          type="text"
                          value={track.artist}
                          onChange={(e) => updateTrack(idx, { artist: e.target.value })}
                          placeholder="Artista o banda"
                          className="w-full h-9 px-3 bg-[#060608] border border-white/[0.1] rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#8c8c96] mb-1">
                          Álbum
                        </label>
                        <input
                          type="text"
                          value={track.album || ''}
                          onChange={(e) => updateTrack(idx, { album: e.target.value })}
                          placeholder="Opcional"
                          className="w-full h-9 px-3 bg-[#060608] border border-white/[0.1] rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#8c8c96] mb-1">
                          Duración (m:ss)
                        </label>
                        <input
                          type="text"
                          value={draftDuration}
                          placeholder="ej. 3:45"
                          onChange={(e) => {
                            const val = e.target.value;
                            setDurationDrafts(prev => ({ ...prev, [track.id]: val }));
                            const ms = parseDurationToMs(val);
                            if (val.trim() === '') updateTrack(idx, { duration_ms: undefined });
                            else if (ms !== undefined) updateTrack(idx, { duration_ms: ms });
                          }}
                          className="w-full h-9 px-3 bg-[#060608] border border-white/[0.1] rounded-lg text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#8c8c96] mb-1">
                          Streams
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={track.plays ?? 0}
                          onChange={(e) => updateTrack(idx, { plays: Math.max(0, parseInt(e.target.value || '0', 10) || 0) })}
                          className="w-full h-9 px-3 bg-[#060608] border border-white/[0.1] rounded-lg text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-mono uppercase text-[#8c8c96] mb-1">
                          Fecha de Single (opcional)
                        </label>
                        <input
                          type="date"
                          value={track.single_release_date || ''}
                          onChange={(e) => updateTrack(idx, {
                            single_release_date: e.target.value,
                            ...(e.target.value ? { is_single: true, is_tba: false } : {}),
                          })}
                          className="w-full h-9 px-3 bg-[#060608] border border-white/[0.1] rounded-lg text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-mono text-zinc-300">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(track.is_single)}
                          onChange={(e) => updateTrack(idx, { is_single: e.target.checked, ...(e.target.checked ? { is_tba: false } : {}) })}
                          className="accent-cyan-400"
                        />
                        <span>Marcar como Single</span>
                      </label>

                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(track.is_featured)}
                          onChange={() => handleToggleFeatured(idx)}
                          className="accent-cyan-400"
                        />
                        <span>Pista clave / destacada</span>
                      </label>

                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(track.is_tba)}
                          onChange={(e) => updateTrack(idx, {
                            is_tba: e.target.checked,
                            ...(e.target.checked ? { is_single: false, is_featured: false } : {}),
                          })}
                          className="accent-cyan-400"
                        />
                        <span>Oculta / Por anunciar (TBA)</span>
                      </label>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        ) : (
          <div className="p-8 text-center text-xs font-mono text-[#6e6e78] space-y-2">
            <p>No hay pistas cargadas en este lanzamiento.</p>
            <p className="text-[11px] text-[#555562]">
              Importa desde Spotify, añade canciones manualmente o agrega espacios TBA.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
