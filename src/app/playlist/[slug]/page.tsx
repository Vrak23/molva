'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useParams } from 'next/navigation';
import { notFound } from 'next/navigation';
import { Playlist } from '@/types';
import { getPlaylistBySlug } from '@/lib/supabase';
import { AmbientGlow } from '@/components/AmbientGlow';
import { TrackItem } from '@/components/TrackItem';
import { ArtworkModal } from '@/components/ArtworkModal';
import { 
  ArrowLeft, 
  Calendar, 
  Disc, 
  Maximize2, 
  ListMusic, 
  BookOpen, 
  Share2, 
  Check, 
  User, 
  Clock, 
  ChevronUp,
  Play,
  Settings,
  Tag
} from 'lucide-react';

export default function PlaylistDetailPage() {
  const router = useRouter();
  const routeParams = useParams();
  const slug = (routeParams?.slug as string) || '';
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [loading, setLoading] = useState(true);
  const [artworkOpen, setArtworkOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function load() {
      if (!slug) return;
      try {
        const data = await getPlaylistBySlug(slug);
        setPlaylist(data);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [slug]);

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

  const tracks = playlist.tracks || [];
  const trackCount = tracks.length;
  const totalStreams = tracks.reduce((acc, t) => acc + (t.plays || 0), 0);
  const showPlaysColumn = tracks.some(t => typeof t.plays === 'number' && t.plays > 0);
  const showDurationColumn = tracks.some(t => Boolean(t.duration_ms));
  const showNotesColumn = tracks.some(t => Boolean(t.notes && t.notes.trim().length > 0));

  // Duración total acumulada
  const totalDurationMs = tracks.reduce((acc, t) => acc + (t.duration_ms || 0), 0);
  const totalMinutes = Math.floor(totalDurationMs / 60000);
  const totalSeconds = Math.floor((totalDurationMs % 60000) / 1000);
  const durationFormatted = totalMinutes > 0 ? `${totalMinutes} min ${totalSeconds > 0 ? `${totalSeconds} s` : ''}` : null;

  // Fecha de lanzamiento en zona horaria local para evitar desfase de un día
  const rawDate = playlist.release_date || playlist.created_at;
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(rawDate || '');
  const parsedDate = ymdMatch
    ? new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]))
    : new Date(rawDate);
  const releaseDateFormatted = !Number.isNaN(parsedDate.getTime())
    ? parsedDate.toLocaleDateString('es-ES', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '';

  return (
    <div className="relative space-y-7 sm:space-y-9">
      {/* Halo de fondo ambiental difuminado adaptado a la portada */}
      <AmbientGlow
        color={playlist.dominant_color}
        imageUrl={playlist.cover_url}
        opacity={0.28}
      />

      {/* Modal de Artwork */}
      {playlist.cover_url && (
        <ArtworkModal
          isOpen={artworkOpen}
          onClose={() => setArtworkOpen(false)}
          imageUrl={playlist.cover_url}
          title={playlist.title}
        />
      )}

      {/* Barra de Navegación Superior */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => router.back()}
          className="h-9 px-3 sm:px-4 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#a0a0aa] hover:text-white transition-colors bg-[#0e0e13]/90 backdrop-blur-xl rounded-full border border-white/[0.08] hover:border-white/20 shadow-md flex-shrink-0 whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver<span className="hidden sm:inline"> al Catálogo</span></span>
        </button>

        <div className="flex items-center gap-2 flex-shrink-0">
          <Link
            href="/admin"
            className="h-9 px-3 sm:px-3.5 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#a0a0aa] hover:text-white transition-colors bg-[#0e0e13]/90 backdrop-blur-xl rounded-full border border-white/[0.08] hover:border-white/20 shadow-md whitespace-nowrap"
            title="Personalizar en Estudio"
          >
            <Settings className="w-3.5 h-3.5 text-zinc-400" />
            <span>Editar</span>
          </Link>

          <button
            type="button"
            onClick={handleShare}
            className="h-9 px-3 sm:px-3.5 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#a0a0aa] hover:text-white transition-colors bg-[#0e0e13]/90 backdrop-blur-xl rounded-full border border-white/[0.08] hover:border-white/20 shadow-md whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-white">Copiado</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 text-zinc-400" />
                <span>Compartir</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Cabecera Estilo Tidal Album Hero */}
      <section className="flex flex-col md:flex-row items-center md:items-end gap-6 lg:gap-9 pb-6 sm:pb-8 border-b border-white/[0.08]">
        {/* Portada Principal */}
        <div className="group relative w-44 h-44 sm:w-52 sm:h-52 lg:w-60 lg:h-60 rounded-xl overflow-hidden bg-[#101015] border border-white/[0.12] shadow-[0_20px_50px_rgba(0,0,0,0.8)] flex-shrink-0">
          {playlist.cover_url ? (
            <>
              <Image
                src={playlist.cover_url}
                alt={playlist.title}
                fill
                priority
                unoptimized={playlist.cover_url.startsWith('data:')}
                sizes="(max-width: 640px) 176px, (max-width: 1024px) 208px, 240px"
                className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <button
                type="button"
                onClick={() => setArtworkOpen(true)}
                className="absolute bottom-3 right-3 p-2 rounded-full bg-black/80 backdrop-blur-md border border-white/20 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                title="Expandir artwork"
                aria-label="Expandir artwork"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-[#555560] space-y-2.5 bg-[#0a0a0e]">
              <Disc className="w-14 h-14 text-[#33333d]" />
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#707080]">Tune Tracker</span>
            </div>
          )}
        </div>

        {/* Metadatos Principales del Álbum / Lanzamiento */}
        <div className="min-w-0 flex-1 space-y-3 text-center md:text-left">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs font-mono uppercase tracking-[0.16em] text-[#8c8c96]">
            <span className="px-2.5 py-0.5 rounded-full bg-white/[0.08] text-white font-semibold text-[10px]">
              {playlist.release_type || 'Semestral'}
            </span>
            {playlist.period_str && (
              <>
                <span className="text-zinc-700">•</span>
                <span className="text-zinc-300">{playlist.period_str}</span>
              </>
            )}
          </div>

          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white font-sans leading-[1.08] break-words">
            {playlist.title}
          </h1>

          {/* Curador y Métricas en Línea */}
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-3 sm:gap-x-2.5 gap-y-1.5 text-xs text-[#9a9aa6] pt-0.5">
            <Link
              href={`/u/${playlist.creator_username}`}
              className="text-white hover:text-cyan-300 font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              {playlist.creator_avatar ? (
                <div className="relative w-5 h-5 rounded-full overflow-hidden border border-zinc-700 flex-shrink-0">
                  <Image src={playlist.creator_avatar} alt="Avatar" fill unoptimized={playlist.creator_avatar.startsWith('data:')} className="object-cover" />
                </div>
              ) : (
                <User className="w-3.5 h-3.5 text-[#6c6c76]" />
              )}
              <span>@{playlist.creator_username}</span>
            </Link>

            {releaseDateFormatted && (
              <>
                <span className="text-zinc-700 hidden sm:inline" aria-hidden="true">•</span>
                <span className="text-zinc-300 whitespace-nowrap">{releaseDateFormatted}</span>
              </>
            )}

            <span className="text-zinc-700 hidden sm:inline" aria-hidden="true">•</span>
            <span className="text-zinc-300 tabular-nums whitespace-nowrap">{trackCount} {trackCount === 1 ? 'canción' : 'canciones'}</span>

            {durationFormatted && (
              <>
                <span className="text-zinc-700 hidden sm:inline" aria-hidden="true">•</span>
                <span className="text-zinc-300 tabular-nums whitespace-nowrap">{durationFormatted}</span>
              </>
            )}

            {totalStreams > 0 && (
              <>
                <span className="text-zinc-700 hidden sm:inline" aria-hidden="true">•</span>
                <span className="text-cyan-400 font-semibold inline-flex items-center gap-1 tabular-nums whitespace-nowrap">
                  <Play className="w-3 h-3 fill-cyan-400" />
                  {totalStreams.toLocaleString('es-ES')} streams
                </span>
              </>
            )}
          </div>

          {playlist.description && (
            <p className="text-xs sm:text-sm text-[#9898a4] font-sans leading-relaxed max-w-2xl mx-auto md:mx-0">
              {playlist.description}
            </p>
          )}
        </div>
      </section>

      {/* Estructura Principal: Tracklist izquierda + Ficha/Liner Notes derecha en escritorio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Columna Principal: Tracklist (siempre primero en móvil y a la izquierda en escritorio) */}
        <section className="lg:col-span-8 min-w-0 space-y-4">
          <div className="bg-[#0d0d12] border border-white/[0.08] rounded-xl p-3 sm:p-5 shadow-xl">
            {/* Cabecera de Columnas alineada exactamente con TrackItem */}
            <div className="flex items-center gap-2.5 sm:gap-3.5 px-2.5 sm:px-3.5 pb-3 border-b border-white/[0.06] text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-[#6e6e78]">
              <span className="w-6 text-right flex-shrink-0">#</span>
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
            {tracks.length > 0 ? (
              <div className="divide-y divide-white/[0.04] pt-1">
                {tracks.map((track, index) => (
                  <TrackItem
                    key={track.id || index}
                    track={track}
                    index={index}
                    showPlays={showPlaysColumn}
                    showDuration={showDurationColumn}
                    showNotesColumn={showNotesColumn}
                  />
                ))}
              </div>
            ) : (
              <div className="py-12 text-center text-xs font-mono text-[#6e6e78]">
                No hay canciones registradas en este lanzamiento.
              </div>
            )}
          </div>

          {/* Botón Subir */}
          <div className="pt-1 flex items-center justify-center sm:justify-end">
            <button
              type="button"
              onClick={scrollToTop}
              className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#8c8c96] hover:text-white transition-colors rounded-full bg-[#0d0d12] border border-white/[0.08] hover:border-white/20 shadow-sm"
            >
              <span>Subir al Inicio</span>
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Columna Lateral: Ficha Discográfica & Liner Notes (sticky en escritorio) */}
        <aside className="lg:col-span-4 min-w-0 space-y-5 lg:sticky lg:top-24">
          {/* Ficha Técnica Tidal */}
          <div className="bg-[#0d0d12] border border-white/[0.08] rounded-xl p-5 space-y-4 shadow-xl">
            <div className="text-xs font-mono uppercase tracking-[0.16em] text-[#9a9aa6] pb-3 border-b border-white/[0.06] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                <span>Ficha Discográfica</span>
              </div>
              <span className="text-[10px] text-zinc-400 tabular-nums">{playlist.catalog_number || 'TT-01'}</span>
            </div>

            <dl className="space-y-3 text-xs font-mono">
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
                <dt>Pistas Totales</dt>
                <dd className="text-white text-right tabular-nums">{trackCount} {trackCount === 1 ? 'canción' : 'canciones'}</dd>
              </div>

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

              {/* Tags */}
              {playlist.tags && playlist.tags.length > 0 && (
                <div className="pt-3 border-t border-white/[0.06]">
                  <dt className="text-[#70707c] block mb-2 text-[11px]">Etiquetas</dt>
                  <dd className="flex flex-wrap gap-1.5">
                    {playlist.tags.map((tag, i) => (
                      <span
                        key={i}
                        className="text-[10px] uppercase tracking-wider text-zinc-300 bg-[#16161d] border border-white/[0.08] px-2.5 py-0.5 rounded-full"
                      >
                        {tag}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Liner Notes & Memoria Conceptual */}
          {playlist.story && (
            <section className="bg-[#0d0d12] border border-white/[0.08] rounded-xl p-5 space-y-3 shadow-xl">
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
