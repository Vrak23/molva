import { extractSpotifyIdFromTrack, normalizeTrackKey } from '@/lib/tune-tracker';

export type StreamMatchSource =
  | 'listens'
  | 'history_months'
  | 'tidal_override'
  | 'history_year'
  | 'kept'
  | 'none';

export interface ComputedTrackStream {
  id: string;
  plays: number;
  source: StreamMatchSource;
}

const UNIFIED_HISTORY_URL =
  'https://raw.githubusercontent.com/Vrak23/Tune-Tracker/main/public/data/unified_history.json';

// Límite real donde comienzan los scrobbles diarios en spotitracker_listens (UTC-5)
const LISTENS_START_YMD = '2026-10-16';
const UNIFIED_HISTORY_END_YMD = '2026-12-01';

let cachedUnifiedHistory: { data: any; fetchedAt: number } | null = null;
const HISTORY_CACHE_TTL_MS = 1000 * 60 * 10;

export async function getUnifiedHistoryCached(): Promise<any | null> {
  if (cachedUnifiedHistory && Date.now() - cachedUnifiedHistory.fetchedAt < HISTORY_CACHE_TTL_MS) {
    return cachedUnifiedHistory.data;
  }
  try {
    const res = await fetch(UNIFIED_HISTORY_URL, { cache: 'no-store' });
    if (!res.ok) return cachedUnifiedHistory?.data || null;
    const data = await res.json();
    cachedUnifiedHistory = { data, fetchedAt: Date.now() };
    return data;
  } catch (err) {
    console.warn('No se pudo descargar unified_history.json de Tune Tracker:', err);
    return cachedUnifiedHistory?.data || null;
  }
}

export function getDefaultRangeForPlaylist(opts: {
  releaseType?: string;
  releaseDate?: string;
  cycleYear?: string | null;
  cycleHalf?: string | null;
  title?: string;
}): { range_start: string; range_end: string } | null {
  const type = (opts.releaseType || '').toLowerCase();
  const title = (opts.title || '').toLowerCase();
  const rel = (opts.releaseDate || '').trim();
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(rel);

  // Compilaciones de fin de año (Steps, The Found Lights, o tipo Compilación)
  if (type === 'compilación' || type === 'compilacion' || /steps|found lights/.test(title)) {
    const year = ymdMatch ? ymdMatch[1] : (opts.cycleYear || new Date().getFullYear().toString());
    let endDate = `${year}-12-20`;
    if (/found lights/.test(title)) {
      endDate = `${year}-12-15`;
    } else if (/steps/.test(title)) {
      endDate = `${year}-12-20`;
    } else if (ymdMatch) {
      endDate = `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}`;
    }
    return {
      range_start: `${year}-01-01`,
      range_end: endDate,
    };
  }

  // Semestrales / EP con ciclo
  if (opts.cycleYear && (opts.cycleHalf === '1' || opts.cycleHalf === '2')) {
    const y = parseInt(opts.cycleYear, 10);
    if (!Number.isNaN(y)) {
      if (opts.cycleHalf === '1') {
        return {
          range_start: `${y - 1}-11-21`,
          range_end: `${y}-05-20`,
        };
      }
      return {
        range_start: `${y}-05-21`,
        range_end: `${y}-11-20`,
      };
    }
  }

  // Fallback por fecha de lanzamiento si no hay ciclo
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const month = parseInt(ymdMatch[2], 10);
    if (month <= 5) {
      return { range_start: `${year - 1}-11-21`, range_end: `${year}-05-20` };
    }
    if (month <= 11) {
      return { range_start: `${year}-05-21`, range_end: `${year}-11-20` };
    }
    return { range_start: `${year}-12-01`, range_end: `${ymdMatch[1]}-${ymdMatch[2]}-${ymdMatch[3]}` };
  }

  return null;
}

export function formatRangePeriodLabel(rangeStart?: string, rangeEnd?: string): string {
  if (!rangeStart || !rangeEnd) return '';
  const m1 = /^(\d{4})-(\d{2})-(\d{2})/.exec(rangeStart);
  const m2 = /^(\d{4})-(\d{2})-(\d{2})/.exec(rangeEnd);
  if (!m1 || !m2) return '';

  const monthsShort = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const y1 = m1[1];
  const mo1 = monthsShort[parseInt(m1[2], 10) - 1] || m1[2];
  const d1 = parseInt(m1[3], 10);

  const y2 = m2[1];
  const mo2 = monthsShort[parseInt(m2[2], 10) - 1] || m2[2];
  const d2 = parseInt(m2[3], 10);

  if (y1 === y2) {
    return `${d1} ${mo1} — ${d2} ${mo2} ${y2}`;
  }
  return `${d1} ${mo1} ${y1} — ${d2} ${mo2} ${y2}`;
}

function getMonthKeysInRange(startYmd: string, endYmd: string): string[] {
  const s = /^(\d{4})-(\d{2})-(\d{2})/.exec(startYmd);
  const e = /^(\d{4})-(\d{2})-(\d{2})/.exec(endYmd);
  if (!s || !e) return [];

  let y = parseInt(s[1], 10);
  let m = parseInt(s[2], 10);
  const endY = parseInt(e[1], 10);
  const endM = parseInt(e[2], 10);

  const out: string[] = [];
  let guard = 0;
  while ((y < endY || (y === endY && m <= endM)) && guard < 120) {
    out.push(`${y}-${String(m).padStart(2, '0')}`);
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
    guard++;
  }
  return out;
}

function primaryArtist(artist?: string): string {
  if (!artist) return '';
  return artist.split(',')[0].replace(/\u00a0/g, ' ').trim();
}

function cleanFeatTitle(title?: string): string {
  if (!title) return '';
  return title
    .replace(/\s*[\(\[]\s*(feat\.|ft\.|with)[^)\]]*[\)\]]/gi, '')
    .replace(/\s*-\s*((?:19|20)\d{2}\s*(?:mix\s*)?remaster(?:ed)?|remaster(?:ed)?(?:\s*(?:19|20)\d{2})?|remix|radio edit)/gi, '')
    .trim();
}

function lookupTrackEntry(mapByUri: Map<string, any>, mapByKey: Map<string, any>, mapByTitleOnly: Map<string, any[]>, track: any): any | null {
  const spId = extractSpotifyIdFromTrack(track);
  const uri = track?.uri || (spId ? `spotify:track:${spId}` : '');
  if (uri && mapByUri.has(uri)) return mapByUri.get(uri);

  const title = track?.title || track?.name || '';
  const artist = track?.artist || '';
  const k1 = normalizeTrackKey(title, artist);
  if (k1 !== ':::' && mapByKey.has(k1)) return mapByKey.get(k1);

  const pArtist = primaryArtist(artist);
  const k2 = normalizeTrackKey(title, pArtist);
  if (k2 !== ':::' && mapByKey.has(k2)) return mapByKey.get(k2);

  const cTitle = cleanFeatTitle(title);
  const k3 = normalizeTrackKey(cTitle, pArtist);
  if (k3 !== ':::' && mapByKey.has(k3)) return mapByKey.get(k3);

  const k4 = normalizeTrackKey(cTitle, artist);
  if (k4 !== ':::' && mapByKey.has(k4)) return mapByKey.get(k4);

  // Coincidencia parcial segura si el título exacto coincide y el artista comparte raíz
  const normTitle = normalizeTrackKey(cTitle, '');
  const normArt = normalizeTrackKey('', pArtist).replace(':::', '');
  if (normTitle !== ':::' && normArt) {
    const candidates = mapByTitleOnly.get(normTitle) || [];
    const found = candidates.find(c => {
      const cArt = normalizeTrackKey('', c.artist).replace(':::', '');
      return cArt && (cArt.includes(normArt) || normArt.includes(cArt));
    });
    if (found) return found;
  }

  return null;
}

export function computeStreamsForTracks(opts: {
  tracks: any[];
  rangeStart: string;
  rangeEnd: string;
  unifiedHistory: any | null;
  listensInRange: any[];
  streamOverridesTracks?: Record<string, any>;
  allowYearFallback?: boolean;
}): ComputedTrackStream[] {
  const {
    tracks,
    rangeStart,
    rangeEnd,
    unifiedHistory,
    listensInRange,
    streamOverridesTracks = {},
    allowYearFallback = true,
  } = opts;

  // 1. Indexar spotitracker_listens dentro del rango exacto [rangeStart, rangeEnd]
  const listensCountBySpId = new Map<string, number>();
  const listensCountByKey = new Map<string, number>();

  for (const row of listensInRange) {
    const spId = typeof row?.spotify_track_id === 'string' ? row.spotify_track_id.trim() : '';
    if (spId) {
      listensCountBySpId.set(spId, (listensCountBySpId.get(spId) || 0) + 1);
    }
    const k1 = normalizeTrackKey(row?.track_name, row?.artist_name);
    if (k1 !== ':::') {
      listensCountByKey.set(k1, (listensCountByKey.get(k1) || 0) + 1);
    }
    const pArt = primaryArtist(row?.artist_name);
    const k2 = normalizeTrackKey(row?.track_name, pArt);
    if (k2 !== ':::' && k2 !== k1) {
      listensCountByKey.set(k2, (listensCountByKey.get(k2) || 0) + 1);
    }
    const cTitle = cleanFeatTitle(row?.track_name);
    const k3 = normalizeTrackKey(cTitle, pArt);
    if (k3 !== ':::' && k3 !== k1 && k3 !== k2) {
      listensCountByKey.set(k3, (listensCountByKey.get(k3) || 0) + 1);
    }
  }

  // 2. Indexar unified_history.tracksLookup
  const histByUri = new Map<string, any>();
  const histByKey = new Map<string, any>();
  const histByTitleOnly = new Map<string, any[]>();

  if (unifiedHistory?.tracksLookup) {
    for (const val of Object.values<any>(unifiedHistory.tracksLookup)) {
      if (!val) continue;
      if (val.uri) histByUri.set(val.uri, val);
      const k = normalizeTrackKey(val.name, val.artist);
      if (k !== ':::') histByKey.set(k, val);
      const kClean = normalizeTrackKey(cleanFeatTitle(val.name), primaryArtist(val.artist));
      if (kClean !== ':::' && !histByKey.has(kClean)) histByKey.set(kClean, val);

      const tNorm = normalizeTrackKey(cleanFeatTitle(val.name), '');
      if (tNorm !== ':::') {
        const list = histByTitleOnly.get(tNorm) || [];
        list.push(val);
        histByTitleOnly.set(tNorm, list);
      }
    }
  }

  // 3. Indexar streamOverrides.tracks
  const ovByKey = new Map<string, any>();
  for (const [k, v] of Object.entries<any>(streamOverridesTracks)) {
    ovByKey.set(k, v);
    if (v?.name && v?.artist) {
      ovByKey.set(normalizeTrackKey(v.name, v.artist), v);
      ovByKey.set(normalizeTrackKey(cleanFeatTitle(v.name), primaryArtist(v.artist)), v);
    }
  }

  // Meses del rango para unified_history (excluyendo 2026-12 si ya se usa spotitracker_listens para dic 2026)
  const usePureListens = rangeStart >= LISTENS_START_YMD;
  const usesListensPart = rangeEnd >= LISTENS_START_YMD;
  const historyEnd = rangeEnd > UNIFIED_HISTORY_END_YMD ? UNIFIED_HISTORY_END_YMD : rangeEnd;
  const monthKeys = usePureListens
    ? []
    : getMonthKeysInRange(rangeStart, usesListensPart ? '2026-09-30' : historyEnd);

  // Solo aplicar fallback de Era Tidal / acumulado anual si el rango toca el hueco Tidal (Ago 2025 – Jul 2026)
  const overlapsTidalGap = rangeStart <= '2026-07-31' && rangeEnd >= '2025-08-16';
  const canUseFallback = allowYearFallback && overlapsTidalGap;

  // Año objetivo para fallback (ej. 2025 en Era Tidal)
  const endYearMatch = /^(\d{4})/.exec(rangeEnd);
  const targetYear = endYearMatch ? endYearMatch[1] : '';

  return tracks.map((t: any, idx: number) => {
    const id = t.id || t.uri || `track-${idx + 1}`;
    if (t.is_tba) {
      return { id, plays: 0, source: 'none' };
    }

    const spId = extractSpotifyIdFromTrack(t);
    const title = t.title || t.name || '';
    const artist = t.artist || '';
    const pArt = primaryArtist(artist);
    const cTitle = cleanFeatTitle(title);

    // Conteo exacto en spotitracker_listens (desde 2026-10-16)
    let listensPlays = 0;
    if (usesListensPart) {
      listensPlays =
        (spId ? listensCountBySpId.get(spId) : undefined) ??
        listensCountByKey.get(normalizeTrackKey(title, artist)) ??
        listensCountByKey.get(normalizeTrackKey(title, pArt)) ??
        listensCountByKey.get(normalizeTrackKey(cTitle, pArt)) ??
        0;
    }

    // Conteo en meses de unified_history
    let histEntry = !usePureListens
      ? lookupTrackEntry(histByUri, histByKey, histByTitleOnly, t)
      : null;

    const sumMonthsForEntry = (entry: any) => {
      if (!entry?.months || monthKeys.length === 0) return 0;
      let total = 0;
      for (const mk of monthKeys) {
        if (entry.months[mk]) total += entry.months[mk];
      }
      return total;
    };

    let histMonthPlays = sumMonthsForEntry(histEntry);

    // Si el URI exacto (ej. Remaster) no tiene reproducciones en esos meses, buscar la edición estándar equivalente
    if (!usePureListens && monthKeys.length > 0 && histMonthPlays === 0) {
      const normTitle = normalizeTrackKey(cTitle, '');
      const normArt = normalizeTrackKey('', pArt).replace(':::', '');
      if (normTitle !== ':::' && normArt) {
        const candidates = histByTitleOnly.get(normTitle) || [];
        let bestEntry = histEntry;
        let bestPlays = 0;
        for (const cand of candidates) {
          const cArt = normalizeTrackKey('', cand.artist).replace(':::', '');
          if (cArt && (cArt.includes(normArt) || normArt.includes(cArt))) {
            const p = sumMonthsForEntry(cand);
            if (p > bestPlays) {
              bestPlays = p;
              bestEntry = cand;
            }
          }
        }
        if (bestPlays > 0) {
          histEntry = bestEntry;
          histMonthPlays = bestPlays;
        }
      }
    }

    if (histEntry?.months && monthKeys.length > 0) {
      // Si el rango cruza 2026-10-16 desde antes de octubre, evitar doble conteo con oct/nov
      if (usesListensPart && rangeStart < '2026-10-16' && rangeEnd >= '2026-10-01') {
        const histOctNov = (histEntry.months['2026-10'] || 0) + (rangeEnd >= '2026-11-01' ? (histEntry.months['2026-11'] || 0) : 0);
        if (rangeEnd <= '2026-11-30') {
          const combined = histMonthPlays + Math.max(histOctNov, listensPlays);
          return {
            id,
            plays: combined,
            source: histMonthPlays > 0 ? 'history_months' : (listensPlays > 0 ? 'listens' : 'none'),
          };
        }
      }
    }

    const directSum = histMonthPlays + listensPlays;
    if (directSum > 0) {
      return {
        id,
        plays: directSum,
        source: listensPlays > 0 && histMonthPlays === 0 ? 'listens' : 'history_months',
      };
    }

    // Fallback para Era Tidal (Ago 2025 – Jul 2026)
    if (canUseFallback && targetYear) {
      const ovEntry =
        ovByKey.get(normalizeTrackKey(title, artist)) ||
        ovByKey.get(normalizeTrackKey(title, pArt)) ||
        ovByKey.get(normalizeTrackKey(cTitle, pArt)) ||
        null;

      if (ovEntry) {
        const yrOv = ovEntry.years?.[targetYear];
        const ovVal = typeof yrOv === 'number' ? yrOv : 0;
        if (ovVal > 0) {
          return { id, plays: ovVal, source: 'tidal_override' };
        }
      }

      const histForFallback = histEntry || lookupTrackEntry(histByUri, histByKey, histByTitleOnly, t);
      if (histForFallback?.years?.[targetYear] > 0) {
        return {
          id,
          plays: histForFallback.years[targetYear],
          source: 'history_year',
        };
      }
    }

    if (!unifiedHistory && listensInRange.length === 0 && typeof t.plays === 'number' && t.plays > 0) {
      return {
        id,
        plays: t.plays,
        source: 'kept',
      };
    }

    return {
      id,
      plays: 0,
      source: 'none',
    };
  });
}
