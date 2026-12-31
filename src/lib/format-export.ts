import { Playlist, Track } from '@/types';

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatDurationMs(ms?: number): string {
  if (!ms || ms <= 0) return '';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function parseDurationToMs(input: string): number | undefined {
  const trimmed = input.trim();
  if (!trimmed) return undefined;
  if (/^\d+$/.test(trimmed)) {
    const secs = parseInt(trimmed, 10);
    return secs > 0 ? secs * 1000 : undefined;
  }
  const match = /^(\d+):(\d{1,2})$/.exec(trimmed);
  if (!match) return undefined;
  const mins = parseInt(match[1], 10);
  const secs = parseInt(match[2], 10);
  if (secs >= 60) return undefined;
  return (mins * 60 + secs) * 1000;
}

export function exportCatalogJson(playlists: Playlist[]) {
  const date = new Date().toISOString().split('T')[0];
  downloadFile(
    JSON.stringify({ exported_at: new Date().toISOString(), count: playlists.length, playlists }, null, 2),
    `molva-backup-${date}.json`,
    'application/json;charset=utf-8'
  );
}

export function exportPlaylistJson(playlist: Playlist) {
  downloadFile(
    JSON.stringify(playlist, null, 2),
    `${playlist.slug || playlist.id}.json`,
    'application/json;charset=utf-8'
  );
}

export function exportPlaylistCsv(playlist: Playlist) {
  const header = ['Posición', 'Título', 'Artista', 'Álbum', 'Duración', 'Streams', 'Single', 'Destacada', 'TBA', 'Nota'];
  const rows = (playlist.tracks || []).map((t: Track, idx: number) => [
    idx + 1,
    t.is_tba ? (t.title || 'Por anunciar') : t.title,
    t.is_tba ? '' : t.artist,
    t.album || '',
    formatDurationMs(t.duration_ms),
    t.plays ?? '',
    t.is_single ? 'Sí' : 'No',
    t.is_featured ? 'Sí' : 'No',
    t.is_tba ? 'Sí' : 'No',
    t.notes || '',
  ]);
  const csv = [header, ...rows].map(r => r.map(escapeCsvCell).join(',')).join('\n');
  downloadFile(`\uFEFF${csv}`, `${playlist.slug || playlist.id}.csv`, 'text/csv;charset=utf-8');
}

export function exportPlaylistTxt(playlist: Playlist) {
  const lines = [
    `${playlist.title} (${playlist.release_type || 'Semestral'})`,
    playlist.catalog_number ? `Catálogo: ${playlist.catalog_number}` : '',
    playlist.expected_release_label ? `Lanzamiento: ${playlist.expected_release_label}` : `Fecha: ${playlist.release_date}`,
    '',
    ...(playlist.tracks || []).map((t, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      if (t.is_tba) return `${num}. [Por anunciar]`;
      const tags: string[] = [];
      if (t.is_single) tags.push('SINGLE');
      if (t.is_featured) tags.push('DESTACADA');
      const suffix = tags.length > 0 ? ` [${tags.join(', ')}]` : '';
      return `${num}. ${t.artist} - ${t.title}${suffix}`;
    }),
  ].filter((line, idx, arr) => line !== '' || arr[idx - 1] !== '');

  downloadFile(lines.join('\n'), `${playlist.slug || playlist.id}.txt`, 'text/plain;charset=utf-8');
}

export function formatLocalDateEs(dateStr?: string, fallbackIso?: string, style: 'short' | 'long' = 'short'): string {
  const source = dateStr || fallbackIso;
  if (!source) return '';
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(source);
  const date = ymdMatch
    ? new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]))
    : new Date(source);
  if (Number.isNaN(date.getTime())) return '';

  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
  });
}

export function getDisplayTitle(playlist: Playlist): string {
  if (playlist.status === 'announced' && (playlist.hide_title_tba || !playlist.title?.trim())) {
    return 'Próximo Lanzamiento';
  }
  return playlist.title || 'Sin título';
}

export function formatFirstPlayedEs(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es-ES', {
    month: 'short',
    year: 'numeric',
  });
}
