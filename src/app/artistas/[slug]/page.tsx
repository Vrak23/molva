'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, Disc3, Mic2, Play } from 'lucide-react';
import { Playlist } from '@/types';
import { getPlaylists } from '@/lib/supabase';
import { buildArtistSummaries, isTrackPlayable } from '@/lib/artists';
import { formatDurationMs, getDisplayTitle } from '@/lib/format-export';
import { PlaylistCard } from '@/components/PlaylistCard';
import { usePlayer } from '@/components/PlayerContext';

export default function ArtistDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { activeTrack, playTrack } = usePlayer();
  const slug = decodeURIComponent((params?.slug as string) || '');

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

  const artist = useMemo(() => {
    const all = buildArtistSummaries(playlists);
    return all.find((a) => a.slug === slug) || null;
  }, [playlists, slug]);

  if (loading) {
    return (
      <div className="py-32 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-white animate-spin mx-auto mb-4" />
        <p className="font-mono text-xs text-[#8c8c96] uppercase tracking-[0.2em]">
          Cargando artista...
        </p>
      </div>
    );
  }

  if (!artist) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => router.push('/artistas')}
          className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#a0a0aa] hover:text-white transition-colors bg-[#0e0e13] rounded-full border border-white/[0.08]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Artistas</span>
        </button>

        <div className="py-20 px-6 text-center border border-dashed border-white/[0.08] rounded-2xl bg-[#0a0a0e] space-y-2">
          <h1 className="font-mono text-sm text-white uppercase tracking-wider">
            Artista no encontrado
          </h1>
          <p className="text-xs text-[#8c8c96]">
            No hay pistas públicas registradas para este artista.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 sm:space-y-10">
      <div>
        <Link
          href="/artistas"
          className="h-9 px-4 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#a0a0aa] hover:text-white transition-colors bg-[#0e0e13] rounded-full border border-white/[0.08] hover:border-white/20"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver a Artistas</span>
        </Link>
      </div>

      {/* Cabecera del Artista */}
      <section className="flex flex-col sm:flex-row items-center sm:items-end gap-6 pb-6 border-b border-white/[0.08] text-center sm:text-left">
        <div className="relative w-28 h-28 sm:w-36 sm:h-36 rounded-full overflow-hidden bg-[#14141a] border-2 border-white/[0.12] shadow-2xl flex-shrink-0 flex items-center justify-center">
          {artist.coverUrl ? (
            <Image
              src={artist.coverUrl}
              alt={artist.name}
              fill
              unoptimized
              sizes="144px"
              className="object-cover"
            />
          ) : (
            <Mic2 className="w-10 h-10 text-[#585866]" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2.5">
          <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-cyan-400">
            Artista en Molva
          </p>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white font-sans leading-none break-words">
            {artist.name}
          </h1>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-3 gap-y-1 text-xs font-mono text-[#9a9aa6] tabular-nums">
            <span>
              {artist.trackCount} {artist.trackCount === 1 ? 'pista' : 'pistas'}
            </span>
            <span className="text-zinc-700">•</span>
            <span>
              {artist.releaseCount} {artist.releaseCount === 1 ? 'lanzamiento' : 'lanzamientos'}
            </span>
            {artist.singlesCount > 0 && (
              <>
                <span className="text-zinc-700">•</span>
                <span className="text-cyan-300">
                  {artist.singlesCount} {artist.singlesCount === 1 ? 'single' : 'singles'}
                </span>
              </>
            )}
            {artist.totalPlays > 0 && (
              <>
                <span className="text-zinc-700">•</span>
                <span className="inline-flex items-center gap-1 text-cyan-400 font-semibold">
                  <Play className="w-3 h-3 fill-cyan-400" aria-hidden="true" />
                  {artist.totalPlays.toLocaleString('es-ES')} streams
                </span>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Canciones */}
      <section className="space-y-4">
        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white font-sans">
          Apariciones en tracklists
        </h2>

        <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
          {artist.entries.map(({ track, playlist, position }, idx) => {
            const playable = isTrackPlayable(track);
            const isPlaying = activeTrack?.id === track.id;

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
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className={`text-sm font-semibold truncate ${
                        isPlaying ? 'text-cyan-300' : 'text-white'
                      }`}
                    >
                      {track.title}
                    </span>
                    {track.is_single && (
                      <span className="hidden xs:inline-flex px-1.5 py-0.5 rounded bg-cyan-400/12 text-[9px] font-mono uppercase tracking-wider text-cyan-300 flex-shrink-0">
                        Single
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#8c8c96] truncate">
                    {track.artist}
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
                  {track.plays !== undefined && track.plays > 0 && (
                    <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0a0a0e] border border-white/[0.08] text-[10px] font-mono text-cyan-300 tabular-nums">
                      <Play className="w-2.5 h-2.5 fill-cyan-400 text-cyan-400" aria-hidden="true" />
                      {track.plays.toLocaleString('es-ES')}
                    </span>
                  )}
                  {track.duration_ms ? (
                    <span className="hidden md:inline font-mono text-xs text-[#7c7c88] tabular-nums">
                      {formatDurationMs(track.duration_ms)}
                    </span>
                  ) : null}
                  <Link
                    href={`/playlist/${playlist.slug}`}
                    aria-label={`Ver lanzamiento ${getDisplayTitle(playlist)}`}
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

      {/* Lanzamientos en los que aparece */}
      {artist.releases.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white font-sans">
            Presente en
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {artist.releases.map((playlist) => (
              <PlaylistCard key={playlist.id} playlist={playlist} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
