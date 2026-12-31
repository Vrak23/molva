'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useParams, notFound } from 'next/navigation';
import { Playlist } from '@/types';
import { getPlaylists } from '@/lib/supabase';
import { AmbientGlow } from '@/components/AmbientGlow';
import { TrackItem } from '@/components/TrackItem';
import { ArtworkModal } from '@/components/ArtworkModal';
import { PlaylistArtwork, getPlaylistCollageUrls } from '@/components/PlaylistArtwork';
import { PlayerEmbed } from '@/components/PlayerEmbed';
import { formatLocalDateEs, getDisplayTitle } from '@/lib/format-export';
import {
  ArrowLeft,
  ArrowRight,
  Maximize2,
  BookOpen,
  Share2,
  Check,
  User,
  ChevronUp,
  Play,
  Settings,
  Sparkles,
  Lock,
  Headphones,
} from 'lucide-react';

type TrackSortMode = 'position' | 'plays' | 'duration';

export default function PlaylistDetailPage() {
  const router = useRouter();
  const routeParams = useParams();
  const slug = (routeParams?.slug as string) || '';

  const [allPlaylists, setAllPlaylists] = useState<Playlist[]>([]);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [loading, setLoading] = useState(true);
  const [artworkOpen, setArtworkOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [trackSort, setTrackSort] = useState<TrackSortMode>('position');
  const [playerOpen, setPlayerOpen] = useState(false);

  useEffect(() => {
    async function load() {
      if (!slug) return;
      try {
        const list = await getPlaylists();
        const clean = slug.toLowerCase();
        const found = list.find(p => p.slug.toLowerCase() === clean || p.id.toLowerCase() === clean) || null;
        setAllPlaylists(list.filter(p => p.status !== 'draft'));
        setPlaylist(found);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

  const sortedNeighbors = useMemo(() => {
    if (!playlist || allPlaylists.length < 2) return { prev: null, next: null };
    const ordered = [...allPlaylists].sort((a, b) => {
      const dA = new Date(a.release_date || a.created_at).getTime();
      const dB = new Date(b.release_date || b.created_at).getTime();
      return dB - dA;
    });
    const idx = ordered.findIndex(p => p.id === playlist.id);
    if (idx === -1) return { prev: null, next: null };
    return {
      // prev = más antiguo, next = más reciente
      next: idx > 0 ? ordered[idx - 1] : null,
      prev: idx < ordered.length - 1 ? ordered[idx + 1] : null,
    };
  }, [playlist, allPlaylists]);

  if (loading) {
    return (
      <div className="py-32 flex flex-col items-center justify-center space-y-4">
        <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-white animate-spin" />
        <p className="font-mono text-xs text-[#8c8c96] uppercase tracking-[0.2em]">Cargando lanzamiento...</p>
      </div>
    );
  }

  if (!playlist) {
    return notFound();
  }

  const isAnnounced = playlist.status === 'announced';
  const isDraft = playlist.status === 'draft';
  const displayTitle = getDisplayTitle(playlist);

  const handleShare = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const scrollToTop = () => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const rawTracks = playlist.tracks || [];
  const revealedTracks = rawTracks.filter(t => !t.is_tba);
  const visibleTracks = isAnnounced ? revealedTracks : rawTracks;
  const singlesCount = revealedTracks.filter(t => t.is_single).length;
  const trackCount = rawTracks.length;
  const totalExpected = Math.max(playlist.target_count || 0, trackCount);
  const revealPct = totalExpected > 0 ? Math.min(100, Math.round((revealedTracks.length / totalExpected) * 100)) : 0;

  const totalStreams = revealedTracks.reduce((acc, t) => acc + (t.plays || 0), 0);
  const maxPlays = revealedTracks.reduce((max, t) => Math.max(max, t.plays || 0), 0);

  const showPlaysColumn = revealedTracks.some(t => typeof t.plays === 'number' && t.plays > 0);
  const showDurationColumn = revealedTracks.some(t => Boolean(t.duration_ms));
  const showNotesColumn = revealedTracks.some(t => Boolean(t.notes && t.notes.trim().length > 0));
  const showCovers = revealedTracks.some(t => Boolean(t.cover_url));

  const sortedTracks = [...visibleTracks].map((t, idx) => ({
    ...t,
    position: t.position && t.position > 0 ? t.position : idx + 1,
  }));
  if (trackSort === 'plays') {
    sortedTracks.sort((a, b) => {
      if (a.is_tba !== b.is_tba) return a.is_tba ? 1 : -1;
      return (b.plays || 0) - (a.plays || 0);
    });
  } else if (trackSort === 'duration') {
    sortedTracks.sort((a, b) => {
      if (a.is_tba !== b.is_tba) return a.is_tba ? 1 : -1;
      return (b.duration_ms || 0) - (a.duration_ms || 0);
    });
  }

  // Duración total acumulada (solo pistas reveladas)
  const totalDurationMs = revealedTracks.reduce((acc, t) => acc + (t.duration_ms || 0), 0);
  const totalMinutes = Math.floor(totalDurationMs / 60000);
  const totalSeconds = Math.floor((totalDurationMs % 60000) / 1000);
  const durationFormatted = totalMinutes > 0 ? `${totalMinutes} min ${totalSeconds > 0 ? `${totalSeconds} s` : ''}` : null;

  const releaseDateFormatted = isAnnounced && playlist.expected_release_label
    ? playlist.expected_release_label
    : formatLocalDateEs(playlist.release_date, playlist.created_at, 'long');

  const fallbackArtworkUrl = playlist.cover_url || getPlaylistCollageUrls(playlist)[0];

  return (
    <div className="relative space-y-7 sm:space-y-9">
      <AmbientGlow
        color={isAnnounced ? '#00f0ff' : playlist.dominant_color}
        imageUrl={fallbackArtworkUrl}
        opacity={isAnnounced ? 0.68 : 0.92}
      />

      {playlist.cover_url && (
        <ArtworkModal
          isOpen={artworkOpen}
          onClose={() => setArtworkOpen(false)}
          imageUrl={playlist.cover_url}
          title={displayTitle}
        />
      )}

      {/* Barra de Navegación Superior */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined' && window.history.length > 1) {
              router.back();
            } else {
              router.push('/lanzamientos');
            }
          }}
          className="h-9 px-3 sm:px-4 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-zinc-200 hover:text-white transition-colors bg-[#0e0e13]/70 backdrop-blur-xl rounded-full border border-white/[0.12] hover:border-white/25 shadow-md flex-shrink-0 whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver<span className="hidden sm:inline"> al Catálogo</span></span>
        </button>

        <div className="flex items-center gap-2 flex-shrink-0">
          <Link
            href={`/admin?edit=${encodeURIComponent(playlist.slug || playlist.id)}`}
            className="h-9 px-3 sm:px-3.5 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-zinc-200 hover:text-white transition-colors bg-[#0e0e13]/70 backdrop-blur-xl rounded-full border border-white/[0.12] hover:border-white/25 shadow-md whitespace-nowrap"
            title="Editar esta playlist"
          >
            <Settings className="w-3.5 h-3.5 text-zinc-300" />
            <span>Editar</span>
          </Link>

          <button
            type="button"
            onClick={handleShare}
            className="h-9 px-3 sm:px-3.5 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-zinc-200 hover:text-white transition-colors bg-[#0e0e13]/70 backdrop-blur-xl rounded-full border border-white/[0.12] hover:border-white/25 shadow-md whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-white">Copiado</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-zinc-300" />
                <span>Compartir</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Cabecera Estilo Tidal Album Hero */}
      <section className="flex flex-col md:flex-row items-center md:items-end gap-6 lg:gap-9 pb-6 sm:pb-8 border-b border-white/[0.08]">
        {/* Portada Principal (personalizada, TBA o collage 2x2) */}
        <div className={`group relative w-44 h-44 sm:w-52 sm:h-52 lg:w-60 lg:h-60 rounded-xl overflow-hidden bg-[#101015] border shadow-[0_20px_50px_rgba(0,0,0,0.8)] flex-shrink-0 ${
          isAnnounced ? 'border-cyan-400/30' : 'border-white/[0.12]'
        }`}>
          <PlaylistArtwork
            playlist={playlist}
            priority
            sizes="(max-width: 640px) 176px, (max-width: 1024px) 208px, 240px"
          />
          {playlist.cover_url && (
            <button
              type="button"
              onClick={() => setArtworkOpen(true)}
              className="absolute bottom-3 right-3 p-2 rounded-full bg-black/80 backdrop-blur-md border border-white/20 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity z-10"
              title="Expandir artwork"
              aria-label="Expandir artwork"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Metadatos Principales */}
        <div className="min-w-0 flex-1 space-y-3 text-center md:text-left">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs font-mono uppercase tracking-[0.16em] text-[#8c8c96]">
            {isAnnounced && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-400/15 border border-cyan-400/35 text-cyan-300 font-semibold text-[10px]">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                Próximamente
              </span>
            )}
            {isDraft && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 font-semibold text-[10px]">
                <Lock className="w-2.5 h-2.5" />
                Borrador
              </span>
            )}
            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.08] text-white font-semibold text-[10px]">
              {playlist.release_type || 'Semestral'}
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white font-sans leading-[1.08] break-words">
            {displayTitle}
          </h1>

          {/* Curador y Métricas en Línea */}
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-3 sm:gap-x-2.5 gap-y-1.5 text-xs text-zinc-200 pt-0.5">
            <Link
              href={`/u/${playlist.creator_username}`}
              className="text-white hover:text-cyan-300 font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {playlist.creator_avatar ? (
                <div className="relative w-5 h-5 rounded-full overflow-hidden border border-zinc-700 flex-shrink-0">
                  <Image src={playlist.creator_avatar} alt="Avatar" fill unoptimized className="object-cover" />
                </div>
              ) : (
                <User className="w-3.5 h-3.5 text-zinc-300" />
              )}
              <span>@{playlist.creator_username}</span>
            </Link>

            {releaseDateFormatted && (
              <>
                <span className="text-white/25 hidden sm:inline" aria-hidden="true">•</span>
                <span className={`whitespace-nowrap ${isAnnounced && playlist.expected_release_label ? 'text-cyan-300 font-mono' : 'text-zinc-200'}`}>
                  {releaseDateFormatted}
                </span>
              </>
            )}

            <span className="text-white/25 hidden sm:inline" aria-hidden="true">•</span>
            <span className="text-zinc-200 tabular-nums whitespace-nowrap">
              {isAnnounced && totalExpected > 0
                ? `${revealedTracks.length}/${totalExpected} pistas reveladas`
                : `${trackCount} ${trackCount === 1 ? 'canción' : 'canciones'}`}
            </span>

            {singlesCount > 0 && (
              <>
                <span className="text-white/25 hidden sm:inline" aria-hidden="true">•</span>
                <span className="text-cyan-300 font-mono tabular-nums whitespace-nowrap">
                  {singlesCount} {singlesCount === 1 ? 'single' : 'singles'}
                </span>
              </>
            )}

            {durationFormatted && (
              <>
                <span className="text-white/25 hidden sm:inline" aria-hidden="true">•</span>
                <span className="text-zinc-200 tabular-nums whitespace-nowrap">{durationFormatted}</span>
              </>
            )}

            {totalStreams > 0 && (
              <>
                <span className="text-white/25 hidden sm:inline" aria-hidden="true">•</span>
                <span className="text-cyan-300 font-semibold inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                  <Play className="w-3 h-3 fill-cyan-300" />
                  {totalStreams.toLocaleString('es-ES')} streams
                </span>
              </>
            )}
          </div>

          {playlist.description && (
            <p className="text-xs sm:text-sm text-[#d2d2de] font-sans leading-relaxed max-w-2xl mx-auto md:mx-0">
              {playlist.description}
            </p>
          )}
        </div>
      </section>

      {/* Banner de progreso para lanzamientos anunciados */}
      {isAnnounced && totalExpected > 0 && (
        <section className="bg-[#0d0d12]/72 backdrop-blur-md border border-cyan-400/20 rounded-xl p-4 sm:p-5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="uppercase tracking-[0.14em] text-cyan-300 font-semibold flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5" />
              Progreso del anuncio
            </span>
            <span className="text-zinc-300 tabular-nums">
              {revealedTracks.length} de {totalExpected} pistas reveladas ({revealPct}%)
              {singlesCount > 0 ? ` • ${singlesCount} ${singlesCount === 1 ? 'single' : 'singles'}` : ''}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
            <div
              className="h-full rounded-full bg-cyan-400 transition-all duration-500"
              style={{ width: `${revealPct}%` }}
            />
          </div>
        </section>
      )}

      {/* Reproductor de álbum colapsable (Spotify / YouTube) */}
      {(playlist.spotify_url || playlist.youtube_url) && (
        <section className="space-y-3">
          <button
            type="button"
            onClick={() => setPlayerOpen((prev) => !prev)}
            aria-expanded={playerOpen}
            className={`h-9 px-4 inline-flex items-center gap-2 rounded-full border text-xs font-mono uppercase tracking-wider transition-colors ${
              playerOpen
                ? 'bg-cyan-400 text-black border-cyan-300 font-semibold'
                : 'bg-[#0e0e13] border-white/[0.1] text-zinc-200 hover:border-cyan-400/40 hover:text-cyan-300'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{playerOpen ? 'Ocultar reproductor' : 'Escuchar lanzamiento'}</span>
          </button>

          {playerOpen && (
            <PlayerEmbed
              spotifyUrl={playlist.spotify_url}
              youtubeUrl={playlist.youtube_url}
            />
          )}
        </section>
      )}

      {/* Estructura Principal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Tracklist */}
        <section className="lg:col-span-8 min-w-0 space-y-4">
          <div className="bg-[#0d0d12]/72 backdrop-blur-md border border-white/[0.1] rounded-xl p-3 sm:p-5 shadow-xl space-y-2">
            {/* Selector de orden del tracklist */}
            {(showPlaysColumn || showDurationColumn) && visibleTracks.length > 1 && (
              <div className="flex items-center justify-between gap-2 px-2 pb-2 border-b border-white/[0.05]">
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#7c7c88]">
                  Tracklist
                </span>
                <div className="inline-flex items-center gap-1 bg-[#08080c] border border-white/[0.06] rounded-full p-0.5 text-[10px] font-mono">
                  <button
                    type="button"
                    onClick={() => setTrackSort('position')}
                    className={`px-2.5 py-1 rounded-full transition-colors ${trackSort === 'position' ? 'bg-white text-black font-semibold' : 'text-[#8c8c96] hover:text-white'}`}
                  >
                    Orden
                  </button>
                  {showPlaysColumn && (
                    <button
                      type="button"
                      onClick={() => setTrackSort('plays')}
                      className={`px-2.5 py-1 rounded-full transition-colors ${trackSort === 'plays' ? 'bg-white text-black font-semibold' : 'text-[#8c8c96] hover:text-white'}`}
                    >
                      Streams
                    </button>
                  )}
                  {showDurationColumn && (
                    <button
                      type="button"
                      onClick={() => setTrackSort('duration')}
                      className={`px-2.5 py-1 rounded-full transition-colors ${trackSort === 'duration' ? 'bg-white text-black font-semibold' : 'text-[#8c8c96] hover:text-white'}`}
                    >
                      Tiempo
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Cabecera de Columnas */}
            <div className="flex items-center gap-2.5 sm:gap-3.5 px-2.5 sm:px-3.5 pb-2.5 pt-1 border-b border-white/[0.06] text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-[#6e6e78]">
              <span className="w-6 text-right flex-shrink-0">#</span>
              {showCovers && <span className="w-9 flex-shrink-0" aria-hidden="true" />}
              <span className="flex-1 min-w-0">Título / Artista</span>
              {showPlaysColumn && (
                <span className="w-14 sm:w-20 text-right flex-shrink-0">Streams</span>
              )}
              {showDurationColumn && (
                <span className="hidden sm:block w-12 text-right flex-shrink-0">Tiempo</span>
              )}
              {showNotesColumn && (
                <span className="w-8 sm:w-[70px] text-right flex-shrink-0">Nota</span>
              )}
            </div>

            {/* Pistas */}
            {sortedTracks.length > 0 ? (
              <div className="divide-y divide-white/[0.04]">
                {sortedTracks.map((track, index) => (
                  <TrackItem
                    key={track.id || index}
                    track={track}
                    index={index}
                    playlistSlug={playlist.slug}
                    playlistTitle={displayTitle}
                    showPlays={showPlaysColumn}
                    showDuration={showDurationColumn}
                    showNotesColumn={showNotesColumn}
                    showCovers={showCovers}
                    isTopStreamed={maxPlays > 0 && !track.is_tba && track.plays === maxPlays}
                  />
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-xs font-mono text-[#6e6e78]">
                {isAnnounced
                  ? 'El tracklist aún no ha sido revelado. Vuelve pronto.'
                  : 'No hay canciones registradas en este lanzamiento.'}
              </div>
            )}
          </div>

          {/* Navegación Anterior / Siguiente */}
          {(sortedNeighbors.prev || sortedNeighbors.next) && (
            <nav
              aria-label="Lanzamientos adyacentes"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1"
            >
              {sortedNeighbors.prev ? (
                <Link
                  href={`/playlist/${sortedNeighbors.prev.slug}`}
                  className="group p-3.5 rounded-xl bg-[#0d0d12]/72 backdrop-blur-md border border-white/[0.1] hover:border-cyan-400/35 transition-colors flex items-center gap-3 min-w-0"
                >
                  <ArrowLeft className="w-4 h-4 text-[#6e6e78] group-hover:text-cyan-300 flex-shrink-0 transition-colors" />
                  <div className="min-w-0">
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-[#6e6e78]">
                      Anterior
                    </span>
                    <span className="block text-xs font-bold text-white truncate group-hover:text-cyan-300 transition-colors">
                      {getDisplayTitle(sortedNeighbors.prev)}
                    </span>
                  </div>
                </Link>
              ) : (
                <div className="hidden sm:block" />
              )}

              {sortedNeighbors.next && (
                <Link
                  href={`/playlist/${sortedNeighbors.next.slug}`}
                  className="group p-3.5 rounded-xl bg-[#0d0d12]/72 backdrop-blur-md border border-white/[0.1] hover:border-cyan-400/35 transition-colors flex items-center justify-end gap-3 text-right min-w-0"
                >
                  <div className="min-w-0">
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-[#6e6e78]">
                      Siguiente
                    </span>
                    <span className="block text-xs font-bold text-white truncate group-hover:text-cyan-300 transition-colors">
                      {getDisplayTitle(sortedNeighbors.next)}
                    </span>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#6e6e78] group-hover:text-cyan-300 flex-shrink-0 transition-colors" />
                </Link>
              )}
            </nav>
          )}

          {/* Botón Subir */}
          <div className="pt-1 flex items-center justify-center sm:justify-end">
            <button
              type="button"
              onClick={scrollToTop}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#a0a0ac] hover:text-white transition-colors rounded-full bg-[#0d0d12]/72 backdrop-blur-md border border-white/[0.1] hover:border-white/20 shadow-sm"
            >
              <span>Subir al Inicio</span>
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Columna Lateral: Ficha Discográfica & Liner Notes */}
        <aside className="lg:col-span-4 min-w-0 space-y-5 lg:sticky lg:top-24">
          <div className="bg-[#0d0d12]/72 backdrop-blur-md border border-white/[0.1] rounded-xl p-5 space-y-4 shadow-xl">
            <div className="text-xs font-mono uppercase tracking-[0.16em] text-[#9a9aa6] pb-3 border-b border-white/[0.06] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                <span>Ficha Discográfica</span>
              </div>
              <span className="text-[10px] text-zinc-400 tabular-nums">{playlist.catalog_number || 'TT-01'}</span>
            </div>

            <dl className="space-y-3 text-xs font-mono">
              <div className="flex items-center justify-between gap-4 text-[#8c8c96]">
                <dt>Estado</dt>
                <dd className={`text-right ${isAnnounced ? 'text-cyan-300' : isDraft ? 'text-amber-300' : 'text-white'}`}>
                  {isAnnounced ? 'Anunciado' : isDraft ? 'Borrador' : 'Publicado'}
                </dd>
              </div>

              <div className="flex items-center justify-between gap-4 text-[#8c8c96]">
                <dt>Formato</dt>
                <dd className="text-white text-right">{playlist.release_type || 'Semestral'}</dd>
              </div>

              {playlist.cycle_year && (
                <div className="flex items-center justify-between gap-4 text-[#8c8c96]">
                  <dt>Ciclo Anual</dt>
                  <dd className="text-white text-right">
                    {playlist.cycle_year} ({playlist.cycle_half === '1' ? '1ra Mitad' : '2da Mitad'})
                  </dd>
                </div>
              )}

              <div className="flex items-center justify-between gap-4 text-[#8c8c96]">
                <dt>Pistas</dt>
                <dd className="text-white text-right tabular-nums">
                  {isAnnounced && totalExpected > 0
                    ? `${revealedTracks.length}/${totalExpected} reveladas`
                    : `${trackCount} ${trackCount === 1 ? 'canción' : 'canciones'}`}
                </dd>
              </div>

              {singlesCount > 0 && (
                <div className="flex items-center justify-between gap-4 text-[#8c8c96]">
                  <dt>Singles</dt>
                  <dd className="text-cyan-300 text-right tabular-nums">{singlesCount}</dd>
                </div>
              )}

              {durationFormatted && (
                <div className="flex items-center justify-between gap-4 text-[#8c8c96]">
                  <dt>Duración</dt>
                  <dd className="text-white text-right tabular-nums">{durationFormatted}</dd>
                </div>
              )}

              {totalStreams > 0 && (
                <div className="flex items-center justify-between gap-4 text-[#8c8c96]">
                  <dt>Reproducciones</dt>
                  <dd className="text-cyan-400 font-bold text-right tabular-nums">{totalStreams.toLocaleString('es-ES')}</dd>
                </div>
              )}

              {playlist.tags && playlist.tags.length > 0 && (
                <div className="pt-3 border-t border-white/[0.06]">
                  <dt className="text-[#70707c] block mb-2 text-[11px]">Etiquetas</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {playlist.tags.map((tag, i) => (
                      <span
                        key={i}
                        className="text-[10px] uppercase tracking-wider text-zinc-300 bg-[#16161d]/80 border border-white/[0.08] px-2.5 py-0.5 rounded-full"
                      >
                        {tag}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {playlist.story && (
            <section className="bg-[#0d0d12]/72 backdrop-blur-md border border-white/[0.1] rounded-xl p-5 space-y-3 shadow-xl">
              <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-[#9a9aa6] pb-3 border-b border-white/[0.06] font-semibold">
                <BookOpen className="w-4 h-4 text-cyan-400" />
                <span>Liner Notes & Memoria</span>
              </div>

              <div className="text-xs sm:text-[13px] text-[#c8c8d2] leading-relaxed font-sans whitespace-pre-line">
                {playlist.story}
              </div>
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
