'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Play } from 'lucide-react';
import { Playlist } from '@/types';
import { getPlaylists } from '@/lib/supabase';
import { AmbientGlow } from '@/components/AmbientGlow';
import { PlaylistArtwork } from '@/components/PlaylistArtwork';
import { formatLocalDateEs, getDisplayTitle } from '@/lib/format-export';

export default function ErasPage() {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeEraId, setActiveEraId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const data = await getPlaylists();
        setPlaylists(data.filter((p) => p.status !== 'draft'));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Solo Semestrales en orden cronológico (más antiguo -> más actual)
  const eras = useMemo(() => {
    return playlists
      .filter((p) => (p.release_type || 'Semestral') === 'Semestral')
      .sort((a, b) => {
        const dA = new Date(a.release_date || a.created_at).getTime();
        const dB = new Date(b.release_date || b.created_at).getTime();
        return dA - dB;
      });
  }, [playlists]);

  const activeEra = useMemo(() => {
    if (!eras.length) return null;
    return eras.find((e) => e.id === activeEraId) || eras[eras.length - 1];
  }, [eras, activeEraId]);

  return (
    <div className="relative space-y-8 sm:space-y-10">
      {activeEra && (
        <AmbientGlow
          color={activeEra.status === 'announced' ? '#00f0ff' : activeEra.dominant_color}
          imageUrl={activeEra.cover_url}
          opacity={activeEra.status === 'announced' ? 0.16 : 0.24}
        />
      )}

      {/* Encabezado */}
      <section className="space-y-1.5 pt-1 pb-5 border-b border-cyan-400/20">
        <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#8c8c96]">
          <span className="w-1.5 h-1.5 bg-cyan-400 rotate-45 shadow-[0_0_6px_rgba(0,240,255,0.7)]" />
          <span>Línea de Tiempo Curatorial</span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white font-sans leading-none">
          Eras
        </h1>

        <p className="text-xs sm:text-sm text-[#8c8c96] font-sans">
          Recorrido cronológico por cada lanzamiento semestral de Molva
          {!loading && eras.length > 0 && (
            <span className="block sm:inline text-[#6e6e7a] font-mono text-[11px] mt-0.5 sm:mt-0 sm:ml-2 tabular-nums">
              {eras.length} {eras.length === 1 ? 'era' : 'eras'}
            </span>
          )}
        </p>
      </section>

      {loading ? (
        <div className="space-y-6">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 rounded-2xl bg-[#0e0e13] border border-white/[0.06] animate-pulse"
            />
          ))}
        </div>
      ) : eras.length > 0 ? (
        <ol className="relative space-y-6 sm:space-y-8 border-l border-white/[0.1] ml-2.5 sm:ml-4 pl-6 sm:pl-9">
          {eras.map((era, idx) => {
            const isAnnounced = era.status === 'announced';
            const displayTitle = getDisplayTitle(era);
            const dateLabel =
              isAnnounced && era.expected_release_label
                ? era.expected_release_label
                : formatLocalDateEs(era.release_date, era.created_at, 'long');
            const revealedTracks = (era.tracks || []).filter((t) => !t.is_tba);
            const totalPlays = revealedTracks.reduce((acc, t) => acc + (t.plays || 0), 0);
            const excerpt = (era.story || era.description || '').trim();

            return (
              <li
                key={era.id}
                onMouseEnter={() => setActiveEraId(era.id)}
                onFocus={() => setActiveEraId(era.id)}
                className="relative"
              >
                {/* Nodo en la línea de tiempo */}
                <span
                  aria-hidden="true"
                  className={`absolute -left-[31px] sm:-left-[43px] top-6 w-3 h-3 rounded-full border-2 ${
                    isAnnounced
                      ? 'bg-cyan-400 border-[#060608] shadow-[0_0_12px_rgba(0,240,255,0.8)]'
                      : activeEra?.id === era.id
                      ? 'bg-white border-[#060608]'
                      : 'bg-[#1f1f29] border-white/25'
                  }`}
                />

                <article
                  className={`rounded-2xl overflow-hidden bg-[#0c0c11]/90 border transition-colors ${
                    isAnnounced
                      ? 'border-cyan-400/30 hover:border-cyan-400/55'
                      : 'border-white/[0.08] hover:border-white/[0.2]'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 p-4 sm:p-6">
                    <Link
                      href={`/playlist/${era.slug}`}
                      className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-xl overflow-hidden bg-[#121218] border border-white/[0.12] flex-shrink-0 block group"
                    >
                      <PlaylistArtwork
                        playlist={era}
                        sizes="(max-width: 640px) 128px, 144px"
                      />
                    </Link>

                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-[0.16em] text-[#8c8c96]">
                        <span className="text-cyan-400 font-semibold tabular-nums">
                          Era {String(idx + 1).padStart(2, '0')}
                        </span>
                        {era.catalog_number && (
                          <>
                            <span className="text-zinc-700">•</span>
                            <span className="text-zinc-300">{era.catalog_number}</span>
                          </>
                        )}
                        {dateLabel && (
                          <>
                            <span className="text-zinc-700">•</span>
                            <span className={isAnnounced ? 'text-cyan-300' : ''}>{dateLabel}</span>
                          </>
                        )}
                      </div>

                      <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white font-sans leading-tight">
                        <Link
                          href={`/playlist/${era.slug}`}
                          className="hover:text-cyan-300 transition-colors"
                        >
                          {displayTitle}
                        </Link>
                      </h2>

                      {excerpt && (
                        <p className="text-xs sm:text-sm text-[#9c9ca8] font-sans leading-relaxed line-clamp-3">
                          {excerpt}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div className="flex items-center gap-3 text-[11px] font-mono text-[#7c7c88] tabular-nums">
                          <span>
                            {revealedTracks.length}{' '}
                            {revealedTracks.length === 1 ? 'pista' : 'pistas'}
                          </span>
                          {totalPlays > 0 && (
                            <span className="inline-flex items-center gap-1 text-cyan-400">
                              <Play className="w-2.5 h-2.5 fill-cyan-400" aria-hidden="true" />
                              {totalPlays.toLocaleString('es-ES')}
                            </span>
                          )}
                        </div>

                        <Link
                          href={`/playlist/${era.slug}`}
                          className="inline-flex items-center gap-1 text-xs font-mono uppercase tracking-wider text-zinc-200 hover:text-cyan-300 transition-colors"
                        >
                          <span>Explorar era</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="py-20 px-6 text-center border border-dashed border-white/[0.08] rounded-2xl bg-[#0a0a0e]">
          <p className="font-mono text-xs text-[#8c8c96]">
            Aún no hay lanzamientos semestrales para mostrar en la línea de tiempo.
          </p>
        </div>
      )}
    </div>
  );
}
