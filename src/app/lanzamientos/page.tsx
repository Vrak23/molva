'use client';

import React, { Suspense, useEffect, useState, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Playlist, Track } from '@/types';
import { getPlaylists } from '@/lib/supabase';
import { PlaylistCard } from '@/components/PlaylistCard';
import { getDisplayTitle } from '@/lib/format-export';
import {
  Search,
  ArrowUpDown,
  Calendar,
  LayoutGrid,
  CalendarRange,
  Play,
  ArrowUpRight,
  X,
} from 'lucide-react';

interface MatchedTrack {
  track: Track;
  playlist: Playlist;
  position: number;
}

function LanzamientosContent() {
  const searchParams = useSearchParams();
  const estadoParam = searchParams.get('estado');

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<string>(
    estadoParam === 'announced' ? 'ANNOUNCED' : 'ALL'
  );
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [viewMode, setViewMode] = useState<'grid' | 'timeline'>('grid');
  const [showAllMatches, setShowAllMatches] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sincroniza el filtro inicial si se navega desde el menú lateral ("Próximamente" vs "Lanzamientos")
  useEffect(() => {
    if (estadoParam === 'announced') {
      setSelectedFormat('ANNOUNCED');
    } else if (!estadoParam) {
      setSelectedFormat('ALL');
    }
  }, [estadoParam]);

  useEffect(() => {
    async function load() {
      try {
        const data = await getPlaylists();
        // El catálogo público solo muestra publicadas y anunciadas
        setPlaylists(data.filter(p => p.status !== 'draft'));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Atajos de teclado: "/" enfoca buscador, "Esc" limpia búsqueda
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && document.activeElement === searchInputRef.current) {
        setSearchQuery('');
        searchInputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const getPlaylistYear = (p: Playlist): string => {
    if (p.cycle_year && /^\d{4}$/.test(p.cycle_year)) return p.cycle_year;
    const match = /^(\d{4})/.exec(p.release_date || p.created_at || '');
    return match ? match[1] : 'Otros';
  };

  // Opciones dinámicas de formato y año basadas en el catálogo real
  const availableFormats = useMemo(() => {
    const set = new Set<string>();
    playlists.forEach(p => set.add(p.release_type || 'Semestral'));
    return Array.from(set);
  }, [playlists]);

  const hasAnnounced = useMemo(
    () => playlists.some(p => p.status === 'announced'),
    [playlists]
  );

  const availableYears = useMemo(() => {
    const set = new Set<string>();
    playlists.forEach(p => set.add(getPlaylistYear(p)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [playlists]);

  // Filtrado y ordenamiento
  const processedPlaylists = useMemo(() => {
    let result = [...playlists];

    if (selectedFormat === 'ANNOUNCED') {
      result = result.filter(p => p.status === 'announced');
    } else if (selectedFormat !== 'ALL') {
      result = result.filter(p => (p.release_type || 'Semestral') === selectedFormat);
    }

    if (selectedYear !== 'ALL') {
      result = result.filter(p => getPlaylistYear(p) === selectedYear);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(playlist => {
        const displayTitle = getDisplayTitle(playlist).toLowerCase();
        return (
          displayTitle.includes(q) ||
          playlist.creator_username.toLowerCase().includes(q) ||
          (playlist.period_str && playlist.period_str.toLowerCase().includes(q)) ||
          (playlist.cycle_year && playlist.cycle_year.toLowerCase().includes(q)) ||
          (playlist.catalog_number && playlist.catalog_number.toLowerCase().includes(q)) ||
          (playlist.description && playlist.description.toLowerCase().includes(q)) ||
          (playlist.tags && playlist.tags.some(t => t.toLowerCase().includes(q))) ||
          (playlist.tracks && playlist.tracks.some(t =>
            !t.is_tba && (
              t.title.toLowerCase().includes(q) ||
              t.artist.toLowerCase().includes(q) ||
              (t.album && t.album.toLowerCase().includes(q))
            )
          ))
        );
      });
    }

    result.sort((a, b) => {
      // Lanzamientos anunciados arriba cuando ordenamos por más recientes
      if (sortOrder === 'desc') {
        const annA = a.status === 'announced' ? 1 : 0;
        const annB = b.status === 'announced' ? 1 : 0;
        if (annA !== annB) return annB - annA;
      }
      const dateA = new Date(a.release_date || a.created_at).getTime();
      const dateB = new Date(b.release_date || b.created_at).getTime();
      return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    });

    return result;
  }, [playlists, selectedFormat, selectedYear, searchQuery, sortOrder]);

  // Agrupación para vista línea de tiempo
  const groupedByYear = useMemo(() => {
    const map = new Map<string, Playlist[]>();
    processedPlaylists.forEach(p => {
      const year = p.status === 'announced' ? 'Próximamente' : getPlaylistYear(p);
      const list = map.get(year) || [];
      list.push(p);
      map.set(year, list);
    });
    const entries = Array.from(map.entries());
    entries.sort((a, b) => {
      if (a[0] === 'Próximamente') return sortOrder === 'desc' ? -1 : 1;
      if (b[0] === 'Próximamente') return sortOrder === 'desc' ? 1 : -1;
      return sortOrder === 'desc' ? b[0].localeCompare(a[0]) : a[0].localeCompare(b[0]);
    });
    return entries;
  }, [processedPlaylists, sortOrder]);

  // Búsqueda global de pistas dentro de todas las playlists
  const matchedTracks = useMemo<MatchedTrack[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: MatchedTrack[] = [];
    playlists.forEach(playlist => {
      (playlist.tracks || []).forEach((track, idx) => {
        if (track.is_tba) return;
        const matches =
          track.title.toLowerCase().includes(q) ||
          track.artist.toLowerCase().includes(q) ||
          (track.album && track.album.toLowerCase().includes(q));
        if (matches) {
          results.push({ track, playlist, position: idx + 1 });
        }
      });
    });
    return results.sort((a, b) => (b.track.plays || 0) - (a.track.plays || 0));
  }, [playlists, searchQuery]);

  const totalTracks = useMemo(
    () => playlists.reduce((acc, p) => acc + (p.tracks?.filter(t => !t.is_tba).length || 0), 0),
    [playlists]
  );

  const hasActiveFilters = selectedFormat !== 'ALL' || selectedYear !== 'ALL' || Boolean(searchQuery.trim());
  const visibleMatches = showAllMatches ? matchedTracks : matchedTracks.slice(0, 6);

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Encabezado Editorial */}
      <section className="space-y-5 pt-1 pb-5 border-b border-cyan-400/20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#8c8c96]">
              <span className="w-1.5 h-1.5 bg-cyan-400 rotate-45 shadow-[0_0_6px_rgba(0,240,255,0.7)]" />
              <span>Tune Tracker Collection</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white font-sans leading-none">
              Lanzamientos
            </h1>

            <p className="text-xs sm:text-sm text-[#8c8c96] font-sans">
              Archivo sonoro y curaduría discográfica personal
              {playlists.length > 0 && (
                <span className="block sm:inline text-[#6e6e7a] font-mono text-[11px] mt-0.5 sm:mt-0 sm:ml-2 tabular-nums">
                  {playlists.length} {playlists.length === 1 ? 'lanzamiento' : 'lanzamientos'} • {totalTracks} pistas
                </span>
              )}
            </p>
          </div>

          {/* Buscador + Orden */}
          {playlists.length > 0 && (
            <div className="flex flex-col xs:flex-row items-stretch xs:items-center gap-2.5 w-full sm:w-auto flex-shrink-0">
              <div className="relative w-full xs:flex-1 sm:flex-none sm:w-64 lg:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6e6e78] pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder="Buscar título, artista o tag... (/)"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setShowAllMatches(false);
                  }}
                  aria-label="Buscar playlists o canciones"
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

              <button
                type="button"
                onClick={() => setSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                className="h-10 inline-flex items-center justify-center gap-2 px-3.5 rounded-lg bg-[#0e0e13] border border-white/[0.08] hover:border-cyan-400/40 text-xs font-mono text-[#a0a0aa] hover:text-cyan-300 transition-colors whitespace-nowrap flex-shrink-0"
                title="Cambiar orden de fecha"
              >
                <Calendar className="w-3.5 h-3.5 text-cyan-400/75 flex-shrink-0" />
                <span>{sortOrder === 'desc' ? 'Más recientes' : 'Más antiguas'}</span>
                <ArrowUpDown className="w-3 h-3 text-[#6e6e78] flex-shrink-0" />
              </button>
            </div>
          )}
        </div>

        {/* Barra de filtros por formato, año y vista */}
        {playlists.length > 0 && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedFormat('ALL')}
                className={`h-8 px-3 rounded-full text-[11px] font-mono uppercase tracking-wider border transition-colors whitespace-nowrap flex-shrink-0 ${
                  selectedFormat === 'ALL'
                    ? 'bg-white text-black border-white font-semibold'
                    : 'bg-[#0e0e13] border-white/[0.08] text-[#9a9aa6] hover:text-white hover:border-white/20'
                }`}
              >
                Todos
              </button>

              {hasAnnounced && (
                <button
                  type="button"
                  onClick={() => setSelectedFormat('ANNOUNCED')}
                  className={`h-8 px-3 rounded-full text-[11px] font-mono uppercase tracking-wider border transition-colors whitespace-nowrap flex-shrink-0 inline-flex items-center gap-1.5 ${
                    selectedFormat === 'ANNOUNCED'
                      ? 'bg-cyan-400 text-black border-cyan-300 font-semibold'
                      : 'bg-[#0e0e13] border-cyan-400/25 text-cyan-300 hover:border-cyan-400/50'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${selectedFormat === 'ANNOUNCED' ? 'bg-black' : 'bg-cyan-400 animate-pulse'}`} />
                  Próximamente
                </button>
              )}

              {availableFormats.map(format => (
                <button
                  key={format}
                  type="button"
                  onClick={() => setSelectedFormat(format)}
                  className={`h-8 px-3 rounded-full text-[11px] font-mono uppercase tracking-wider border transition-colors whitespace-nowrap flex-shrink-0 ${
                    selectedFormat === format
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-[#0e0e13] border-white/[0.08] text-[#9a9aa6] hover:text-white hover:border-white/20'
                  }`}
                >
                  {format}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              {availableYears.length > 1 && (
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  aria-label="Filtrar por año"
                  className="h-8 px-3 rounded-full bg-[#0e0e13] border border-white/[0.08] text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-cyan-400/60"
                >
                  <option value="ALL">Todos los años</option>
                  {availableYears.map(y => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              )}

              <div className="inline-flex items-center p-0.5 rounded-full bg-[#0e0e13] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`h-7 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-mono transition-colors ${
                    viewMode === 'grid' ? 'bg-white/[0.12] text-white' : 'text-[#7c7c88] hover:text-white'
                  }`}
                  title="Vista en cuadrícula"
                  aria-label="Vista en cuadrícula"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('timeline')}
                  className={`h-7 px-2.5 rounded-full inline-flex items-center gap-1 text-[11px] font-mono transition-colors ${
                    viewMode === 'timeline' ? 'bg-white/[0.12] text-white' : 'text-[#7c7c88] hover:text-white'
                  }`}
                  title="Vista por año"
                  aria-label="Vista por año"
                >
                  <CalendarRange className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Pistas coincidentes (búsqueda global) */}
      {matchedTracks.length > 0 && (
        <section className="bg-[#0d0d12] border border-white/[0.08] rounded-xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/[0.06]">
            <h2 className="text-xs font-mono uppercase tracking-[0.16em] text-cyan-400 font-semibold">
              Pistas coincidentes ({matchedTracks.length})
            </h2>
            {matchedTracks.length > 6 && (
              <button
                type="button"
                onClick={() => setShowAllMatches(prev => !prev)}
                className="text-[11px] font-mono text-[#9a9aa6] hover:text-white transition-colors"
              >
                {showAllMatches ? 'Mostrar menos' : `Ver todas (${matchedTracks.length})`}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {visibleMatches.map(({ track, playlist, position }, i) => (
              <Link
                key={`${playlist.id}-${track.id}-${i}`}
                href={`/playlist/${playlist.slug}`}
                className="group flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[#08080c] border border-white/[0.06] hover:border-cyan-400/35 transition-colors min-w-0"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="font-mono text-[11px] text-[#6c6c78] w-5 text-right flex-shrink-0 tabular-nums">
                    {String(position).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-semibold text-white truncate group-hover:text-cyan-300 transition-colors">
                        {track.title}
                      </span>
                      {track.is_single && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-400/15 text-[9px] font-mono uppercase tracking-wider text-cyan-300 flex-shrink-0">
                          Single
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#8c8c96] truncate">
                      {track.artist} <span className="text-zinc-700">•</span> <span className="text-zinc-400">{getDisplayTitle(playlist)}</span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {track.plays !== undefined && track.plays > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono text-cyan-400 tabular-nums">
                      <Play className="w-2.5 h-2.5 fill-cyan-400" />
                      {track.plays}
                    </span>
                  )}
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#5a5a66] group-hover:text-cyan-300 transition-colors" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Catálogo de Lanzamientos */}
      <section>
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="rounded-xl overflow-hidden bg-[#0e0e13] border border-white/[0.06] animate-pulse">
                <div className="aspect-square w-full bg-white/[0.03]" />
                <div className="p-4 space-y-2.5">
                  <div className="h-3 w-1/2 rounded bg-white/[0.06]" />
                  <div className="h-4 w-3/4 rounded bg-white/[0.08]" />
                  <div className="h-3 w-full rounded bg-white/[0.04]" />
                </div>
              </div>
            ))}
          </div>
        ) : processedPlaylists.length > 0 ? (
          viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {processedPlaylists.map((playlist) => (
                <PlaylistCard key={playlist.id} playlist={playlist} />
              ))}
            </div>
          ) : (
            <div className="space-y-9">
              {groupedByYear.map(([year, items]) => (
                <div key={year} className="space-y-4">
                  <div className="flex items-center gap-3 pb-2 border-b border-white/[0.08]">
                    <h2 className={`text-lg font-black tracking-tight font-sans ${year === 'Próximamente' ? 'text-cyan-300' : 'text-white'}`}>
                      {year}
                    </h2>
                    <span className="text-[11px] font-mono text-[#7c7c88] tabular-nums">
                      {items.length} {items.length === 1 ? 'lanzamiento' : 'lanzamientos'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                    {items.map((playlist) => (
                      <PlaylistCard key={playlist.id} playlist={playlist} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )
        ) : playlists.length === 0 ? (
          <div className="py-20 px-6 text-center border border-dashed border-white/[0.08] rounded-2xl bg-[#0a0a0e] space-y-4">
            <div className="w-12 h-12 rounded-full border border-white/[0.12] flex items-center justify-center mx-auto text-zinc-500 bg-black">
              <span className="w-4 h-4 bg-white rotate-45 transform" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-mono text-sm text-zinc-200 uppercase tracking-wider font-semibold">
                No hay playlists registradas
              </h3>
              <p className="text-xs text-[#8c8c96] max-w-sm mx-auto font-sans leading-relaxed">
                Publica una selección desde el Estudio o guarda una curaduría en Tune Tracker.
              </p>
            </div>
          </div>
        ) : (
          <div className="py-16 px-6 text-center border border-dashed border-white/[0.08] rounded-2xl bg-[#0a0a0e] space-y-3">
            <p className="font-mono text-xs text-[#8c8c96]">
              No se encontraron coincidencias con los filtros actuales.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedFormat('ALL');
                  setSelectedYear('ALL');
                }}
                className="h-9 px-4 rounded-full border border-cyan-400/30 text-xs font-mono text-cyan-400 hover:bg-cyan-400/10 hover:text-cyan-300 transition-colors"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export default function LanzamientosPage() {
  return (
    <Suspense
      fallback={
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 pt-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="rounded-xl overflow-hidden bg-[#0e0e13] border border-white/[0.06] animate-pulse">
              <div className="aspect-square w-full bg-white/[0.03]" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-1/2 rounded bg-white/[0.06]" />
                <div className="h-4 w-3/4 rounded bg-white/[0.08]" />
                <div className="h-3 w-full rounded bg-white/[0.04]" />
              </div>
            </div>
          ))}
        </div>
      }
    >
      <LanzamientosContent />
    </Suspense>
  );
}
