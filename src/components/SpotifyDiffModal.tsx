'use client';

import React from 'react';
import { Track } from '@/types';
import { X, Plus, Minus, Check, GitCompare } from 'lucide-react';

export interface SpotifyDiffPreview {
  added: Track[];
  removed: Track[];
  keptCount: number;
  incomingTitle: string;
  incomingCover?: string;
  incomingDescription?: string;
  incomingColor?: string;
  mergedTracks: Track[];
}

interface SpotifyDiffModalProps {
  diff: SpotifyDiffPreview | null;
  onCancel: () => void;
  onConfirm: (keepManualExtras: boolean) => void;
}

export function SpotifyDiffModal({ diff, onCancel, onConfirm }: SpotifyDiffModalProps) {
  if (!diff) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-fadeIn"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-label="Comparación de sincronización con Spotify"
    >
      <div
        className="w-full max-w-2xl bg-[#0e0e14] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <GitCompare className="w-4 h-4 text-[#1db954] flex-shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Comparar cambios de Spotify
              </h3>
              <p className="text-[11px] font-mono text-[#8c8c96] truncate">
                {diff.incomingTitle} • Se conservarán tus notas, singles y pistas destacadas
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06]"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Resumen numérico */}
          <div className="grid grid-cols-3 gap-2.5 text-center font-mono">
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <span className="block text-lg font-bold text-emerald-300 tabular-nums">+{diff.added.length}</span>
              <span className="text-[10px] uppercase tracking-wider text-emerald-200/80">Nuevas</span>
            </div>
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20">
              <span className="block text-lg font-bold text-red-300 tabular-nums">−{diff.removed.length}</span>
              <span className="text-[10px] uppercase tracking-wider text-red-200/80">Quitadas</span>
            </div>
            <div className="p-3 rounded-xl bg-white/[0.04] border border-white/[0.08]">
              <span className="block text-lg font-bold text-white tabular-nums">{diff.keptCount}</span>
              <span className="text-[10px] uppercase tracking-wider text-zinc-400">Conservadas</span>
            </div>
          </div>

          {diff.added.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[11px] font-mono uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" />
                Canciones nuevas en Spotify ({diff.added.length})
              </h4>
              <ul className="divide-y divide-white/[0.05] rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] max-h-40 overflow-y-auto">
                {diff.added.map((t, i) => (
                  <li key={t.id || i} className="px-3 py-2 text-xs">
                    <span className="text-white font-medium">{t.title}</span>
                    <span className="text-[#8c8c96]"> — {t.artist}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {diff.removed.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[11px] font-mono uppercase tracking-wider text-red-300 flex items-center gap-1.5">
                <Minus className="w-3.5 h-3.5" />
                Ya no están en Spotify ({diff.removed.length})
              </h4>
              <ul className="divide-y divide-white/[0.05] rounded-xl border border-red-500/20 bg-red-500/[0.04] max-h-40 overflow-y-auto">
                {diff.removed.map((t, i) => (
                  <li key={t.id || i} className="px-3 py-2 text-xs">
                    <span className="text-zinc-200 font-medium">{t.title}</span>
                    <span className="text-[#8c8c96]"> — {t.artist}</span>
                    {t.is_tba && (
                      <span className="ml-2 text-[10px] font-mono text-zinc-400">(TBA)</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {diff.added.length === 0 && diff.removed.length === 0 && (
            <p className="text-xs font-mono text-zinc-300 text-center py-3">
              El tracklist coincide exactamente con Spotify. Puedes actualizar portada y metadatos igualmente.
            </p>
          )}
        </div>

        <div className="px-5 py-4 border-t border-white/[0.08] flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 rounded-full bg-[#16161d] border border-white/[0.08] text-xs font-mono text-[#a0a0aa] hover:text-white transition-colors"
          >
            Cancelar
          </button>
          {diff.removed.length > 0 && (
            <button
              type="button"
              onClick={() => onConfirm(true)}
              className="h-9 px-4 rounded-full bg-white/[0.08] border border-white/[0.15] text-xs font-mono text-white hover:bg-white/[0.14] transition-colors"
            >
              Añadir nuevas y mantener actuales
            </button>
          )}
          <button
            type="button"
            onClick={() => onConfirm(false)}
            className="h-9 px-4 rounded-full bg-[#1db954] text-black font-bold text-xs font-mono hover:bg-[#1ed760] transition-colors inline-flex items-center justify-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Reemplazar con Spotify</span>
          </button>
        </div>
      </div>
    </div>
  );
}
