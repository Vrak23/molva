'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { Track } from '@/types';
import { X, Loader2, Sparkles, Lock, CheckCircle2, Disc, AlertCircle } from 'lucide-react';

export interface TuneTrackerDraftItem {
  cycleKey: string;
  playlistName: string;
  year: string;
  half: string;
  targetCount: number;
  updatedAt: string | null;
  isCycleClosed: boolean;
  linkedPlaylist: { id: string; title: string } | null;
  tracks: Track[];
}

interface TuneTrackerDraftModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectDraft: (draft: TuneTrackerDraftItem) => void;
}

export function TuneTrackerDraftModal({
  isOpen,
  onClose,
  onSelectDraft,
}: TuneTrackerDraftModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<TuneTrackerDraftItem[]>([]);
  const [totalInTuneTracker, setTotalInTuneTracker] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    async function fetchDrafts() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/tune-tracker/drafts', { cache: 'no-store' });
        const rawText = await res.text();
        let json: any = {};
        try {
          json = rawText ? JSON.parse(rawText) : {};
        } catch {
          throw new Error('Respuesta inesperada del servidor al consultar Tune Tracker.');
        }
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'No se pudieron cargar los borradores de Tune Tracker.');
        }
        if (!cancelled) {
          setDrafts(json.drafts || []);
          setTotalInTuneTracker(typeof json.totalInTuneTracker === 'number' ? json.totalInTuneTracker : (json.drafts || []).length);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err.message || 'Error consultando Tune Tracker.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchDrafts();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-fadeIn"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Importar borrador desde Tune Tracker"
    >
      <div
        className="w-full max-w-2xl bg-[#0e0e14] border border-white/[0.12] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-cyan-400/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 flex-shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Borradores en Tune Tracker
              </h3>
              <p className="text-[11px] font-mono text-[#8c8c96] truncate">
                Solo muestra borradores nuevos aún no importados en Molva
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.06]"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          {loading ? (
            <div className="py-12 text-center space-y-3">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400 mx-auto" />
              <p className="text-xs font-mono text-[#8c8c96]">Consultando spotitracker_profile...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-red-950/30 border border-red-900/50 text-xs font-mono text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          ) : drafts.length === 0 ? (
            <div className="py-12 text-center text-xs font-mono text-[#8c8c96] space-y-1.5">
              <p className="text-zinc-300">
                {totalInTuneTracker > 0
                  ? 'Todos los borradores de Tune Tracker ya están importados en Molva.'
                  : 'No se encontraron borradores guardados en Tune Tracker.'}
              </p>
              {totalInTuneTracker > 0 && (
                <p className="text-[11px] text-[#6e6e78]">
                  Los lanzamientos que siguen en borrador o anunciados se sincronizan automáticamente con Tune Tracker.
                </p>
              )}
            </div>
          ) : (
            drafts.map((draft) => {
              const thumbs = draft.tracks
                .map(t => t.cover_url)
                .filter((u): u is string => Boolean(u))
                .filter((u, idx, arr) => arr.indexOf(u) === idx)
                .slice(0, 4);

              const periodLabel = draft.half === '1'
                ? `1 Ene — 20 May ${draft.year}`
                : `1 Jun — 20 Nov ${draft.year}`;

              return (
                <div
                  key={draft.cycleKey}
                  className="p-4 rounded-xl bg-[#07070b] border border-white/[0.08] hover:border-cyan-400/35 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    {/* Mini collage 2x2 de vista previa */}
                    <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-[#121218] border border-white/[0.1] flex-shrink-0">
                      {thumbs.length >= 4 ? (
                        <div className="grid grid-cols-2 grid-rows-2 w-full h-full">
                          {thumbs.map((url, idx) => (
                            <div key={idx} className="relative w-full h-full">
                              <Image src={url} alt="" fill unoptimized className="object-cover" />
                            </div>
                          ))}
                        </div>
                      ) : thumbs.length >= 1 ? (
                        <Image src={thumbs[0]} alt="" fill unoptimized className="object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Disc className="w-6 h-6 text-[#40404c]" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono uppercase">
                        <span className="px-2 py-0.5 rounded-full bg-white/[0.08] text-white font-semibold">
                          {draft.cycleKey}
                        </span>
                        {draft.isCycleClosed ? (
                          <span className="px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 inline-flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            Ciclo cerrado (congelado)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-400/15 border border-cyan-400/30 text-cyan-300 font-semibold">
                            Ciclo activo
                          </span>
                        )}
                        {draft.linkedPlaylist && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            Vinculada
                          </span>
                        )}
                      </div>

                      <h4 className="text-sm font-bold text-white truncate">
                        {draft.playlistName}
                      </h4>

                      <p className="text-[11px] font-mono text-[#8c8c96] truncate">
                        {periodLabel} • {draft.tracks.length}/{draft.targetCount} canciones
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectDraft(draft)}
                    className={`h-9 px-4 rounded-full text-xs font-mono font-semibold transition-colors whitespace-nowrap flex-shrink-0 ${
                      draft.linkedPlaylist
                        ? 'bg-[#16161d] border border-white/[0.15] text-white hover:border-cyan-400/50'
                        : 'bg-white text-black hover:bg-zinc-200'
                    }`}
                  >
                    {draft.linkedPlaylist ? 'Abrir vinculada' : 'Importar borrador'}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
