import type { Metadata } from 'next';
import { getPlaylistBySlug } from '@/lib/supabase';
import { getDisplayTitle } from '@/lib/format-export';

interface LayoutProps {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: LayoutProps): Promise<Metadata> {
  const { slug } = await params;
  const playlist = await getPlaylistBySlug(slug);

  if (!playlist || playlist.status === 'draft') {
    return {
      title: 'Molva',
      description: 'Archivo sonoro y curaduría discográfica personal.',
    };
  }

  const displayTitle = getDisplayTitle(playlist);
  const isAnnounced = playlist.status === 'announced';
  const revealedCount = (playlist.tracks || []).filter(t => !t.is_tba).length;

  const title = isAnnounced
    ? `${displayTitle} (Próximamente) — Molva`
    : `${displayTitle} — Molva`;

  const description = playlist.description
    || (isAnnounced
      ? `Lanzamiento anunciado en Molva.${playlist.expected_release_label ? ` Previsto: ${playlist.expected_release_label}.` : ''}${revealedCount > 0 ? ` ${revealedCount} pistas reveladas.` : ''}`
      : `Selección curada por @${playlist.creator_username} en Molva.`);

  const ogImage = playlist.cover_url && playlist.cover_url.startsWith('http')
    ? [{ url: playlist.cover_url, alt: displayTitle }]
    : undefined;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'music.playlist',
      ...(ogImage ? { images: ogImage } : {}),
    },
    twitter: {
      card: ogImage ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(ogImage ? { images: ogImage.map(i => i.url) } : {}),
    },
  };
}

export default function PlaylistSlugLayout({ children }: LayoutProps) {
  return children;
}
