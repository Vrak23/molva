'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Disc3, Play } from 'lucide-react';
import { Playlist } from '@/types';
import { getPlaylists } from '@/lib/supabase';
import { AmbientGlow } from '@/components/AmbientGlow';
import { PlaylistArtwork } from '@/components/PlaylistArtwork';
import { PlaylistCard } from '@/components/PlaylistCard';
import { formatDurationMs, formatLocalDateEs, getDisplayTitle } from '@/lib/format-export';
import { artistSlug, isTrackPlayable, splitArtists } from '@/lib/artists';
import { usePlayer } from '@/components/PlayerContext';

const AUTO_ROTATE_MS = 6500;
const MAX_SINGLES = 5;

export default function HomePage() {
  const { activeTrack, playTrack } = usePlayer();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const trackRef = useRef<HTMLDivElement>(null);
  const rafIdRef = useRef<number | null>(null);
  const settleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const settledIndexRef = useRef(0);
  const pendingTargetRef = useRef<number | null>(null);
  const userInitiatedRef = useRef(false);

  useEffect(() => {
    async function load() {
      try {
        const data = await getPlaylists();
        setPlaylists(data.filter(p => p.status !== 'draft'));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Carrusel Hero: Slide 1 = último Semestral publicado, Slide 2 = próximo Semestral anunciado
  const heroSlides = useMemo<Playlist[]>(() => {
    const byDateDesc = (a: Playlist, b: Playlist) => {
      const dateA = new Date(a.release_date || a.created_at).getTime();
      const dateB = new Date(b.release_date || b.created_at).getTime();
      return dateB - dateA;
    };

    const semestrales = playlists.filter(p => (p.release_type || 'Semestral') === 'Semestral');
    const latestPublished = semestrales
      .filter(p => (p.status || 'published') === 'published')
      .sort(byDateDesc)[0];
    const upcomingAnnounced = semestrales
      .filter(p => p.status === 'announced')
      .sort(byDateDesc)[0];

    return [latestPublished, upcomingAnnounced].filter((p): p is Playlist => Boolean(p));
  }, [playlists]);

  // Asegura que activeIndex esté dentro de rango si cambian los slides
  useEffect(() => {
    if (activeIndex >= heroSlides.length) {
      setActiveIndex(0);
      settledIndexRef.current = 0;
    }
  }, [activeIndex, heroSlides.length]);

  const activePlaylist = heroSlides[activeIndex] || heroSlides[0] || null;
  const hasCarousel = heroSlides.length > 1;

  // Singles destacados del slide Semestral activo (oculto si no tiene)
  const featuredSingles = useMemo(() => {
    if (!activePlaylist) return [];
    return (activePlaylist.tracks || [])
      .map((track, idx) => ({ track, position: idx + 1 }))
      .filter(({ track }) => !track.is_tba && Boolean(track.is_single));
  }, [activePlaylist]);

  const visibleSingles = featuredSingles.slice(0, MAX_SINGLES);

  // Últimos lanzamientos (published y announced, excluyendo los mostrados en el Hero)
  const latestReleases = useMemo(() => {
    const heroIds = new Set(heroSlides.map(p => p.id));
    return playlists
      .filter(p => !heroIds.has(p.id))
      .sort((a, b) => {
        const annA = a.status === 'announced' ? 1 : 0;
        const annB = b.status === 'announced' ? 1 : 0;
        if (annA !== annB) return annB - annA;
        const dateA = new Date(a.release_date || a.created_at).getTime();
        const dateB = new Date(b.release_date || b.created_at).getTime();
        return dateB - dateA;
      })
      .slice(0, 4);
  }, [playlists, heroSlides]);

  const scrollToSlide = useCallback(
    (index: number, { fromUser = false }: { fromUser?: boolean } = {}) => {
      const track = trackRef.current;
      if (!track || index < 0 || index >= heroSlides.length) return;

      pendingTargetRef.current = index;
      userInitiatedRef.current = fromUser;
      setActiveIndex(index);

      track.scrollTo({
        left: index * track.clientWidth,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    },
    [heroSlides.length, prefersReducedMotion]
  );

  // Sincronización con scroll nativo (swipe / trackpad) y anuncio accesible al asentarse
  useEffect(() => {
    const track = trackRef.current;
    if (!track || heroSlides.length <= 1) return;

    const computeNearest = () => {
      const width = track.clientWidth || 1;
      const idx = Math.round(track.scrollLeft / width);
      return Math.max(0, Math.min(heroSlides.length - 1, idx));
    };

    const onScrollSettled = () => {
      const idx = computeNearest();
      const pending = pendingTargetRef.current;

      if (pending !== null && idx !== pending) {
        return;
      }

      pendingTargetRef.current = null;
      const prevSettled = settledIndexRef.current;
      settledIndexRef.current = idx;
      setActiveIndex(idx);

      if (idx !== prevSettled && userInitiatedRef.current) {
        const slideTitle = getDisplayTitle(heroSlides[idx]);
        setStatusMessage(`Slide ${idx + 1} de ${heroSlides.length}: ${slideTitle}`);
      }
      userInitiatedRef.current = false;
    };

    const supportsScrollEnd = 'onscrollend' in window;

    const onScroll = () => {
      if (pendingTargetRef.current === null && rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(() => {
          rafIdRef.current = null;
          const idx = computeNearest();
          setActiveIndex((prev) => (prev === idx ? prev : idx));
        });
      }

      if (!supportsScrollEnd) {
        if (settleTimerRef.current) clearTimeout(settleTimerRef.current);
        settleTimerRef.current = setTimeout(onScrollSettled, 120);
      }
    };

    const onPointerDown = () => {
      userInitiatedRef.current = true;
      pendingTargetRef.current = null;
    };

    track.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('pointerdown', onPointerDown, { passive: true });
    if (supportsScrollEnd) {
      track.addEventListener('scrollend', onScrollSettled);
    }

    return () => {
      track.removeEventListener('scroll', onScroll);
      track.removeEventListener('pointerdown', onPointerDown);
      if (supportsScrollEnd) {
        track.removeEventListener('scrollend', onScrollSettled);
      }
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (settleTimerRef.current) {
        clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, [heroSlides]);

  // Cambio automático entre el Semestral publicado y el anunciado
  useEffect(() => {
    if (!hasCarousel || isPaused || prefersReducedMotion) return;

    const timer = setInterval(() => {
      if (document.hidden) return;
      const nextIdx = (activeIndex + 1) % heroSlides.length;
      scrollToSlide(nextIdx, { fromUser: false });
    }, AUTO_ROTATE_MS);

    return () => clearInterval(timer);
  }, [hasCarousel, isPaused, prefersReducedMotion, activeIndex, heroSlides.length, scrollToSlide]);

  if (loading) {
    return (
      <div className="space-y-10 sm:space-y-12">
        <div className="rounded-2xl bg-[#0d0d12] border border-white/[0.08] p-5 sm:p-8 lg:p-10 animate-pulse">
          <div className="flex flex-col md:flex-row items-center gap-6 lg:gap-10">
            <div className="w-48 h-48 sm:w-60 sm:h-60 lg:w-72 lg:h-72 rounded-xl bg-white/[0.04] flex-shrink-0" />
            <div className="flex-1 w-full space-y-4">
              <div className="h-5 w-28 rounded-full bg-white/[0.06] mx-auto md:mx-0" />
              <div className="h-10 w-3/4 rounded-lg bg-white/[0.08] mx-auto md:mx-0" />
              <div className="h-4 w-full max-w-md rounded bg-white/[0.05] mx-auto md:mx-0" />
              <div className="h-10 w-40 rounded-full bg-white/[0.08] mx-auto md:mx-0" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="rounded-xl overflow-hidden bg-[#0e0e13] border border-white/[0.06] animate-pulse">
              <div className="aspect-square w-full bg-white/[0.03]" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-1/2 rounded bg-white/[0.06]" />
                <div className="h-4 w-3/4 rounded bg-white/[0.08]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (playlists.length === 0) {
    return (
      <section className="py-24 px-6 text-center border border-dashed border-white/[0.08] rounded-2xl bg-[#0a0a0e] space-y-4">
        <div className="w-12 h-12 rounded-full border border-white/[0.12] flex items-center justify-center mx-auto text-zinc-500 bg-black">
          <Disc3 className="w-5 h-5 text-cyan-400/75" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-mono text-sm text-zinc-200 uppercase tracking-wider font-semibold">
            Aún no hay lanzamientos publicados
          </h1>
          <p className="text-xs text-[#8c8c96] max-w-sm mx-auto font-sans leading-relaxed">
            Publica una selección desde el Estudio para que aparezca en Inicio.
          </p>
        </div>
      </section>
    );
  }

  return (
    <div className="relative space-y-10 sm:space-y-14">
      {activePlaylist && (
        <AmbientGlow
          color={activePlaylist.status === 'announced' ? '#00f0ff' : activePlaylist.dominant_color}
          imageUrl={activePlaylist.cover_url}
          opacity={activePlaylist.status === 'announced' ? 0.16 : 0.24}
        />
      )}

      {/* 1. Hero Semestral (carrusel de hasta 2 slides: publicado + anunciado) */}
      {activePlaylist && (
        <section
          aria-roledescription={hasCarousel ? 'carousel' : undefined}
          aria-label={hasCarousel ? 'Lanzamientos semestrales destacados' : 'Lanzamiento semestral actual'}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onFocusCapture={() => setIsPaused(true)}
          onBlurCapture={() => setIsPaused(false)}
          className="space-y-4"
        >
          <div
            ref={trackRef}
            tabIndex={hasCarousel ? 0 : undefined}
            role={hasCarousel ? 'group' : undefined}
            aria-label={hasCarousel ? 'Slides semestrales' : undefined}
            className="molva-hero-track rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/60"
          >
            {heroSlides.map((playlist, idx) => {
              const isAnnounced = playlist.status === 'announced';
              const displayTitle = getDisplayTitle(playlist);
              const dateLabel = isAnnounced && playlist.expected_release_label
                ? playlist.expected_release_label
                : formatLocalDateEs(playlist.release_date, playlist.created_at, 'long');
              const description =
                playlist.description?.trim() ||
                (isAnnounced
                  ? 'Próximo lanzamiento semestral en preparación.'
                  : 'Selección semestral curada en Tune Tracker.');

              return (
                <article
                  key={playlist.id}
                  role={hasCarousel ? 'group' : undefined}
                  aria-roledescription={hasCarousel ? 'slide' : undefined}
                  aria-label={hasCarousel ? `${idx + 1} de ${heroSlides.length}: ${displayTitle}` : undefined}
                  className={`molva-hero-slide relative rounded-2xl overflow-hidden bg-[#0b0b10]/90 border backdrop-blur-sm ${
                    isAnnounced ? 'border-cyan-400/25' : 'border-white/[0.08]'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background: isAnnounced
                        ? 'radial-gradient(circle at 18% 50%, rgba(0,240,255,0.14) 0%, transparent 58%)'
                        : `radial-gradient(circle at 18% 50%, ${playlist.dominant_color || 'rgba(255,255,255,0.08)'}30 0%, transparent 58%)`,
                    }}
                  />

                  <div className="relative z-10 flex flex-col md:flex-row items-center md:items-end gap-6 sm:gap-8 lg:gap-11 p-5 sm:p-8 lg:p-10">
                    {/* Portada grande */}
                    <Link
                      href={`/playlist/${playlist.slug}`}
                      className={`group relative w-48 h-48 sm:w-56 sm:h-56 lg:w-64 lg:h-64 rounded-xl overflow-hidden bg-[#121218] border shadow-[0_20px_50px_rgba(0,0,0,0.75)] flex-shrink-0 block ${
                        isAnnounced ? 'border-cyan-400/35' : 'border-white/[0.12]'
                      }`}
                    >
                      <PlaylistArtwork
                        playlist={playlist}
                        priority={idx === 0}
                        sizes="(max-width: 640px) 192px, (max-width: 1024px) 224px, 256px"
                      />
                    </Link>

                    {/* Contenido minimalista */}
                    <div className="min-w-0 flex-1 space-y-3.5 text-center md:text-left pb-0.5">
                      <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-[10px] font-mono uppercase tracking-[0.18em]">
                        {isAnnounced ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-400/15 border border-cyan-400/35 text-cyan-300 font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" aria-hidden="true" />
                            Próximamente
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.08] border border-white/[0.12] text-zinc-100 font-semibold">
                            Semestral
                          </span>
                        )}
                        {dateLabel && (
                          <span className="text-[#8c8c96] tracking-[0.12em]">
                            {dateLabel}
                          </span>
                        )}
                      </div>

                      <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-white font-sans leading-[1.06] break-words">
                        {displayTitle}
                      </h1>

                      <p className="text-sm sm:text-[15px] text-[#a0a0ac] font-sans leading-relaxed max-w-xl mx-auto md:mx-0 line-clamp-3">
                        {description}
                      </p>

                      <div className="pt-1.5">
                        <Link
                          href={`/playlist/${playlist.slug}`}
                          className={`h-11 px-6 rounded-full inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.14em] font-semibold transition-colors ${
                            isAnnounced
                              ? 'bg-cyan-400 text-black hover:bg-cyan-300 shadow-[0_0_24px_rgba(0,240,255,0.2)]'
                              : 'bg-white text-black hover:bg-zinc-200 shadow-[0_8px_24px_rgba(0,0,0,0.45)]'
                          }`}
                        >
                          <Play className="w-3.5 h-3.5 fill-black" aria-hidden="true" />
                          <span>{isAnnounced ? 'Ver adelanto' : 'Ver lanzamiento'}</span>
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <p className="sr-only" role="status" aria-live="polite">
            {statusMessage}
          </p>

          {/* Indicadores de puntos (sin flechas) solo si hay 2 slides */}
          {hasCarousel && (
            <nav
              aria-label="Seleccionar lanzamiento semestral"
              className="flex items-center justify-center gap-1"
            >
              {heroSlides.map((playlist, idx) => {
                const isActive = idx === activeIndex;
                const slideKind = playlist.status === 'announced' ? 'próximo semestral anunciado' : 'último semestral publicado';
                return (
                  <button
                    key={playlist.id}
                    type="button"
                    onClick={() => scrollToSlide(idx, { fromUser: true })}
                    aria-current={isActive ? 'true' : undefined}
                    aria-label={`Mostrar ${slideKind}: ${getDisplayTitle(playlist)}`}
                    className="min-w-[28px] min-h-[28px] flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/70"
                  >
                    <span
                      aria-hidden="true"
                      className={`block h-2 rounded-full transition-all duration-300 ${
                        isActive
                          ? playlist.status === 'announced'
                            ? 'w-7 bg-cyan-400 shadow-[0_0_10px_rgba(0,240,255,0.6)]'
                            : 'w-7 bg-white'
                          : 'w-2 bg-white/30 hover:bg-white/55'
                      }`}
                    />
                  </button>
                );
              })}
            </nav>
          )}
        </section>
      )}

      {/* 2. Singles destacados (dinámico según el slide activo del Hero) */}
      {activePlaylist && visibleSingles.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/[0.08]">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white font-sans">
                Singles destacados
              </h2>
              <p className="text-xs font-mono text-[#7c7c88] truncate">
                {getDisplayTitle(activePlaylist)}
              </p>
            </div>

            <Link
              href={`/playlist/${activePlaylist.slug}`}
              className="text-xs font-mono uppercase tracking-wider text-[#9a9aa6] hover:text-cyan-300 transition-colors inline-flex items-center gap-1 flex-shrink-0 whitespace-nowrap"
            >
              <span>{featuredSingles.length > MAX_SINGLES ? `Ver todos (${featuredSingles.length})` : 'Ver álbum'}</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
            {visibleSingles.map(({ track, position }) => {
              const playable = isTrackPlayable(track);
              const isPlaying = activeTrack?.id === track.id;
              const artists = splitArtists(track.artist);

              return (
                <div
                  key={`${activePlaylist.id}-${track.id}-${position}`}
                  className={`tidal-track-row group flex items-center gap-3.5 px-2 sm:px-3 py-2.5 rounded-lg ${
                    isPlaying ? 'bg-cyan-400/[0.08]' : ''
                  }`}
                >
                  {playable ? (
                    <button
                      type="button"
                      onClick={() =>
                        playTrack(track, {
                          playlistSlug: activePlaylist.slug,
                          playlistTitle: getDisplayTitle(activePlaylist),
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
                    <span className="font-mono text-xs text-[#6e6e7a] w-7 text-right tabular-nums flex-shrink-0">
                      {String(position).padStart(2, '0')}
                    </span>
                  )}

                  <div className="relative w-10 h-10 rounded-md overflow-hidden bg-[#14141a] border border-white/[0.08] flex-shrink-0">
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
                      <div className="w-full h-full flex items-center justify-center">
                        <Disc3 className="w-4 h-4 text-[#50505c]" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <Link
                        href={`/playlist/${activePlaylist.slug}`}
                        className={`text-sm font-semibold truncate transition-colors ${
                          isPlaying ? 'text-cyan-300' : 'text-white hover:text-cyan-300'
                        }`}
                      >
                        {track.title}
                      </Link>
                      <span className="hidden xs:inline-flex px-1.5 py-0.5 rounded bg-cyan-400/12 text-[9px] font-mono uppercase tracking-wider text-cyan-300 flex-shrink-0">
                        Single
                      </span>
                    </div>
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
                      {track.album ? (
                        <>
                          <span className="text-zinc-700 mx-1.5">•</span>
                          <span className="text-[#72727e]">{track.album}</span>
                        </>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 flex-shrink-0">
                    {track.duration_ms ? (
                      <span className="hidden sm:inline font-mono text-xs text-[#7c7c88] tabular-nums">
                        {formatDurationMs(track.duration_ms)}
                      </span>
                    ) : null}
                    <Link
                      href={`/playlist/${activePlaylist.slug}`}
                      aria-label={`Ver ${getDisplayTitle(activePlaylist)}`}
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
      )}

      {/* 3. Últimos lanzamientos (1 fila de hasta 4 tarjetas, excluyendo el Hero) */}
      {latestReleases.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/[0.08]">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white font-sans">
              Últimos lanzamientos
            </h2>

            <Link
              href="/lanzamientos"
              className="text-xs font-mono uppercase tracking-wider text-[#9a9aa6] hover:text-cyan-300 transition-colors inline-flex items-center gap-1 flex-shrink-0 whitespace-nowrap"
            >
              <span>Ver todos</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {latestReleases.map((playlist) => (
              <PlaylistCard key={playlist.id} playlist={playlist} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
