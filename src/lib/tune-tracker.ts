export interface ListenArtworkIndex {
  bySpotifyId: Map<string, string>;
  byTrackArtist: Map<string, string>;
}

export function normalizeTrackKey(title?: string, artist?: string): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  return `${norm(title || '')}:::${norm(artist || '')}`;
}

export function extractSpotifyIdFromTrack(track: any): string {
  if (track?.spotify_track_id) return String(track.spotify_track_id).trim();
  if (typeof track?.uri === 'string' && track.uri.startsWith('spotify:track:')) {
    return track.uri.replace('spotify:track:', '').trim();
  }
  return '';
}

/**
 * Rango de ciclos en Tune Tracker:
 * - Mitad 1: 1 Ene — 20 May (congelado a partir del 21 May)
 * - Mitad 2: 1 Jun — 20 Nov (congelado a partir del 21 Nov)
 */
export function getCycleEndDateMs(cycleYear?: string | null, cycleHalf?: string | null): number | null {
  const y = parseInt(String(cycleYear || '').trim(), 10);
  const h = String(cycleHalf || '').trim();
  if (Number.isNaN(y) || (h !== '1' && h !== '2')) return null;

  // Fin del día 20 de mayo o 20 de noviembre (con margen horario de América/Lima UTC-5)
  const monthIndex = h === '1' ? 4 : 10; // 0-indexed: 4=Mayo, 10=Noviembre
  return Date.UTC(y, monthIndex, 21, 4, 59, 59);
}

export function isCycleClosed(cycleYear?: string | null, cycleHalf?: string | null, nowMs = Date.now()): boolean {
  const endMs = getCycleEndDateMs(cycleYear, cycleHalf);
  if (endMs === null) return false;
  return nowMs > endMs;
}

export function upgradeSpotifyImageUrl(url?: string | null): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:')) return trimmed;
  return trimmed
    .replace('ab67706c0000da84', 'ab67706c0000bebb')
    .replace('ab67616d00001e02', 'ab67616d0000b273')
    .replace('ab67616d00004851', 'ab67616d0000b273');
}

export function buildListenArtworkIndex(listens: any[] = []): ListenArtworkIndex {
  const bySpotifyId = new Map<string, string>();
  const byTrackArtist = new Map<string, string>();

  for (const row of listens) {
    const rawImg = typeof row?.image_url === 'string' ? row.image_url.trim() : '';
    const img = upgradeSpotifyImageUrl(rawImg);
    if (!img) continue;

    const spId = typeof row?.spotify_track_id === 'string' ? row.spotify_track_id.trim() : '';
    if (spId && !bySpotifyId.has(spId)) {
      bySpotifyId.set(spId, img);
    }

    const key = normalizeTrackKey(row?.track_name, row?.artist_name);
    if (key !== ':::' && !byTrackArtist.has(key)) {
      byTrackArtist.set(key, img);
    }
  }

  return { bySpotifyId, byTrackArtist };
}

export function resolveTrackArtwork(track: any, index: ListenArtworkIndex): string {
  if (track?.is_tba) return '';
  if (typeof track?.cover_url === 'string' && track.cover_url.trim()) {
    return upgradeSpotifyImageUrl(track.cover_url);
  }
  const spId = extractSpotifyIdFromTrack(track);
  if (spId && index.bySpotifyId.has(spId)) {
    return index.bySpotifyId.get(spId)!;
  }
  const key = normalizeTrackKey(track?.name || track?.title, track?.artist);
  if (key !== ':::' && index.byTrackArtist.has(key)) {
    return index.byTrackArtist.get(key)!;
  }
  return '';
}

/**
 * Fusiona un borrador vivo de Tune Tracker (curatorDrafts[draftKey]) con la fila de Molva:
 * - Si el ciclo ya terminó (isCycleClosed), NO actualiza los streams (`plays`/`count`).
 * - Conserva notas, flags (`is_single`, `single_release_date`, `is_featured`, `is_tba`) y pistas manuales de Molva.
 * - Si el lanzamiento está en estado `announced`, las pistas recién aparecidas en Tune Tracker entran como `is_tba: true`
 *   para mantenerse ocultas al público hasta que el curador las revele o marque como Single.
 */
export function mergeDraftIntoCuratorRow(row: any, draft: any): any {
  if (!row || !draft || !Array.isArray(draft.tracks)) return row;

  const molva = row?.settings?.molva || {};
  const trackMetaMap = molva.trackMeta || {};
  const trackNotesMap = molva.trackNotes || {};
  const existingTracks = Array.isArray(row.selected_tracks) ? row.selected_tracks : [];

  const cycleYear = row.cycle_year || draft.year || '';
  const cycleHalf = row.cycle_half || draft.half || '';
  const closed = isCycleClosed(cycleYear, cycleHalf);
  const isAnnounced = molva.status === 'announced';

  const existingById = new Map<string, any>();
  const existingByKey = new Map<string, any>();
  existingTracks.forEach((et: any, idx: number) => {
    const id = et.id || et.uri || `track-${row.id}-${idx + 1}`;
    existingById.set(id, et);
    const spId = extractSpotifyIdFromTrack(et);
    if (spId) existingById.set(spId, et);
    const key = normalizeTrackKey(et.name || et.title, et.artist);
    if (key !== ':::') existingByKey.set(key, et);
  });

  const matchedExistingIds = new Set<string>();

  const mergedDraftTracks = draft.tracks.map((dt: any, idx: number) => {
    const spId = extractSpotifyIdFromTrack(dt);
    const draftId = dt.id || dt.uri || (spId ? `spotify:track:${spId}` : '') || `draft-${draft.cycleKey || 'tt'}-${idx + 1}`;
    const key = normalizeTrackKey(dt.name || dt.title, dt.artist);

    const match =
      existingById.get(draftId) ||
      (spId ? existingById.get(spId) : undefined) ||
      (key !== ':::' ? existingByKey.get(key) : undefined);

    if (match) {
      const mId = match.id || match.uri || draftId;
      matchedExistingIds.add(mId);
      const meta = trackMetaMap[mId] || {};
      const resolvedPlays = closed
        ? (typeof match.plays === 'number' ? match.plays : (match.count ?? 0))
        : (typeof dt.plays === 'number' ? dt.plays : (dt.count ?? match.plays ?? match.count ?? 0));

      return {
        ...match,
        id: mId,
        name: match.name || match.title || dt.name || dt.title,
        title: match.title || match.name || dt.name || dt.title,
        artist: match.artist || dt.artist,
        album: match.album || dt.album || '',
        duration_ms: match.duration_ms || dt.duration_ms,
        plays: resolvedPlays,
        count: resolvedPlays,
        notes: trackNotesMap[mId] ?? match.notes ?? '',
        uri: match.uri || dt.uri || (spId ? `spotify:track:${spId}` : undefined),
        spotify_track_id: match.spotify_track_id || spId,
        cover_url: upgradeSpotifyImageUrl(match.cover_url || dt.cover_url || ''),
        first: dt.first ?? match.first,
        isSurgeOrPeak: Boolean(dt.isSurgeOrPeak ?? match.isSurgeOrPeak),
        isPastYear: Boolean(dt.isPastYear ?? match.isPastYear),
        isFromPastStage: Boolean(dt.isFromPastStage ?? match.isFromPastStage),
        is_single: Boolean(match.is_single ?? meta.is_single),
        single_release_date: match.single_release_date || meta.single_release_date || '',
        is_tba: Boolean(match.is_tba ?? meta.is_tba),
        is_featured: Boolean(match.is_featured ?? meta.is_featured),
      };
    }

    // Pista nueva recién agregada en Tune Tracker
    const resolvedPlays = closed ? 0 : (typeof dt.plays === 'number' ? dt.plays : (dt.count ?? 0));
    return {
      id: draftId,
      name: dt.name || dt.title || 'Pista sin título',
      title: dt.name || dt.title || 'Pista sin título',
      artist: dt.artist || 'Artista desconocido',
      album: dt.album || '',
      duration_ms: dt.duration_ms,
      plays: resolvedPlays,
      count: resolvedPlays,
      notes: '',
      uri: dt.uri || (spId ? `spotify:track:${spId}` : undefined),
      spotify_track_id: spId,
      cover_url: upgradeSpotifyImageUrl(dt.cover_url || ''),
      first: dt.first,
      isSurgeOrPeak: Boolean(dt.isSurgeOrPeak),
      isPastYear: Boolean(dt.isPastYear),
      isFromPastStage: Boolean(dt.isFromPastStage),
      is_single: false,
      single_release_date: '',
      is_tba: isAnnounced,
      is_featured: false,
    };
  });

  // Preservar pistas manuales o TBA añadidas exclusivamente en Molva
  const manualOrExtra = existingTracks.filter((et: any, idx: number) => {
    const id = et.id || et.uri || `track-${row.id}-${idx + 1}`;
    if (matchedExistingIds.has(id)) return false;
    return String(id).startsWith('manual-') || Boolean(et.is_tba);
  });

  const resolvedDraftKey =
    molva.source_draft_key ||
    draft.cycleKey ||
    (cycleYear && cycleHalf ? `${cycleYear}-${cycleHalf}` : '');

  return {
    ...row,
    cycle_year: row.cycle_year || cycleYear || null,
    cycle_half: row.cycle_half || cycleHalf || null,
    target_count: row.target_count || draft.targetCount || mergedDraftTracks.length,
    selected_tracks: [...mergedDraftTracks, ...manualOrExtra],
    settings: {
      ...row.settings,
      molva: {
        ...molva,
        ...(resolvedDraftKey ? { source_draft_key: resolvedDraftKey } : {}),
        draft_synced_at: draft.updatedAt || molva.draft_synced_at || new Date().toISOString(),
      },
    },
  };
}

export function hasDraftSyncDiff(originalRow: any, mergedRow: any): boolean {
  if (!originalRow || !mergedRow || originalRow === mergedRow) return false;

  const origKey = originalRow?.settings?.molva?.source_draft_key || '';
  const nextKey = mergedRow?.settings?.molva?.source_draft_key || '';
  if (origKey !== nextKey) return true;

  const origSync = originalRow?.settings?.molva?.draft_synced_at || '';
  const nextSync = mergedRow?.settings?.molva?.draft_synced_at || '';
  if (nextSync && origSync !== nextSync) return true;

  const origTracks = Array.isArray(originalRow.selected_tracks) ? originalRow.selected_tracks : [];
  const nextTracks = Array.isArray(mergedRow.selected_tracks) ? mergedRow.selected_tracks : [];
  if (origTracks.length !== nextTracks.length) return true;

  for (let i = 0; i < nextTracks.length; i++) {
    const a = origTracks[i];
    const b = nextTracks[i];
    if (!a || !b) return true;
    const aKey = normalizeTrackKey(a.name || a.title, a.artist);
    const bKey = normalizeTrackKey(b.name || b.title, b.artist);
    if (aKey !== bKey) return true;
    const aPlays = typeof a.plays === 'number' ? a.plays : (a.count ?? 0);
    const bPlays = typeof b.plays === 'number' ? b.plays : (b.count ?? 0);
    if (aPlays !== bPlays) return true;
  }

  return false;
}
