'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Disc3, Play } from 'lucide-react';
import { Playlist, Track } from '@/types';
import { getPlaylists } from '@/lib/supabase';
import { artistSlug, isTrackPlayable, splitArtists } from '@/lib/artists';
import { formatDurationMs, formatLocalDateEs, getDisplayTitle } from '@/lib/format-export';
import { usePlayer } from '@/components/PlayerContext';

interface SingleEntry {
  track: Track;
  playlist: Playlist;
  dateStr: string;
  year: string;
  position: number;
}

export default function SinglesPage() {
  const { activeTrack, playTrack } = usePlayer();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);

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

  const groupedByYear = useMemo(() => {
    const entries: SingleEntry[] = [];
    for (const playlist of playlists) {
      (playlist.tracks || []).forEach((track, idx) => {
        if (track.is_tba || !track.is_single) return;
        const dateStr = track.single_release_date || playlist.release_date || playlist.created_at;
        const match = /^(\d{4})/.exec(dateStr || '');
        const year = match ? match[1] : playlist.cycle_year || 'Otros';
        entries.push({ track, playlist, dateStr, year, position: idx + 1 });
      });
    }

    entries.sort((a, b) => new Date(b.dateStr).getTime() - new Date(a.dateStr).getTime());

    const map = new Map<string, SingleEntry[]>();
    for (const e of entries) {
      const list = map.get(e.year) || [];
      list.push(e);
      map.set(e.year, list);
    }

    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [playlists]);

  const totalSingles = useMemo(
    () => groupedByYear.reduce((acc, [, list]) => acc + list.length, 0),
    [groupedByYear]
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Encabezado */}
      <section className="space-y-1.5 pt-1 pb-5 border-b border-cyan-400/20">
        <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#8c8c96]">
          <span className="w-1.5 h-1.5 bg-cyan-400 rotate-45 shadow-[0_0_6px_rgba(0,240,255,0.7)]" />
          <span>Discografía de Adelantos</span>
        </div>

        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white font-sans leading-none">
          Singles
        </h1>

        <p className="text-xs sm:text-sm text-[#8c8c96] font-sans">
          Todos los sencillos publicados dentro de los lanzamientos de Molva
          {!loading && totalSingles > 0 && (
            <span className="block sm:inline text-[#6e6e7a] font-mono text-[11px] mt-0.5 sm:mt-0 sm:ml-2 tabular-nums">
              {totalSingles} {totalSingles === 1 ? 'single' : 'singles'}
            </span>
          )}
        </p>
      </section>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="h-14 rounded-xl bg-[#0e0e13] border border-white/[0.06] animate-pulse"
            />
          ))}
        </div>
      ) : groupedByYear.length > 0 ? (
        <div className="space-y-9">
          {groupedByYear.map(([year, items]) => (
            <section key={year} className="space-y-3">
              <div className="flex items-center gap-3 pb-2 border-b border-white/[0.08]">
                <h2 className="text-lg font-black tracking-tight text-white font-sans">
                  {year}
                </h2>
                <span className="text-[11px] font-mono text-[#7c7c88] tabular-nums">
                  {items.length} {items.length === 1 ? 'single' : 'singles'}
                </span>
              </div>

              <div className="divide-y divide-white/[0.06] border-b border-white/[0.06]">
                {items.map(({ track, playlist, dateStr, position }, idx) => {
                  const playable = isTrackPlayable(track);
                  const isPlaying = activeTrack?.id === track.id;
                  const artists = splitArtists(track.artist);
                  const dateLabel = formatLocalDateEs(dateStr, undefined, 'short');

                  return (
                    <div
                      key={`${playlist.id}-${track.id}-${idx}`}
                      className="tidal-track-row group flex items-center gap-3 px-2 sm:px-3 py-2.5 rounded-lg"
                    >
                      {playable ? (
                        <button
                          type="button"
                          onClick={() =>
                            playTrack(track, {
                              playlistSlug: playlist.slug,
                              playlistTitle: getDisplayTitle(playlist),
                            })
                          }
                          aria-label={`Reproducir ${track.title}`}
                          className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 transition-colors ${
                            isPlaying
                              ? 'bg-cyan-400 text-black'
                              : 'bg-white/[0.06] text-zinc-200 hover:bg-cyan-400 hover:text-black'
                          }`}
                        >
                          <Play className="w-3 h-3 fill-current ml-0.5" aria-hidden="true" />
                        </button>
                      ) : (
                        <span className="w-7 text-right font-mono text-xs text-[#6e6e7a] tabular-nums flex-shrink-0">
                          {String(position).padStart(2, '0')}
                        </span>
                      )}

                      <div className="relative w-10 h-10 rounded-md overflow-hidden bg-[#14141a] border border-white/[0.08] flex-shrink-0 flex items-center justify-center">
                        {track.cover_url ? (
                          <Image
                            src={track.cover_url}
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
                        <p
                          className={`text-sm font-semibold truncate ${
                            isPlaying ? 'text-cyan-300' : 'text-white'
                          }`}
                        >
                          {track.title}
                        </p>
                        <p className="text-xs text-[#8c8c96] truncate">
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
                          <span className="text-zinc-700 mx-1.5">•</span>
                          <Link
                            href={`/playlist/${playlist.slug}`}
                            className="text-zinc-400 hover:text-cyan-300 transition-colors"
                          >
                            {getDisplayTitle(playlist)}
                          </Link>
                        </p>
                      </div>

                      <div className="flex items-center gap-3 flex-shrink-0">
                        {dateLabel && (
                          <span className="hidden md:inline text-[11px] font-mono text-[#7c7c88] tabular-nums">
                            {dateLabel}
                          </span>
                        )}
                        {track.duration_ms ? (
                          <span className="hidden sm:inline text-xs font-mono text-[#7c7c88] tabular-nums">
                            {formatDurationMs(track.duration_ms)}
                          </span>
                        ) : null}
                        <Link
                          href={`/playlist/${playlist.slug}`}
                          aria-label={`Ver ${getDisplayTitle(playlist)}`}
                          className="text-[#5a5a66] hover:text-cyan-300 transition-colors"
                        >
                          <ArrowRight className="w-4 h-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="py-20 px-6 text-center border border-dashed border-white/[0.08] rounded-2xl bg-[#0a0a0e]">
          <p className="font-mono text-xs text-[#8c8c96]">
            Aún no hay singles marcados en los lanzamientos públicos.
          </p>
        </div>
      )}
    </div>
  );
}
