'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Mic2, Play, Search, X } from 'lucide-react';
import { Playlist } from '@/types';
import { getPlaylists } from '@/lib/supabase';
import { buildArtistSummaries } from '@/lib/artists';

type ArtistSort = 'tracks' | 'plays' | 'alpha';

export default function ArtistasPage() {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ArtistSort>('tracks');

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

  const allArtists = useMemo(() => buildArtistSummaries(playlists), [playlists]);

  const filteredArtists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = q
      ? allArtists.filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            a.entries.some((e) => e.track.title.toLowerCase().includes(q))
        )
      : [...allArtists];

    list.sort((a, b) => {
      if (sortBy === 'plays') {
        if (b.totalPlays !== a.totalPlays) return b.totalPlays - a.totalPlays;
        return b.trackCount - a.trackCount;
      }
      if (sortBy === 'alpha') {
        return a.name.localeCompare(b.name, 'es');
      }
      if (b.trackCount !== a.trackCount) return b.trackCount - a.trackCount;
      if (b.totalPlays !== a.totalPlays) return b.totalPlays - a.totalPlays;
      return a.name.localeCompare(b.name, 'es');
    });

    return list;
  }, [allArtists, searchQuery, sortBy]);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Encabezado Editorial */}
      <section className="space-y-5 pt-1 pb-5 border-b border-cyan-400/20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#8c8c96]">
              <span className="w-1.5 h-1.5 bg-cyan-400 rotate-45 shadow-[0_0_6px_rgba(0,240,255,0.7)]" />
              <span>Archivo Discográfico</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white font-sans leading-none">
              Artistas
            </h1>

            <p className="text-xs sm:text-sm text-[#8c8c96] font-sans">
              Ranking de recurrencia e índice completo de artistas en Molva
              {!loading && allArtists.length > 0 && (
                <span className="block sm:inline text-[#6e6e7a] font-mono text-[11px] mt-0.5 sm:mt-0 sm:ml-2 tabular-nums">
                  {allArtists.length} {allArtists.length === 1 ? 'artista' : 'artistas'}
                </span>
              )}
            </p>
          </div>

          {allArtists.length > 0 && (
            <div className="relative w-full sm:w-64 lg:w-72 flex-shrink-0">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6e6e78] pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar artista o canción..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Buscar artista"
                className="w-full h-10 pl-9 pr-8 bg-[#0e0e13] border border-white/[0.08] rounded-lg text-xs text-zinc-100 placeholder-[#6e6e78] focus:outline-none focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/20 transition-colors font-sans"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6e6e78] hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Ordenamiento */}
        {allArtists.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'tracks', label: 'Más canciones' },
                { key: 'plays', label: 'Más plays' },
                { key: 'alpha', label: 'A–Z' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSortBy(opt.key)}
                className={`h-8 px-3.5 rounded-full text-[11px] font-mono uppercase tracking-wider border transition-colors whitespace-nowrap ${
                  sortBy === opt.key
                    ? 'bg-white text-black border-white font-semibold'
                    : 'bg-[#0e0e13] border-white/[0.08] text-[#9a9aa6] hover:text-white hover:border-white/20'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Lista / Ranking */}
      <section>
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="h-20 rounded-xl bg-[#0e0e13] border border-white/[0.06] animate-pulse"
              />
            ))}
          </div>
        ) : filteredArtists.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredArtists.map((artist, idx) => (
              <Link
                key={artist.slug}
                href={`/artistas/${artist.slug}`}
                className="group flex items-center gap-3.5 p-3.5 rounded-xl bg-[#0d0d12] border border-white/[0.08] hover:border-cyan-400/40 transition-colors min-w-0"
              >
                <span className="w-6 text-right font-mono text-xs text-[#6e6e7a] tabular-nums flex-shrink-0">
                  {String(idx + 1).padStart(2, '0')}
                </span>

                <div className="relative w-12 h-12 rounded-full overflow-hidden bg-[#14141a] border border-white/[0.1] flex-shrink-0 flex items-center justify-center">
                  {artist.coverUrl ? (
                    <Image
                      src={artist.coverUrl}
                      alt=""
                      fill
                      unoptimized
                      sizes="48px"
                      className="object-cover"
                    />
                  ) : (
                    <Mic2 className="w-5 h-5 text-[#585866]" aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-0.5">
                  <h2 className="text-sm font-bold text-white truncate group-hover:text-cyan-300 transition-colors font-sans">
                    {artist.name}
                  </h2>
                  <p className="text-[11px] font-mono text-[#8c8c96] tabular-nums truncate">
                    {artist.trackCount} {artist.trackCount === 1 ? 'pista' : 'pistas'}
                    <span className="text-zinc-700 mx-1.5">•</span>
                    {artist.releaseCount} {artist.releaseCount === 1 ? 'lanzamiento' : 'lanzamientos'}
                  </p>
                  {artist.totalPlays > 0 && (
                    <p className="inline-flex items-center gap-1 text-[10px] font-mono text-cyan-400 tabular-nums">
                      <Play className="w-2.5 h-2.5 fill-cyan-400" aria-hidden="true" />
                      {artist.totalPlays.toLocaleString('es-ES')} streams
                    </p>
                  )}
                </div>

                <ArrowRight
                  className="w-4 h-4 text-[#5a5a66] group-hover:text-cyan-300 transition-colors flex-shrink-0"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        ) : (
          <div className="py-16 px-6 text-center border border-dashed border-white/[0.08] rounded-2xl bg-[#0a0a0e]">
            <p className="font-mono text-xs text-[#8c8c96]">
              {searchQuery
                ? 'No se encontraron artistas con esa búsqueda.'
                : 'Aún no hay artistas registrados en los lanzamientos públicos.'}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
