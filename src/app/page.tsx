'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { Playlist } from '@/types';
import { getPlaylists, savePlaylist } from '@/lib/supabase';
import { PlaylistCard } from '@/components/PlaylistCard';
import { Search, Settings, ArrowUpDown, Calendar, RefreshCw } from 'lucide-react';

export default function HomePage() {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFormat, setSelectedFormat] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [refreshing, setRefreshing] = useState(false);

  const loadData = async () => {
    try {
      const data = await getPlaylists();
      setPlaylists(data);

      // Auto-sincronizar personalizaciones pendientes guardadas en este dispositivo hacia Supabase
      if (typeof window !== 'undefined' && data && data.length > 0) {
        try {
          const rawLocal = localStorage.getItem('molva_customizations_map');
          if (rawLocal) {
            const map = JSON.parse(rawLocal);
            const target = data[0];
            const localCustom = map[target.id] || map[target.title] || map['default'];

            const hasPendingData = localCustom && (
              (localCustom.cover_url && !target.cover_url) ||
              (localCustom.story && !target.story) ||
              (localCustom.description && localCustom.description !== target.description) ||
              (localCustom.trackNotes && Object.keys(localCustom.trackNotes).length > 0) ||
              !localCustom.synced_at
            );

            if (hasPendingData) {
              const toSync: Playlist = {
                ...target,
                ...localCustom,
                id: target.id
              };
              savePlaylist(toSync).then((res) => {
                if (res.success) {
                  getPlaylists().then(setPlaylists);
                }
              });
            }
          }
        } catch {}
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
  };

  // Filtrado y Ordenamiento
  const processedPlaylists = useMemo(() => {
    let result = [...playlists];

    // 1. Filtrado por formato
    if (selectedFormat !== 'ALL') {
      result = result.filter(p => (p.release_type || 'Semestral') === selectedFormat);
    }

    // 2. Filtrado por búsqueda
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(playlist => {
        return (
          playlist.title.toLowerCase().includes(q) ||
          playlist.creator_username.toLowerCase().includes(q) ||
          (playlist.period_str && playlist.period_str.toLowerCase().includes(q)) ||
          (playlist.cycle_year && playlist.cycle_year.toLowerCase().includes(q)) ||
          (playlist.description && playlist.description.toLowerCase().includes(q)) ||
          (playlist.tags && playlist.tags.some(t => t.toLowerCase().includes(q))) ||
          (playlist.tracks && playlist.tracks.some(t => 
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            (t.album && t.album.toLowerCase().includes(q))
          ))
        );
      });
    }

    // 3. Ordenamiento por fecha de lanzamiento
    result.sort((a, b) => {
      const dateA = new Date(a.release_date || a.created_at).getTime();
      const dateB = new Date(b.release_date || b.created_at).getTime();
      return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
    });

    return result;
  }, [playlists, selectedFormat, searchQuery, sortOrder]);

  const totalTracks = useMemo(() => {
    return playlists.reduce((acc, p) => acc + (p.tracks?.length || 0), 0);
  }, [playlists]);

  const totalStreams = useMemo(() => {
    return playlists.reduce((acc, p) => acc + (p.tracks || []).reduce((tAcc, t) => tAcc + (t.plays || 0), 0), 0);
  }, [playlists]);

  return (
    <div className="space-y-7 sm:space-y-9">
      {/* Encabezado Editorial Limpio */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1 pb-5 border-b border-cyan-400/20">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-[#8c8c96]">
            <span className="w-1.5 h-1.5 bg-cyan-400 rotate-45 shadow-[0_0_6px_rgba(0,240,255,0.7)]" />
            <span>Tune Tracker Collection</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white font-sans leading-none">
            Lanzamientos
          </h1>

          <p className="text-xs sm:text-sm text-[#8c8c96] font-sans">
            Archivo sonoro y curaduría discográfica personal.
          </p>
        </div>

        {/* Controles alineados en escritorio junto al encabezado cuando hay playlists */}
        {playlists.length > 0 && (
          <div className="flex flex-col xs:flex-row items-stretch xs:items-center gap-2.5 w-full sm:w-auto flex-shrink-0">
            <div className="relative w-full xs:flex-1 sm:flex-none sm:w-64 lg:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#6e6e78] pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar título, artista o tag..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Buscar playlists"
                className="w-full h-10 pl-9 pr-3.5 bg-[#0e0e13] border border-white/[0.08] rounded-lg text-xs text-zinc-100 placeholder-[#6e6e78] focus:outline-none focus:border-cyan-400/60 focus:ring-1 focus:ring-cyan-400/20 transition-colors font-sans"
              />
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
      </section>

      {/* Catálogo de Lanzamientos en Grid Responsive (1 / 2 / 3 / 4) */}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {processedPlaylists.map((playlist) => (
              <PlaylistCard key={playlist.id} playlist={playlist} />
            ))}
          </div>
        ) : playlists.length === 0 ? (
          <div className="py-20 px-6 text-center border border-dashed border-white/[0.08] rounded-2xl bg-[#0a0a0e] space-y-4">
            <div className="w-12 h-12 rounded-full border border-white/[0.12] flex items-center justify-center mx-auto text-zinc-500 bg-black">
              <span className="w-4 h-4 bg-white rotate-45 transform" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-mono text-sm text-zinc-200 uppercase tracking-wider font-semibold">
                No hay playlists registradas en Tune Tracker
              </h3>
              <p className="text-xs text-[#8c8c96] max-w-sm mx-auto font-sans leading-relaxed">
                Guarda una selección desde el Curador de Playlists en Tune Tracker para verla reflejada aquí automáticamente.
              </p>
            </div>
          </div>
        ) : (
          <div className="py-16 px-6 text-center border border-dashed border-white/[0.08] rounded-2xl bg-[#0a0a0e] space-y-3">
            <p className="font-mono text-xs text-[#8c8c96]">
              No se encontraron coincidencias para &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="h-9 px-4 rounded-full border border-cyan-400/30 text-xs font-mono text-cyan-400 hover:bg-cyan-400/10 hover:text-cyan-300 transition-colors"
            >
              Limpiar búsqueda
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
