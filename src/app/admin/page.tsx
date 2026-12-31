'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Playlist, Track, UserProfile, ReleaseType, ReleaseStatus } from '@/types';
import { getPlaylists, savePlaylist, deletePlaylist, getUserProfile, slugify } from '@/lib/supabase';
import { extractDominantColor } from '@/lib/color-extract';
import { compressImage } from '@/lib/image-compress';
import {
  exportCatalogJson,
  exportPlaylistCsv,
  exportPlaylistJson,
  exportPlaylistTxt,
} from '@/lib/format-export';
import { AdminTrackEditor } from '@/components/AdminTrackEditor';
import { SpotifyDiffModal, SpotifyDiffPreview } from '@/components/SpotifyDiffModal';
import { TuneTrackerDraftModal, TuneTrackerDraftItem } from '@/components/TuneTrackerDraftModal';
import { PlaylistArtwork } from '@/components/PlaylistArtwork';
import { isCycleClosed } from '@/lib/tune-tracker';
import { getDefaultRangeForPlaylist, formatRangePeriodLabel } from '@/lib/tune-tracker-streams';
import {
  User,
  Disc,
  Settings,
  Layers,
  ArrowLeft,
  CheckCircle2,
  Lock,
  RefreshCw,
  Edit3,
  Eye,
  Save,
  UploadCloud,
  Play,
  BookOpen,
  Music,
  ExternalLink,
  AlertCircle,
  LogOut,
  Tag,
  Loader2,
  Sparkles,
  Download,
  Trash2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Calendar,
} from 'lucide-react';

const RELEASE_TYPES: ReleaseType[] = ['Semestral', 'LP', 'EP', 'Compilación', 'Mixtape', 'Single', 'Sesión'];

function deriveCycleFromDate(dateStr?: string): { cycle_year: string; cycle_half: string; period_str: string; range_start: string; range_end: string } | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const yearNum = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  if (isNaN(yearNum) || isNaN(month) || month < 1 || month > 12) return null;

  let cycleYear = yearNum;
  let cycleHalf: '1' | '2' = '1';
  if (month <= 5) {
    cycleYear = yearNum;
    cycleHalf = '1';
  } else if (month <= 11) {
    cycleYear = yearNum;
    cycleHalf = '2';
  } else {
    cycleYear = yearNum + 1;
    cycleHalf = '1';
  }

  const range_start = cycleHalf === '1' ? `${cycleYear - 1}-11-21` : `${cycleYear}-05-21`;
  const range_end = cycleHalf === '1' ? `${cycleYear}-05-20` : `${cycleYear}-11-20`;
  const period_str = formatRangePeriodLabel(range_start, range_end);
  return { cycle_year: String(cycleYear), cycle_half: cycleHalf, period_str, range_start, range_end };
}

function normalizeTrackKey(title?: string, artist?: string): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  return `${norm(title || '')}:::${norm(artist || '')}`;
}

export default function AdminPage() {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState<boolean>(false);
  const [usernameInput, setUsernameInput] = useState('Vrak');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showProfileLoginNotice, setShowProfileLoginNotice] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('aviso') === 'perfil') {
        setShowProfileLoginNotice(true);
      }
    }
  }, []);

  // Perfil
  const [userProfile, setUserProfile] = useState<UserProfile>({
    username: 'Vrak_23',
    displayName: 'Vrak',
    email: 'rodrigodanielllanos2@gmail.com',
    bio: 'Curador sonoro y creador de Tune Tracker.',
    avatarUrl: '',
    spotifyUrl: 'https://open.spotify.com',
    lastfmUrl: 'https://www.last.fm/user/Vrak_23',
  });

  const [adminTab, setAdminTab] = useState<'playlists' | 'profile'>('playlists');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReleaseStatus>('ALL');

  // Datos de playlists
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
  const [initialSnapshot, setInitialSnapshot] = useState<string>('');
  const [isCreating, setIsCreating] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importingSpotify, setImportingSpotify] = useState(false);
  const [recalculatingStreams, setRecalculatingStreams] = useState(false);
  const [spotifyDiff, setSpotifyDiff] = useState<SpotifyDiffPreview | null>(null);
  const [tuneTrackerModalOpen, setTuneTrackerModalOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState('');

  // Notificaciones
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const handledEditParamRef = useRef<string | null>(null);

  // Detección de cambios sin guardar
  const currentSnapshot = useMemo(() => {
    if (!editingPlaylist) return '';
    return JSON.stringify({ ...editingPlaylist, tagInput });
  }, [editingPlaylist, tagInput]);

  const isDirty = isFormOpen && Boolean(initialSnapshot) && currentSnapshot !== initialSnapshot;

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Cargar sesión inicial
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth', { cache: 'no-store' });
        const data = await res.json();
        if (data.authenticated && data.user) {
          setAuthenticated(true);
          const p = await getUserProfile(data.user.username);
          if (p) setUserProfile(p);
        } else {
          localStorage.removeItem('canon_user_session');
        }
      } catch {
        setAuthenticated(false);
      } finally {
        setLoading(false);
      }
    }
    checkAuth();
  }, []);

  // Cargar playlists de Tune Tracker al autenticar
  useEffect(() => {
    if (authenticated) {
      loadPlaylists();
    }
  }, [authenticated]);

  const loadPlaylists = async () => {
    setSyncing(true);
    try {
      const data = await getPlaylists();
      let finalData = data;
      setPlaylists(data);

      // Sincronizar TODAS las personalizaciones locales pendientes en este dispositivo hacia Supabase
      if (typeof window !== 'undefined' && data && data.length > 0) {
        try {
          const rawLocal = localStorage.getItem('molva_customizations_map');
          if (rawLocal) {
            const map = JSON.parse(rawLocal);
            const pending: Playlist[] = [];

            data.forEach((target) => {
              const localCustom = map[target.id] || map[target.title];
              if (!localCustom) return;
              const hasPendingData =
                !localCustom.synced_at ||
                (localCustom.cover_url && !target.cover_url) ||
                (localCustom.story && !target.story);
              if (hasPendingData) {
                pending.push({
                  ...target,
                  ...localCustom,
                  id: target.id,
                });
              }
            });

            if (pending.length > 0) {
              let syncedCount = 0;
              for (const p of pending) {
                const res = await savePlaylist(p);
                if (res.success) syncedCount++;
              }
              if (syncedCount > 0) {
                showNotification(`${syncedCount} ${syncedCount === 1 ? 'cambio local sincronizado' : 'cambios locales sincronizados'} con Supabase.`);
                const refreshed = await getPlaylists();
                finalData = refreshed;
                setPlaylists(refreshed);
              }
            }
          }
        } catch (e) {
          console.warn('Error en autosync:', e);
        }

        const params = new URLSearchParams(window.location.search);
        const editParam = params.get('edit')?.trim();
        if (editParam && handledEditParamRef.current !== editParam && finalData.length > 0) {
          const cleanTarget = editParam.toLowerCase();
          const target =
            finalData.find((p) => p.id.toLowerCase() === cleanTarget) ||
            finalData.find((p) => p.slug.toLowerCase() === cleanTarget);
          if (target) {
            handledEditParamRef.current = editParam;
            setAdminTab('playlists');
            handleEdit(target);
            window.history.replaceState(null, '', '/admin');
          }
        }
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    if (!usernameInput.trim() || !passwordInput.trim()) {
      setAuthError('Ingresa tu usuario y contraseña.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput.trim(), password: passwordInput }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setAuthenticated(true);
        const p = await getUserProfile('Vrak_23');
        if (p) setUserProfile(p);
        localStorage.setItem('canon_user_session', JSON.stringify(p || data.user));
        setPasswordInput('');
        notifyAuthChange();
        showNotification('Acceso concedido al Estudio.');
      } else {
        setAuthError(data.error || 'Credenciales incorrectas.');
      }
    } catch {
      setAuthError('Error de conexión al verificar credenciales.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (isDirty && !window.confirm('Tienes cambios sin guardar. ¿Seguro que deseas cerrar sesión?')) {
      return;
    }
    try {
      await fetch('/api/auth', { method: 'DELETE' });
    } catch {}
    localStorage.removeItem('canon_user_session');
    setAuthenticated(false);
    setPasswordInput('');
    setIsFormOpen(false);
    setEditingPlaylist(null);
    notifyAuthChange();
    showNotification('Sesión cerrada.');
  };

  const notifyAuthChange = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('canon_auth_change'));
    }
  };

  const confirmCloseForm = () => {
    if (isDirty && !window.confirm('Tienes cambios sin guardar. ¿Deseas salir sin guardar?')) {
      return;
    }
    setIsFormOpen(false);
    setIsCreating(false);
    setEditingPlaylist(null);
    setInitialSnapshot('');
  };

  // Abrir editor de personalización
  const handleEdit = (playlist: Playlist) => {
    const defaultRange = getDefaultRangeForPlaylist({
      releaseType: playlist.release_type,
      releaseDate: playlist.release_date,
      cycleYear: playlist.cycle_year,
      cycleHalf: playlist.cycle_half,
      title: playlist.title,
    });
    const rangeStart = playlist.range_start || defaultRange?.range_start || '';
    const rangeEnd = playlist.range_end || defaultRange?.range_end || '';
    const rangeLabel = formatRangePeriodLabel(rangeStart, rangeEnd);

    const cloned: Playlist = {
      ...playlist,
      status: playlist.status || 'published',
      range_start: rangeStart,
      range_end: rangeEnd,
      period_str: rangeLabel || playlist.period_str,
      tracks: playlist.tracks ? playlist.tracks.map(t => ({ ...t })) : [],
      tags: playlist.tags ? [...playlist.tags] : ['TUNE TRACKER', 'CURADURÍA'],
    };
    const nextTagInput = (cloned.tags || []).join(', ');
    setIsCreating(false);
    setEditingPlaylist(cloned);
    setTagInput(nextTagInput);
    setInitialSnapshot(JSON.stringify({ ...cloned, tagInput: nextTagInput }));
    setIsFormOpen(true);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleCreate = (presetStatus: ReleaseStatus = 'published') => {
    const now = new Date();
    const isAnnouncedPreset = presetStatus === 'announced';
    const title = isAnnouncedPreset ? '' : 'Nueva playlist';
    const timestamp = now.toISOString();
    const releaseDate = timestamp.split('T')[0];
    const releaseType: ReleaseType = isAnnouncedPreset ? 'LP' : 'Semestral';
    const defaultRange = getDefaultRangeForPlaylist({
      releaseType,
      releaseDate,
      title,
    });

    const created: Playlist = {
      id: `molva-${Date.now()}`,
      slug: slugify(title || 'proximo-lanzamiento'),
      title,
      description: '',
      story: '',
      cover_url: '',
      dominant_color: '#262626',
      spotify_url: '',
      youtube_url: '',
      tags: ['TUNE TRACKER'],
      status: presetStatus,
      expected_release_label: isAnnouncedPreset ? 'Por confirmar' : '',
      hide_title_tba: isAnnouncedPreset,
      use_collage_cover: false,
      source_draft_key: '',
      target_count: 0,
      release_date: releaseDate,
      release_type: releaseType,
      catalog_number: '',
      cycle_year: '',
      cycle_half: '',
      range_start: defaultRange?.range_start || '',
      range_end: defaultRange?.range_end || '',
      period_str: formatRangePeriodLabel(defaultRange?.range_start, defaultRange?.range_end),
      creator_id: 'Vrak_23',
      creator_username: 'Vrak_23',
      creator_name: userProfile.displayName || 'Vrak',
      creator_avatar: userProfile.avatarUrl || '',
      created_at: timestamp,
      updated_at: timestamp,
      tracks: [],
    };
    const nextTagInput = 'TUNE TRACKER';
    setIsCreating(true);
    setEditingPlaylist(created);
    setTagInput(nextTagInput);
    setInitialSnapshot(JSON.stringify({ ...created, tagInput: nextTagInput }));
    setIsFormOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Importar o abrir un borrador de Tune Tracker (curatorDrafts)
  const handleSelectTuneTrackerDraft = (draft: TuneTrackerDraftItem) => {
    setTuneTrackerModalOpen(false);

    if (draft.linkedPlaylist) {
      const existing = playlists.find(p => p.id === draft.linkedPlaylist!.id);
      if (existing) {
        handleEdit(existing);
        showNotification(`Abriendo lanzamiento vinculado al ciclo ${draft.cycleKey}.`);
        return;
      }
    }

    const now = new Date();
    const timestamp = now.toISOString();
    const draftRange = getDefaultRangeForPlaylist({
      releaseType: 'Semestral',
      cycleYear: draft.year,
      cycleHalf: draft.half,
      title: draft.playlistName,
    });
    const periodStr =
      formatRangePeriodLabel(draftRange?.range_start, draftRange?.range_end) ||
      (draft.half === '1'
        ? `21 Nov ${Number(draft.year) - 1} — 20 May ${draft.year}`
        : `21 May — 20 Nov ${draft.year}`);
    const newId = `molva-draft-${draft.cycleKey}-${Date.now()}`;
    const mappedTracks: Track[] = draft.tracks.map((t, idx) => ({
      ...t,
      playlist_id: newId,
      position: idx + 1,
      notes: '',
      is_single: false,
      single_release_date: '',
      is_tba: false,
      is_featured: false,
    }));

    const created: Playlist = {
      id: newId,
      slug: slugify(draft.playlistName || `top-${draft.year}-${draft.half}`),
      title: draft.playlistName || `Top ${draft.year} - ${draft.half === '1' ? '1ra Mitad' : '2da Mitad'}`,
      description: `Selección curada en Tune Tracker para el ciclo ${periodStr}.`,
      story: '',
      cover_url: '',
      dominant_color: '#262626',
      spotify_url: '',
      youtube_url: '',
      tags: ['TUNE TRACKER', draft.year, `${draft.year}-H${draft.half}`].filter(Boolean),
      status: 'draft',
      expected_release_label: periodStr,
      hide_title_tba: false,
      use_collage_cover: false,
      source_draft_key: draft.cycleKey,
      target_count: draft.targetCount || mappedTracks.length,
      release_date: timestamp.split('T')[0],
      release_type: 'Semestral',
      catalog_number: `TT-${draft.year}-0${draft.half}`,
      cycle_year: draft.year,
      cycle_half: draft.half,
      period_str: periodStr,
      range_start: draftRange?.range_start || '',
      range_end: draftRange?.range_end || '',
      creator_id: 'Vrak_23',
      creator_username: 'Vrak_23',
      creator_name: userProfile.displayName || 'Vrak',
      creator_avatar: userProfile.avatarUrl || '',
      created_at: timestamp,
      updated_at: timestamp,
      tracks: mappedTracks,
    };

    const nextTagInput = (created.tags || []).join(', ');
    setIsCreating(true);
    setEditingPlaylist(created);
    setTagInput(nextTagInput);
    setInitialSnapshot(JSON.stringify({ ...created, tagInput: nextTagInput }));
    setIsFormOpen(true);
    showNotification(`Borrador ${draft.cycleKey} importado como borrador privado en Molva.`);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Recalcular streams de las canciones desde Tune Tracker según el rango de fechas
  const handleRecalculateStreams = async () => {
    if (!editingPlaylist) return;
    if (!editingPlaylist.tracks || editingPlaylist.tracks.length === 0) {
      showNotification('Añade canciones al tracklist primero para calcular sus streams.');
      return;
    }

    const fallbackRange = getDefaultRangeForPlaylist({
      releaseType: editingPlaylist.release_type,
      releaseDate: editingPlaylist.release_date,
      cycleYear: editingPlaylist.cycle_year,
      cycleHalf: editingPlaylist.cycle_half,
      title: editingPlaylist.title,
    });
    const effectiveStart = editingPlaylist.range_start || fallbackRange?.range_start || '';
    const effectiveEnd = editingPlaylist.range_end || fallbackRange?.range_end || '';

    setRecalculatingStreams(true);
    try {
      const res = await fetch('/api/tune-tracker/streams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tracks: editingPlaylist.tracks,
          release_type: editingPlaylist.release_type,
          release_date: editingPlaylist.release_date,
          cycle_year: editingPlaylist.cycle_year,
          cycle_half: editingPlaylist.cycle_half,
          title: editingPlaylist.title,
          range_start: effectiveStart,
          range_end: effectiveEnd,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        showNotification(data?.error || 'No se pudieron calcular los streams desde Tune Tracker.');
        return;
      }

      const byId = new Map<string, { plays: number; source: string }>();
      for (const item of data.results || []) {
        byId.set(item.id, { plays: item.plays, source: item.source });
      }

      let updatedCount = 0;
      const updatedTracks = (editingPlaylist.tracks || []).map((track) => {
        if (track.is_tba) return track;
        const found = byId.get(track.id);
        if (!found) return track;
        if (found.plays !== (track.plays || 0)) updatedCount++;
        return { ...track, plays: found.plays };
      });

      const resolvedStart = data.range_start || effectiveStart;
      const resolvedEnd = data.range_end || effectiveEnd;
      const nextPeriod = formatRangePeriodLabel(resolvedStart, resolvedEnd) || editingPlaylist.period_str;

      setEditingPlaylist({
        ...editingPlaylist,
        range_start: resolvedStart,
        range_end: resolvedEnd,
        period_str: nextPeriod,
        tracks: updatedTracks,
      });

      const matchedTotal = (data.results || []).filter((r: { plays: number }) => r.plays > 0).length;
      showNotification(
        `Streams recalculados (${matchedTotal}/${updatedTracks.length} pistas con datos, ${updatedCount} actualizadas). Guarda para aplicar.`
      );
    } catch {
      showNotification('Error de conexión al calcular streams desde Tune Tracker.');
    } finally {
      setRecalculatingStreams(false);
    }
  };

  // Importar metadatos y canciones desde Spotify (con comparador si ya hay pistas)
  const handleImportFromSpotify = async () => {
    if (!editingPlaylist) return;
    const spotifyUrl = editingPlaylist.spotify_url?.trim();
    if (!spotifyUrl) {
      showNotification('Introduce primero el enlace de la playlist de Spotify.');
      return;
    }

    setImportingSpotify(true);
    try {
      const res = await fetch('/api/spotify/playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: spotifyUrl }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        alert(data.error || 'No se pudo cargar la playlist desde Spotify.');
        return;
      }

      const sp = data.playlist;
      const incomingTitle = sp.title || editingPlaylist.title;
      const incomingDescription = sp.description || editingPlaylist.description;
      const incomingCover = sp.cover_url || editingPlaylist.cover_url;

      let dominantColor = editingPlaylist.dominant_color;
      if (sp.cover_url) {
        try {
          dominantColor = await extractDominantColor(sp.cover_url);
        } catch {
          dominantColor = editingPlaylist.dominant_color || '#262626';
        }
      }

      const currentTracks = editingPlaylist.tracks || [];
      const existingById = new Map<string, Track>();
      const existingByKey = new Map<string, Track>();
      currentTracks.forEach(t => {
        if (t.spotify_track_id) existingById.set(t.spotify_track_id, t);
        if (!t.is_tba) existingByKey.set(normalizeTrackKey(t.title, t.artist), t);
      });

      const incomingTracksRaw: any[] = sp.tracks || [];
      const mergedTracks: Track[] = incomingTracksRaw.map((t: any, idx: number) => {
        const key = normalizeTrackKey(t.title, t.artist);
        const match = (t.spotify_track_id && existingById.get(t.spotify_track_id)) || existingByKey.get(key);
        return {
          id: match?.id || t.id || `track-${editingPlaylist.id}-${idx + 1}`,
          playlist_id: editingPlaylist.id,
          position: idx + 1,
          title: t.title || 'Pista sin título',
          artist: t.artist || 'Artista desconocido',
          album: t.album || match?.album || '',
          duration_ms: t.duration_ms || match?.duration_ms || 0,
          plays: match?.plays ?? 0,
          notes: match?.notes || '',
          uri: t.uri || match?.uri || '',
          spotify_track_id: t.spotify_track_id || match?.spotify_track_id || '',
          is_single: Boolean(match?.is_single),
          single_release_date: match?.single_release_date || '',
          is_tba: Boolean(match?.is_single)
            ? false
            : editingPlaylist.status === 'announced'
              ? (match ? Boolean(match.is_tba) : true)
              : Boolean(match?.is_tba),
          is_featured: Boolean(match?.is_featured),
        };
      });

      // Si es una playlist vacía, aplicar directamente sin modal
      if (currentTracks.length === 0) {
        setEditingPlaylist({
          ...editingPlaylist,
          title: incomingTitle,
          slug: slugify(incomingTitle) || editingPlaylist.slug,
          description: incomingDescription,
          cover_url: incomingCover,
          dominant_color: dominantColor,
          tracks: mergedTracks,
        });
        showNotification(`Importadas ${mergedTracks.length} canciones desde Spotify.`);
        return;
      }

      // Calcular diff para que el curador revise antes de sobrescribir
      const incomingIds = new Set(mergedTracks.map(t => t.spotify_track_id).filter(Boolean));
      const incomingKeys = new Set(mergedTracks.map(t => normalizeTrackKey(t.title, t.artist)));

      const added = mergedTracks.filter(t => {
        const hasId = t.spotify_track_id && existingById.has(t.spotify_track_id);
        const hasKey = existingByKey.has(normalizeTrackKey(t.title, t.artist));
        return !hasId && !hasKey;
      });

      const removed = currentTracks.filter(t => {
        const hasId = t.spotify_track_id && incomingIds.has(t.spotify_track_id);
        const hasKey = !t.is_tba && incomingKeys.has(normalizeTrackKey(t.title, t.artist));
        return !hasId && !hasKey;
      });

      const keptCount = mergedTracks.length - added.length;

      setSpotifyDiff({
        added,
        removed,
        keptCount,
        incomingTitle,
        incomingCover,
        incomingDescription,
        incomingColor: dominantColor,
        mergedTracks,
      });
    } catch (err) {
      console.error('Error importando desde Spotify:', err);
      alert('Error de conexión al obtener los datos de la playlist de Spotify.');
    } finally {
      setImportingSpotify(false);
    }
  };

  const handleConfirmSpotifyDiff = (keepManualExtras: boolean) => {
    if (!spotifyDiff || !editingPlaylist) return;

    let finalTracks: Track[];
    if (keepManualExtras) {
      const merged = [...(editingPlaylist.tracks || []), ...spotifyDiff.added];
      finalTracks = merged.map((t, i) => ({ ...t, position: i + 1 }));
    } else {
      finalTracks = spotifyDiff.mergedTracks;
    }

    setEditingPlaylist({
      ...editingPlaylist,
      cover_url: editingPlaylist.cover_url || spotifyDiff.incomingCover,
      description: editingPlaylist.description || spotifyDiff.incomingDescription,
      dominant_color: editingPlaylist.cover_url ? editingPlaylist.dominant_color : (spotifyDiff.incomingColor || editingPlaylist.dominant_color),
      tracks: finalTracks,
    });
    setSpotifyDiff(null);
    showNotification(
      keepManualExtras
        ? `Se añadieron ${spotifyDiff.added.length} canciones nuevas conservando las actuales.`
        : `Tracklist actualizado desde Spotify (${finalTracks.length} canciones).`
    );
  };

  // Subir portada de playlist
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingPlaylist) return;

    try {
      const optimizedBase64 = await compressImage(file, 1400, 0.92);
      const color = await extractDominantColor(optimizedBase64);

      setEditingPlaylist({
        ...editingPlaylist,
        cover_url: optimizedBase64,
        dominant_color: color,
      });
      showNotification('Portada optimizada en alta resolución y halo ambiental calculado.');
    } catch {
      showNotification('Error al procesar la imagen.');
    }
  };

  // Subir avatar
  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const optimizedBase64 = await compressImage(file, 512, 0.92);
      setUserProfile((prev) => ({ ...prev, avatarUrl: optimizedBase64 }));
      showNotification('Foto de perfil optimizada.');
    } catch {
      showNotification('Error al procesar la foto.');
    }
  };

  // Guardar perfil
  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('canon_profile_vrak_23', JSON.stringify(userProfile));
    localStorage.setItem('canon_user_session', JSON.stringify(userProfile));
    notifyAuthChange();
    showNotification('Perfil actualizado en este dispositivo.');
  };

  // Guardar personalizaciones de la playlist
  const handleSavePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlaylist) return;

    const isAnnouncedSave = editingPlaylist.status === 'announced';
    const trimmedTitle = editingPlaylist.title.trim();

    if (!isAnnouncedSave && !trimmedTitle) {
      alert('El título de la playlist es requerido.');
      return;
    }

    const parsedTags = tagInput
      .split(',')
      .map(t => t.trim().toUpperCase())
      .filter(t => t.length > 0);

    const featured = (editingPlaylist.tracks || []).find(t => t.is_featured && !t.is_tba);

    const playlistToSave: Playlist = {
      ...editingPlaylist,
      title: trimmedTitle,
      slug: slugify(
        editingPlaylist.slug ||
        trimmedTitle ||
        (editingPlaylist.cycle_year ? `top-${editingPlaylist.cycle_year}-${editingPlaylist.cycle_half || '1'}` : '') ||
        'proximo-lanzamiento'
      ),
      hide_title_tba: isAnnouncedSave ? (Boolean(editingPlaylist.hide_title_tba) || !trimmedTitle) : false,
      use_collage_cover: isAnnouncedSave ? false : Boolean(editingPlaylist.use_collage_cover),
      tags: parsedTags.length > 0 ? parsedTags : ['TUNE TRACKER'],
      featured_track_id: featured?.id || '',
      updated_at: new Date().toISOString(),
    };

    setSaving(true);
    try {
      const res = await savePlaylist(playlistToSave);

      if (res.success) {
        await loadPlaylists();
        setIsFormOpen(false);
        setIsCreating(false);
        setEditingPlaylist(null);
        setInitialSnapshot('');
        const slugNote = res.slug && res.slug !== playlistToSave.slug ? ` (URL ajustada a /${res.slug})` : '';
        showNotification(`${isCreating ? 'Lanzamiento creado' : 'Lanzamiento guardado'}${slugNote}.`);
      } else {
        alert('Error al guardar: ' + res.error);
      }
    } finally {
      setSaving(false);
    }
  };

  // Eliminar playlist permanentemente
  const handleDeletePlaylist = async (playlist: Playlist) => {
    if (!playlist || !playlist.id) return;
    const confirmDelete = window.confirm(
      `¿Eliminar permanentemente "${playlist.title}"?\n\nEsta acción borrará la playlist y sus canciones de la base de datos.`
    );
    if (!confirmDelete) return;

    setDeletingId(playlist.id);
    try {
      const res = await deletePlaylist(playlist.id);
      if (res.success) {
        showNotification(`"${playlist.title}" eliminada.`);
        if (editingPlaylist?.id === playlist.id) {
          setIsFormOpen(false);
          setIsCreating(false);
          setEditingPlaylist(null);
          setInitialSnapshot('');
        }
        await loadPlaylists();
      } else {
        alert('Error al eliminar la playlist: ' + (res.error || 'Error desconocido'));
      }
    } catch {
      alert('Error de conexión al intentar eliminar la playlist.');
    } finally {
      setDeletingId(null);
    }
  };

  const showNotification = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 3500);
  };

  const filteredAdminPlaylists = useMemo(() => {
    if (statusFilter === 'ALL') return playlists;
    return playlists.filter(p => (p.status || 'published') === statusFilter);
  }, [playlists, statusFilter]);

  const counts = useMemo(() => ({
    all: playlists.length,
    published: playlists.filter(p => (p.status || 'published') === 'published').length,
    announced: playlists.filter(p => p.status === 'announced').length,
    draft: playlists.filter(p => p.status === 'draft').length,
  }), [playlists]);

  if (loading) {
    return (
      <div className="py-32 text-center">
        <div className="w-8 h-8 rounded-full border-2 border-white/20 border-t-white animate-spin mx-auto mb-4" />
        <p className="font-mono text-xs text-[#8c8c96] uppercase tracking-[0.2em]">Verificando sesión...</p>
      </div>
    );
  }

  // Vista de Acceso / Login (sin revelar contraseña)
  if (!authenticated) {
    return (
      <div className="max-w-md mx-auto py-12 sm:py-16 space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.push('/lanzamientos')}
            className="h-9 inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#a0a0aa] hover:text-white transition-colors bg-[#0e0e13] border border-white/[0.08] px-4 rounded-full hover:border-white/20"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver al Catálogo</span>
          </button>
        </div>

        <div className="bg-[#0d0d12] border border-white/[0.08] rounded-2xl p-7 sm:p-9 space-y-6 shadow-2xl">
          <div className="text-center space-y-2.5">
            <div className="w-12 h-12 rounded-full border border-white/20 flex items-center justify-center bg-black mx-auto shadow-inner">
              <Lock className="w-5 h-5 text-cyan-400" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-sans">
              Estudio de Curaduría
            </h1>
            <p className="text-xs text-[#8c8c96] font-mono leading-relaxed">
              Acceso privado para gestionar lanzamientos, anuncios y tracklists de Molva.
            </p>
          </div>

          {showProfileLoginNotice && (
            <div className="flex items-center gap-2.5 text-xs font-mono text-cyan-300 bg-cyan-400/10 p-3 rounded-xl border border-cyan-400/30">
              <User className="w-4 h-4 flex-shrink-0 text-cyan-400" />
              <span>Inicia sesión para acceder a tu perfil de curador.</span>
            </div>
          )}

          <form onSubmit={handleAuth} className="space-y-4">
            <div>
              <label htmlFor="login-username" className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                Usuario
              </label>
              <input
                id="login-username"
                type="text"
                required
                autoComplete="username"
                placeholder="Tu usuario"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                className="w-full h-11 px-4 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400/70 transition-colors placeholder-[#555560] font-mono"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                Contraseña
              </label>
              <input
                id="login-password"
                type="password"
                required
                autoFocus
                autoComplete="current-password"
                placeholder="Ingresa tu contraseña"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full h-11 px-4 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400/70 transition-colors placeholder-[#555560] font-mono"
              />
            </div>

            {authError && (
              <div className="flex items-center gap-2 text-xs font-mono text-red-400 bg-red-950/40 p-3 rounded-xl border border-red-900/60">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full h-11 px-4 bg-white text-black font-semibold text-xs font-mono uppercase tracking-wider rounded-xl hover:bg-zinc-200 disabled:opacity-60 transition-colors flex items-center justify-center gap-2 shadow-[0_0_16px_rgba(255,255,255,0.2)]"
            >
              {authSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>{authSubmitting ? 'Verificando...' : 'Acceder al Estudio'}</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7 sm:space-y-8">
      {/* Comparador de Spotify */}
      <SpotifyDiffModal
        diff={spotifyDiff}
        onCancel={() => setSpotifyDiff(null)}
        onConfirm={handleConfirmSpotifyDiff}
      />

      {/* Importador de Borradores de Tune Tracker */}
      <TuneTrackerDraftModal
        isOpen={tuneTrackerModalOpen}
        onClose={() => setTuneTrackerModalOpen(false)}
        onSelectDraft={handleSelectTuneTrackerDraft}
      />

      {/* Notificación Flotante */}
      {statusMessage && (
        <div className="fixed inset-x-4 bottom-4 sm:inset-x-auto sm:bottom-6 sm:right-6 z-50 flex items-center justify-center sm:justify-start gap-2 px-4 py-3 rounded-full bg-white text-black font-mono text-xs font-semibold shadow-2xl animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span className="truncate">{statusMessage}</span>
        </div>
      )}

      {/* Barra de Retroceso y Navegación */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => router.push('/lanzamientos')}
          className="h-9 px-3 sm:px-4 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#a0a0aa] hover:text-white transition-colors bg-[#0e0e13] border border-white/[0.08] rounded-full hover:border-white/20 shadow-md flex-shrink-0 whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Volver<span className="hidden sm:inline"> al Catálogo</span></span>
        </button>

        <Link
          href={`/u/${userProfile.username}`}
          className="h-9 px-3 sm:px-4 inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#a0a0aa] hover:text-white transition-colors bg-[#0e0e13] border border-white/[0.08] rounded-full hover:border-white/20 shadow-md flex-shrink-0 whitespace-nowrap"
        >
          <Eye className="w-3.5 h-3.5 text-zinc-400" />
          <span><span className="hidden sm:inline">Ver </span>Mi Perfil</span>
          <ExternalLink className="w-3 h-3 text-zinc-500" />
        </Link>
      </div>

      {/* Cabecera del Estudio */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative w-11 h-11 sm:w-12 sm:h-12 rounded-full overflow-hidden bg-black border border-white/20 flex-shrink-0 flex items-center justify-center">
            {userProfile.avatarUrl ? (
              <Image src={userProfile.avatarUrl} alt="Avatar" fill unoptimized={userProfile.avatarUrl.startsWith('data:')} className="object-cover" />
            ) : (
              <User className="w-5 h-5 text-[#70707a]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10px] sm:text-xs font-mono uppercase tracking-widest text-[#8c8c96] mb-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_6px_rgba(0,240,255,0.7)] flex-shrink-0" />
              <span className="truncate">Conectado a Supabase • Vrak</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white font-sans truncate">
              Estudio de Personalización
            </h1>
          </div>
        </div>

        {/* Selector de Pestañas */}
        <div className="flex items-center gap-2.5 w-full md:w-auto flex-shrink-0">
          <div className="flex flex-1 md:flex-initial bg-[#0d0d12] border border-white/[0.08] rounded-full p-1">
            <button
              type="button"
              onClick={() => {
                if (isFormOpen) confirmCloseForm();
                setAdminTab('playlists');
              }}
              className={`flex-1 md:flex-initial h-8 inline-flex items-center justify-center gap-1.5 px-4 rounded-full text-xs font-mono uppercase tracking-wider transition-colors whitespace-nowrap ${
                adminTab === 'playlists' ? 'bg-white text-black font-semibold shadow-md' : 'text-[#8c8c96] hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Lanzamientos</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (isFormOpen) confirmCloseForm();
                setAdminTab('profile');
              }}
              className={`flex-1 md:flex-initial h-8 inline-flex items-center justify-center gap-1.5 px-4 rounded-full text-xs font-mono uppercase tracking-wider transition-colors whitespace-nowrap ${
                adminTab === 'profile' ? 'bg-white text-black font-semibold shadow-md' : 'text-[#8c8c96] hover:text-white'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Mi Perfil</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="h-10 w-10 flex-shrink-0 inline-flex items-center justify-center rounded-full bg-[#0d0d12] border border-white/[0.08] text-[#8c8c96] hover:text-red-400 hover:border-red-400/40 transition-colors"
            title="Cerrar Sesión"
            aria-label="Cerrar sesión"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* FORMULARIO DE EDICIÓN / ANUNCIO DE LANZAMIENTO */}
      {/* ======================================================== */}
      {isFormOpen && editingPlaylist && (
        <div className="bg-[#0d0d12] border border-white/[0.08] rounded-2xl p-4 sm:p-7 space-y-6 sm:space-y-8 shadow-2xl animate-fadeIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-white/[0.08] gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-widest text-cyan-400 mb-1 font-semibold">
                <Edit3 className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                <span>{isCreating ? 'Nuevo Lanzamiento' : 'Editando Lanzamiento'}</span>
                {isDirty && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-[10px] text-amber-300">
                    Sin guardar
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-2xl font-extrabold tracking-tight text-white font-sans truncate">
                {editingPlaylist.title || 'Sin título'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!isCreating && (
                <div className="flex items-center gap-1 bg-[#121218] border border-white/[0.08] rounded-full p-1">
                  <button
                    type="button"
                    onClick={() => exportPlaylistJson(editingPlaylist)}
                    title="Exportar JSON"
                    className="h-7 px-2.5 rounded-full text-[10px] font-mono text-zinc-300 hover:bg-white/[0.08] hover:text-white inline-flex items-center gap-1"
                  >
                    <FileJson className="w-3 h-3" />
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPlaylistCsv(editingPlaylist)}
                    title="Exportar CSV"
                    className="h-7 px-2.5 rounded-full text-[10px] font-mono text-zinc-300 hover:bg-white/[0.08] hover:text-white inline-flex items-center gap-1"
                  >
                    <FileSpreadsheet className="w-3 h-3" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPlaylistTxt(editingPlaylist)}
                    title="Exportar TXT"
                    className="h-7 px-2.5 rounded-full text-[10px] font-mono text-zinc-300 hover:bg-white/[0.08] hover:text-white inline-flex items-center gap-1"
                  >
                    <FileText className="w-3 h-3" />
                    TXT
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={confirmCloseForm}
                className="h-9 px-4 rounded-full border border-white/[0.08] bg-[#16161d] text-[#a0a0aa] hover:text-white text-xs font-mono uppercase tracking-wider transition-colors"
              >
                Cerrar
              </button>
            </div>
          </div>

          <form onSubmit={handleSavePlaylist} className="space-y-8">
            {/* Autocompletado desde Spotify */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-[#1db954]/15 via-[#101913] to-[#0c0c10] border border-[#1db954]/30 space-y-3.5 shadow-lg shadow-[#1db954]/5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-full bg-[#1db954]/20 border border-[#1db954]/40 flex items-center justify-center text-[#1db954] flex-shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-white flex items-center gap-2">
                    <span>Autocompletar / Sincronizar con Spotify</span>
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Si ya hay pistas cargadas, podrás comparar diferencias antes de sobrescribir.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <input
                  type="url"
                  placeholder="https://open.spotify.com/playlist/..."
                  value={editingPlaylist.spotify_url || ''}
                  onChange={(e) => setEditingPlaylist({ ...editingPlaylist, spotify_url: e.target.value })}
                  className="w-full sm:flex-1 min-w-0 h-10 px-4 bg-[#060608] border border-white/[0.12] rounded-xl text-xs font-mono text-zinc-200 placeholder-[#6e6e78] focus:outline-none focus:border-[#1db954] transition-colors"
                />
                <button
                  type="button"
                  onClick={handleImportFromSpotify}
                  disabled={importingSpotify || !editingPlaylist.spotify_url}
                  className="h-10 px-5 rounded-xl bg-[#1db954] hover:bg-[#1ed760] disabled:bg-[#1db954]/30 disabled:text-zinc-500 disabled:cursor-not-allowed text-black font-bold text-xs font-mono uppercase tracking-wider transition-colors flex items-center justify-center gap-2 flex-shrink-0 whitespace-nowrap"
                >
                  {importingSpotify ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-black" />
                      <span>Cargando...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4 text-black" />
                      <span>Cargar desde Spotify</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* 1. Estado y Ficha del Lanzamiento */}
            <div className="space-y-4">
              <h3 className="text-xs font-mono uppercase tracking-widest text-[#8c8c96] flex items-center gap-2 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                <span>1. Estado & Ficha del Lanzamiento</span>
              </h3>

              {/* Selector de estado tipo despliegue real */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {([
                  { value: 'published', label: 'Publicado', desc: 'Visible en el catálogo' },
                  { value: 'announced', label: 'Anunciado (Próximamente)', desc: 'Tipo álbum previo con TBA y singles' },
                  { value: 'draft', label: 'Borrador privado', desc: 'Solo visible dentro del Estudio' },
                ] as const).map(opt => {
                  const active = (editingPlaylist.status || 'published') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        const prevStatus = editingPlaylist.status || 'published';
                        const nextStatus = opt.value;
                        if (prevStatus === nextStatus) return;

                        let nextTracks = editingPlaylist.tracks || [];
                        if (nextStatus === 'announced') {
                          nextTracks = nextTracks.map((t) =>
                            t.is_single ? { ...t, is_tba: false } : { ...t, is_tba: true }
                          );
                          const hiddenCount = nextTracks.filter((t) => t.is_tba).length;
                          showNotification(
                            hiddenCount > 0
                              ? `Título limpiado y ${hiddenCount} ${hiddenCount === 1 ? 'canción ocultada' : 'canciones ocultadas'} hasta que las publiques o marques como Single.`
                              : 'Estado cambiado a Anunciado y título limpiado hasta que definas uno.'
                          );
                        } else if (nextStatus === 'published') {
                          const hiddenCount = nextTracks.filter((t) => t.is_tba).length;
                          nextTracks = nextTracks.map((t) => (t.is_tba ? { ...t, is_tba: false } : t));
                          if (hiddenCount > 0) {
                            showNotification(
                              `Tracklist revelado: ${hiddenCount} ${hiddenCount === 1 ? 'canción ahora pública' : 'canciones ahora públicas'}.`
                            );
                          }
                        }

                        setEditingPlaylist({
                          ...editingPlaylist,
                          status: nextStatus,
                          tracks: nextTracks,
                          ...(nextStatus === 'announced'
                            ? {
                                title: '',
                                hide_title_tba: true,
                                use_collage_cover: false,
                              }
                            : nextStatus === 'published'
                              ? { hide_title_tba: false }
                              : {}),
                        });
                      }}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        active
                          ? opt.value === 'announced'
                            ? 'bg-cyan-400/12 border-cyan-400/50 text-white'
                            : opt.value === 'draft'
                              ? 'bg-amber-400/10 border-amber-400/40 text-white'
                              : 'bg-white/[0.08] border-white/40 text-white'
                          : 'bg-[#060608] border-white/[0.08] text-[#8c8c96] hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      <span className="block text-xs font-mono font-semibold">{opt.label}</span>
                      <span className="block text-[11px] text-[#8c8c96] mt-0.5">{opt.desc}</span>
                    </button>
                  );
                })}
              </div>

              {/* Banner si está vinculado a un borrador vivo de Tune Tracker */}
              {editingPlaylist.source_draft_key && (
                <div className="p-3.5 rounded-xl bg-cyan-400/[0.06] border border-cyan-400/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-mono">
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                    <span className="text-zinc-200 truncate">
                      Vinculada al borrador <strong className="text-cyan-300">{editingPlaylist.source_draft_key}</strong> de Tune Tracker
                      {isCycleClosed(editingPlaylist.cycle_year, editingPlaylist.cycle_half)
                        ? ' • Ciclo cerrado (conteo congelado)'
                        : ' • Ciclo activo (sincronización automática)'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingPlaylist({ ...editingPlaylist, source_draft_key: '' })}
                    className="text-[11px] text-[#9a9aa6] hover:text-red-300 underline self-start sm:self-auto flex-shrink-0"
                  >
                    Desvincular
                  </button>
                </div>
              )}

              {/* Opciones extra cuando está anunciado */}
              {editingPlaylist.status === 'announced' && (
                <div className="p-4 rounded-xl bg-cyan-400/[0.04] border border-cyan-400/20 space-y-3">
                  <div>
                    <label className="block text-xs font-mono uppercase text-cyan-200/80 mb-1.5">
                      Etiqueta / Fecha estimada (TBA):
                    </label>
                    <input
                      type="text"
                      placeholder="ej. Mitad de 2027, Pronto, Por confirmar"
                      value={editingPlaylist.expected_release_label || ''}
                      onChange={(e) => setEditingPlaylist({ ...editingPlaylist, expected_release_label: e.target.value })}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-cyan-400/25 rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 font-mono"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-mono text-zinc-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingPlaylist.hide_title_tba)}
                        onChange={(e) => setEditingPlaylist({ ...editingPlaylist, hide_title_tba: e.target.checked })}
                        className="accent-cyan-400"
                      />
                      <span>Ocultar el título real en la vista pública (mostrar &ldquo;Próximo Lanzamiento&rdquo;)</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                      Título de la Playlist / Lanzamiento:
                    </label>
                    <input
                      type="text"
                      required={editingPlaylist.status !== 'announced'}
                      placeholder={editingPlaylist.status === 'announced' ? 'Sin nombre (se mostrará como Próximo Lanzamiento)' : ''}
                      value={editingPlaylist.title}
                      onChange={(e) => setEditingPlaylist({
                        ...editingPlaylist,
                        title: e.target.value,
                        ...(editingPlaylist.status === 'announced' && e.target.value.trim()
                          ? { hide_title_tba: false }
                          : {}),
                      })}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white placeholder-[#666674] focus:outline-none focus:border-cyan-400 transition-colors font-sans"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                      Slug / Enlace URL:
                    </label>
                    <input
                      type="text"
                      required
                      value={editingPlaylist.slug}
                      onChange={(e) => setEditingPlaylist({ ...editingPlaylist, slug: e.target.value })}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 transition-colors font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                      Formato de Lanzamiento:
                    </label>
                    <select
                      value={editingPlaylist.release_type}
                      onChange={(e) => {
                        const newType = e.target.value as ReleaseType;
                        if (newType === 'Compilación') {
                          const suggested = getDefaultRangeForPlaylist({
                            releaseType: newType,
                            releaseDate: editingPlaylist.release_date,
                            title: editingPlaylist.title,
                          });
                          setEditingPlaylist({
                            ...editingPlaylist,
                            release_type: newType,
                            cycle_year: '',
                            cycle_half: '',
                            range_start: suggested?.range_start || editingPlaylist.range_start || '',
                            range_end: suggested?.range_end || editingPlaylist.release_date || editingPlaylist.range_end || '',
                            period_str: formatRangePeriodLabel(suggested?.range_start, suggested?.range_end) || editingPlaylist.period_str,
                          });
                        } else {
                          const derived = editingPlaylist.id !== 'default' ? deriveCycleFromDate(editingPlaylist.release_date) : null;
                          setEditingPlaylist({
                            ...editingPlaylist,
                            release_type: newType,
                            ...(editingPlaylist.release_type === 'Compilación' && derived ? {
                              cycle_year: derived.cycle_year,
                              cycle_half: derived.cycle_half,
                              range_start: derived.range_start,
                              range_end: derived.range_end,
                              period_str: derived.period_str,
                            } : {}),
                          });
                        }
                      }}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 transition-colors font-mono"
                    >
                      {RELEASE_TYPES.map(type => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                      Fecha de Lanzamiento:
                    </label>
                    <input
                      type="date"
                      value={editingPlaylist.release_date}
                      onChange={(e) => {
                        const newDate = e.target.value;
                        if (editingPlaylist.release_type === 'Compilación') {
                          const suggested = getDefaultRangeForPlaylist({
                            releaseType: 'Compilación',
                            releaseDate: newDate,
                            title: editingPlaylist.title,
                          });
                          const nextStart = suggested?.range_start || editingPlaylist.range_start || '';
                          const nextEnd = newDate || suggested?.range_end || editingPlaylist.range_end || '';
                          setEditingPlaylist({
                            ...editingPlaylist,
                            release_date: newDate,
                            range_start: nextStart,
                            range_end: nextEnd,
                            period_str: formatRangePeriodLabel(nextStart, nextEnd) || editingPlaylist.period_str,
                          });
                        } else {
                          const derived = editingPlaylist.id !== 'default' ? deriveCycleFromDate(newDate) : null;
                          setEditingPlaylist({
                            ...editingPlaylist,
                            release_date: newDate,
                            ...(derived ? {
                              cycle_year: derived.cycle_year,
                              cycle_half: derived.cycle_half,
                              range_start: derived.range_start,
                              range_end: derived.range_end,
                              period_str: derived.period_str,
                            } : {}),
                          });
                        }
                      }}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 transition-colors font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                      Código de Catálogo:
                    </label>
                    <input
                      type="text"
                      placeholder="ej. TT-2026-02"
                      value={editingPlaylist.catalog_number || ''}
                      onChange={(e) => setEditingPlaylist({ ...editingPlaylist, catalog_number: e.target.value })}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 transition-colors font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                      Año de Ciclo (Tune Tracker):
                    </label>
                    <input
                      type="text"
                      placeholder={editingPlaylist.release_type === 'Compilación' ? 'Sin ciclo fijo (Compilación)' : 'Histórica (ej. 2024)'}
                      value={editingPlaylist.cycle_year || ''}
                      onChange={(e) => setEditingPlaylist({ ...editingPlaylist, cycle_year: e.target.value })}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 transition-colors font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                      Semestre (Tune Tracker):
                    </label>
                    <select
                      value={editingPlaylist.cycle_half || ''}
                      onChange={(e) => {
                        const newHalf = e.target.value;
                        const suggested = getDefaultRangeForPlaylist({
                          releaseType: editingPlaylist.release_type,
                          releaseDate: editingPlaylist.release_date,
                          cycleYear: editingPlaylist.cycle_year,
                          cycleHalf: newHalf,
                          title: editingPlaylist.title,
                        });
                        setEditingPlaylist({
                          ...editingPlaylist,
                          cycle_half: newHalf,
                          ...(suggested && editingPlaylist.release_type !== 'Compilación' ? {
                            range_start: suggested.range_start,
                            range_end: suggested.range_end,
                            period_str: formatRangePeriodLabel(suggested.range_start, suggested.range_end) || editingPlaylist.period_str,
                          } : {}),
                        });
                      }}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 transition-colors font-mono"
                    >
                      <option value="">Histórica / Sin ciclo fijo</option>
                      <option value="1">1ra Mitad (21 Nov — 20 May)</option>
                      <option value="2">2da Mitad (21 May — 20 Nov)</option>
                    </select>
                  </div>
                </div>

                {/* Rango de fechas para calcular streams reales desde Tune Tracker */}
                <div className="p-4 rounded-xl bg-[#0b0b0f] border border-white/[0.08] space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Calendar className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                      <span className="text-xs font-mono uppercase tracking-wider text-zinc-200 font-semibold">
                        Rango de Streams (Tune Tracker)
                      </span>
                      {(editingPlaylist.range_start && editingPlaylist.range_end) && (
                        <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 truncate">
                          {formatRangePeriodLabel(editingPlaylist.range_start, editingPlaylist.range_end)}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const suggested = getDefaultRangeForPlaylist({
                            releaseType: editingPlaylist.release_type,
                            releaseDate: editingPlaylist.release_date,
                            cycleYear: editingPlaylist.cycle_year,
                            cycleHalf: editingPlaylist.cycle_half,
                            title: editingPlaylist.title,
                          });
                          if (!suggested) return;
                          setEditingPlaylist({
                            ...editingPlaylist,
                            range_start: suggested.range_start,
                            range_end: suggested.range_end,
                            period_str: formatRangePeriodLabel(suggested.range_start, suggested.range_end) || editingPlaylist.period_str,
                          });
                          showNotification(
                            `Rango sugerido aplicado: ${formatRangePeriodLabel(suggested.range_start, suggested.range_end)}.`
                          );
                        }}
                        className="h-8 px-3 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] font-mono text-zinc-300 transition-colors whitespace-nowrap"
                      >
                        {editingPlaylist.release_type === 'Compilación' ? 'Sugerir 1 Ene — 15/20 Dic' : 'Sugerir rango ciclo'}
                      </button>

                      <button
                        type="button"
                        onClick={handleRecalculateStreams}
                        disabled={recalculatingStreams}
                        className="h-8 px-3.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-[11px] font-mono font-semibold text-cyan-200 disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {recalculatingStreams ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>{recalculatingStreams ? 'Calculando...' : 'Recalcular streams'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-mono uppercase text-[#8c8c96] mb-1">
                        Inicio del Rango (Desde):
                      </label>
                      <input
                        type="date"
                        value={editingPlaylist.range_start || ''}
                        onChange={(e) => {
                          const nextStart = e.target.value;
                          const nextLabel = formatRangePeriodLabel(nextStart, editingPlaylist.range_end);
                          setEditingPlaylist({
                            ...editingPlaylist,
                            range_start: nextStart,
                            period_str: nextLabel || editingPlaylist.period_str,
                          });
                        }}
                        className="w-full h-9 px-3 bg-[#060608] border border-white/[0.1] rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400 transition-colors font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-mono uppercase text-[#8c8c96] mb-1">
                        Fin del Rango (Hasta):
                      </label>
                      <input
                        type="date"
                        value={editingPlaylist.range_end || ''}
                        onChange={(e) => {
                          const nextEnd = e.target.value;
                          const nextLabel = formatRangePeriodLabel(editingPlaylist.range_start, nextEnd);
                          setEditingPlaylist({
                            ...editingPlaylist,
                            range_end: nextEnd,
                            period_str: nextLabel || editingPlaylist.period_str,
                          });
                        }}
                        className="w-full h-9 px-3 bg-[#060608] border border-white/[0.1] rounded-lg text-xs text-white focus:outline-none focus:border-cyan-400 transition-colors font-mono"
                      />
                    </div>
                  </div>

                  <p className="text-[11px] text-[#7c7c88] font-sans leading-relaxed">
                    {editingPlaylist.release_type === 'Compilación'
                      ? 'Compilación anual sin ciclo fijo: por defecto toma del 1 de enero al 15 de diciembre (The Found Lights) o 20 de diciembre (Steps). Este rango es interno y no se muestra en la playlist pública.'
                      : 'Define exactamente qué periodo del historial de Tune Tracker se contabiliza para las reproducciones de cada canción (solo visible en el Estudio).'}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                  Descripción Corta:
                </label>
                <textarea
                  rows={2}
                  value={editingPlaylist.description || ''}
                  onChange={(e) => setEditingPlaylist({ ...editingPlaylist, description: e.target.value })}
                  placeholder="Resumen introductorio del lanzamiento..."
                  className="w-full px-4 py-2.5 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 transition-colors font-sans"
                />
              </div>
            </div>

            {/* 2. Portada & Ambient Glow */}
            <div className="space-y-4 pt-4 border-t border-white/[0.08]">
              <h3 className="text-xs font-mono uppercase tracking-widest text-[#8c8c96] flex items-center gap-2 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                <span>2. Portada & Resplandor Ambiental</span>
              </h3>

              <div className="flex flex-col sm:flex-row gap-6 items-start">
                <div className="relative aspect-square w-40 sm:w-44 rounded-xl overflow-hidden bg-[#060608] border border-white/[0.12] flex-shrink-0 flex items-center justify-center shadow-2xl">
                  <PlaylistArtwork
                    playlist={editingPlaylist}
                    hoverScale={false}
                    sizes="176px"
                  />
                </div>

                <div className="space-y-4 flex-1 w-full">
                  <div className="space-y-2">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleImageUpload}
                      accept="image/*"
                      className="hidden"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-10 px-4 rounded-full bg-white text-black font-semibold text-xs font-mono transition-colors inline-flex items-center justify-center gap-2 hover:bg-zinc-200"
                      >
                        <UploadCloud className="w-4 h-4" />
                        <span>Subir Portada</span>
                      </button>
                      {editingPlaylist.cover_url && (
                        <button
                          type="button"
                          onClick={() => setEditingPlaylist({ ...editingPlaylist, cover_url: '', dominant_color: '#262626' })}
                          className="h-10 px-4 rounded-full bg-[#181820] border border-white/[0.08] text-xs font-mono text-[#8c8c96] hover:text-red-400"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-[#70707a] font-sans">
                      Si es un lanzamiento anunciado, puedes dejar la portada vacía y se mostrará solo el símbolo de un disco.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1">
                      O pegar URL directa de imagen:
                    </label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={editingPlaylist.cover_url || ''}
                      onChange={async (e) => {
                        const url = e.target.value;
                        let color = editingPlaylist.dominant_color;
                        if (url && url.startsWith('http')) {
                          try { color = await extractDominantColor(url); } catch {}
                        }
                        setEditingPlaylist({ ...editingPlaylist, cover_url: url, dominant_color: color });
                      }}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-xs font-mono text-zinc-300 focus:outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div
                      className="w-6 h-6 rounded-full border border-white/30 shadow-md"
                      style={{ backgroundColor: editingPlaylist.dominant_color || '#262626' }}
                    />
                    <span className="text-xs font-mono text-[#8c8c96]">Color Ambiental:</span>
                    <input
                      type="text"
                      value={editingPlaylist.dominant_color || '#262626'}
                      onChange={(e) => setEditingPlaylist({ ...editingPlaylist, dominant_color: e.target.value })}
                      className="w-24 h-8 px-2 bg-[#060608] border border-white/[0.1] rounded-lg text-xs font-mono text-white text-center"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Liner Notes */}
            <div className="space-y-3 pt-4 border-t border-white/[0.08]">
              <h3 className="text-xs font-mono uppercase tracking-widest text-[#8c8c96] flex items-center gap-2 font-semibold">
                <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
                <span>3. Liner Notes & Memoria Conceptual</span>
              </h3>

              <textarea
                rows={4}
                value={editingPlaylist.story || ''}
                onChange={(e) => setEditingPlaylist({ ...editingPlaylist, story: e.target.value })}
                placeholder="Escribe la historia detrás de este ciclo o lanzamiento..."
                className="w-full px-4 py-3 bg-[#060608] border border-white/[0.1] rounded-xl text-sm text-white focus:outline-none focus:border-cyan-400 font-sans leading-relaxed"
              />
            </div>

            {/* 4. Enlaces y Etiquetas */}
            <div className="space-y-4 pt-4 border-t border-white/[0.08]">
              <h3 className="text-xs font-mono uppercase tracking-widest text-[#8c8c96] flex items-center gap-2 font-semibold">
                <Tag className="w-3.5 h-3.5 text-cyan-400" />
                <span>4. Plataformas & Etiquetas</span>
              </h3>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                    Enlace de la Playlist en Spotify:
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      placeholder="https://open.spotify.com/playlist/..."
                      value={editingPlaylist.spotify_url || ''}
                      onChange={(e) => setEditingPlaylist({ ...editingPlaylist, spotify_url: e.target.value })}
                      className="w-full sm:flex-1 min-w-0 h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-xs font-mono text-zinc-300 focus:outline-none focus:border-[#1db954]"
                    />
                    <button
                      type="button"
                      onClick={handleImportFromSpotify}
                      disabled={importingSpotify || !editingPlaylist.spotify_url}
                      className="h-10 px-4 rounded-xl bg-[#1db954] hover:bg-[#1ed760] disabled:bg-[#1db954]/20 disabled:text-zinc-500 disabled:cursor-not-allowed text-black font-semibold text-xs font-mono transition-colors inline-flex items-center justify-center gap-1.5 flex-shrink-0 whitespace-nowrap"
                    >
                      {importingSpotify ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Cargando...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>Cargar datos</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                      Enlace en YouTube:
                    </label>
                    <input
                      type="url"
                      placeholder="https://music.youtube.com/playlist?list=..."
                      value={editingPlaylist.youtube_url || ''}
                      onChange={(e) => setEditingPlaylist({ ...editingPlaylist, youtube_url: e.target.value })}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-xs font-mono text-zinc-300 focus:outline-none focus:border-cyan-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1.5">
                      Etiquetas / Géneros (separadas por coma):
                    </label>
                    <input
                      type="text"
                      placeholder="TUNE TRACKER, METAL, ROCK"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-xs font-mono text-zinc-300 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 5. Editor completo del Tracklist */}
            <div className="space-y-4 pt-4 border-t border-white/[0.08]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-mono uppercase tracking-widest text-[#8c8c96] flex items-center gap-2 font-semibold">
                    <Music className="w-3.5 h-3.5 text-cyan-400" />
                    <span>5. Editor de Tracklist (Singles, TBA, Reordenar y Notas)</span>
                  </h3>
                  <p className="text-xs text-[#6e6e78] font-sans mt-0.5">
                    Añade, edita, elimina o arrastra canciones para reordenar. Marca adelantos como <strong className="text-cyan-300">Single</strong> o pistas secretas como <strong className="text-zinc-300">TBA</strong>.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleRecalculateStreams}
                  disabled={recalculatingStreams || !(editingPlaylist.tracks && editingPlaylist.tracks.length > 0)}
                  className="h-8 px-3.5 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/25 text-[11px] font-mono text-cyan-200 disabled:opacity-40 transition-colors inline-flex items-center gap-1.5 flex-shrink-0 self-start sm:self-auto whitespace-nowrap"
                >
                  {recalculatingStreams ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>{recalculatingStreams ? 'Calculando...' : 'Recalcular streams'}</span>
                </button>
              </div>

              <AdminTrackEditor
                playlistId={editingPlaylist.id}
                tracks={editingPlaylist.tracks || []}
                allPlaylists={playlists}
                onChange={(tracks) => setEditingPlaylist({ ...editingPlaylist, tracks })}
              />
            </div>

            {/* Barra inferior de guardado y eliminación */}
            <div className="pt-6 border-t border-white/[0.08] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 w-full">
              <div>
                {!isCreating && (
                  <button
                    type="button"
                    onClick={() => handleDeletePlaylist(editingPlaylist)}
                    disabled={deletingId === editingPlaylist.id}
                    className="h-10 px-4 rounded-xl sm:rounded-full bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 hover:text-red-300 text-xs font-mono transition-colors inline-flex items-center justify-center gap-2 w-full sm:w-auto"
                  >
                    {deletingId === editingPlaylist.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>Eliminar Lanzamiento</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={confirmCloseForm}
                  className="h-10 px-5 rounded-xl sm:rounded-full bg-[#16161d] border border-white/[0.08] text-xs font-mono uppercase text-[#a0a0aa] hover:text-white transition-colors inline-flex items-center justify-center"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-6 rounded-xl sm:rounded-full bg-white text-black font-bold text-xs font-mono uppercase tracking-wider hover:bg-zinc-200 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 shadow-[0_0_16px_rgba(255,255,255,0.2)]"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{saving ? 'Guardando...' : 'Guardar Cambios'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ======================================================== */}
      {/* PESTAÑA: LANZAMIENTOS */}
      {/* ======================================================== */}
      {adminTab === 'playlists' && !isFormOpen && (
        <div className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between pb-4 border-b border-white/[0.08] gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-bold uppercase font-mono tracking-wider text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-cyan-400 flex-shrink-0" />
                <span className="truncate">Lanzamientos ({playlists.length})</span>
              </h2>
              <p className="text-xs text-[#8c8c96] font-sans mt-0.5">
                Publica selecciones, anuncia álbumes próximos o guarda borradores privados.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleCreate('published')}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-4 rounded-full bg-white text-black font-semibold text-xs font-mono hover:bg-zinc-200 transition-colors whitespace-nowrap"
              >
                <span className="text-base leading-none">+</span>
                <span>Nueva playlist</span>
              </button>
              <button
                type="button"
                onClick={() => handleCreate('announced')}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-full bg-cyan-400/12 border border-cyan-400/35 text-cyan-300 font-semibold text-xs font-mono hover:bg-cyan-400/20 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Anunciar álbum</span>
              </button>
              <button
                type="button"
                onClick={() => setTuneTrackerModalOpen(true)}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-full bg-[#0d0d12] border border-cyan-400/25 hover:border-cyan-400/55 text-xs font-mono text-cyan-200 hover:text-white transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-cyan-400" />
                <span>Borrador Tune Tracker</span>
              </button>
              <button
                type="button"
                onClick={() => exportCatalogJson(playlists)}
                className="h-9 inline-flex items-center justify-center gap-1.5 px-3.5 rounded-full bg-[#0d0d12] border border-white/[0.08] hover:border-white/20 text-xs font-mono text-[#a0a0aa] hover:text-white transition-colors whitespace-nowrap"
                title="Descargar respaldo JSON del catálogo"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Backup</span>
              </button>
              <button
                type="button"
                onClick={loadPlaylists}
                disabled={syncing}
                className="h-9 inline-flex items-center justify-center gap-2 px-3.5 rounded-full bg-[#0d0d12] border border-white/[0.08] hover:border-white/20 text-xs font-mono text-[#a0a0aa] hover:text-white transition-colors whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 flex-shrink-0 ${syncing ? 'animate-spin' : ''}`} />
                <span>Sincronizar</span>
              </button>
            </div>
          </div>

          {/* Filtros de estado en Estudio */}
          {playlists.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {([
                { key: 'ALL', label: `Todas (${counts.all})` },
                { key: 'published', label: `Publicadas (${counts.published})` },
                { key: 'announced', label: `Anunciadas (${counts.announced})` },
                { key: 'draft', label: `Borradores (${counts.draft})` },
              ] as const).map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusFilter(tab.key)}
                  className={`h-8 px-3 rounded-full text-[11px] font-mono border transition-colors whitespace-nowrap flex-shrink-0 ${
                    statusFilter === tab.key
                      ? 'bg-white text-black border-white font-semibold'
                      : 'bg-[#0d0d12] border-white/[0.08] text-[#9a9aa6] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          <div className="space-y-3.5">
            {filteredAdminPlaylists.length > 0 ? (
              filteredAdminPlaylists.map((playlist) => {
                const tracks = playlist.tracks || [];
                const totalStreams = tracks.filter(t => !t.is_tba).reduce((acc, t) => acc + (t.plays || 0), 0);
                const notesCount = tracks.filter(t => !t.is_tba && t.notes && t.notes.trim().length > 0).length;
                const singlesCount = tracks.filter(t => !t.is_tba && t.is_single).length;
                const status = playlist.status || 'published';

                return (
                  <div
                    key={playlist.id}
                    className={`p-4 sm:p-5 rounded-2xl bg-[#0d0d12] border transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl ${
                      status === 'announced'
                        ? 'border-cyan-400/25 hover:border-cyan-400/45'
                        : status === 'draft'
                          ? 'border-amber-400/20 hover:border-amber-400/40'
                          : 'border-white/[0.08] hover:border-white/[0.18]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                      <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-black border border-white/10 flex-shrink-0 flex items-center justify-center">
                        <PlaylistArtwork
                          playlist={playlist}
                          compact
                          hoverScale={false}
                          sizes="64px"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono uppercase text-[#8c8c96]">
                          {status === 'announced' && (
                            <span className="px-2 py-0.5 rounded-full bg-cyan-400/15 border border-cyan-400/35 text-cyan-300 font-semibold">
                              Próximamente
                            </span>
                          )}
                          {status === 'draft' && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 font-semibold inline-flex items-center gap-1">
                              <Lock className="w-2.5 h-2.5" />
                              Borrador
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-white/[0.08] text-white">
                            {playlist.release_type || 'Semestral'}
                          </span>
                          {playlist.source_draft_key && (
                            <span className="px-2 py-0.5 rounded-full bg-cyan-400/10 border border-cyan-400/25 text-cyan-300">
                              Sync {playlist.source_draft_key}
                            </span>
                          )}
                          {playlist.expected_release_label && status === 'announced' && (
                            <span className="text-cyan-300/80 truncate">{playlist.expected_release_label}</span>
                          )}
                        </div>

                        <h3 className="text-base font-bold text-white font-sans truncate">
                          {playlist.title?.trim() || (status === 'announced' ? 'Próximo Lanzamiento' : 'Sin título')}
                          {status === 'announced' && (playlist.hide_title_tba || !playlist.title?.trim()) && (
                            <span className="ml-2 text-[10px] font-mono uppercase text-zinc-400 font-normal">
                              ({playlist.title?.trim() ? 'título oculto al público' : 'sin nombre público'})
                            </span>
                          )}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono text-[#7c7c88]">
                          <span className="tabular-nums">{tracks.length} canciones</span>
                          {singlesCount > 0 && (
                            <>
                              <span className="text-zinc-700">•</span>
                              <span className="text-cyan-300 tabular-nums">{singlesCount} {singlesCount === 1 ? 'single' : 'singles'}</span>
                            </>
                          )}
                          {totalStreams > 0 && (
                            <>
                              <span className="text-zinc-700">•</span>
                              <span className="text-cyan-400 inline-flex items-center gap-1 tabular-nums">
                                <Play className="w-2.5 h-2.5 fill-cyan-400" />
                                {totalStreams.toLocaleString('es-ES')} streams
                              </span>
                            </>
                          )}
                          {notesCount > 0 && (
                            <>
                              <span className="text-zinc-700">•</span>
                              <span className="text-zinc-300 tabular-nums">{notesCount} notas</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 xs:grid-cols-3 lg:flex items-center gap-2 w-full lg:w-auto flex-shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-white/[0.06]">
                      <Link
                        href={`/playlist/${playlist.slug}`}
                        className="h-9 px-3.5 rounded-xl lg:rounded-full bg-[#16161d] border border-white/[0.08] text-xs font-mono text-[#a0a0aa] hover:text-white hover:border-white/20 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Eye className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>Ver</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => handleEdit(playlist)}
                        className="h-9 px-4 rounded-xl lg:rounded-full bg-white text-black font-semibold text-xs font-mono uppercase tracking-wider hover:bg-zinc-200 transition-colors inline-flex items-center justify-center gap-1.5 shadow-[0_0_12px_rgba(255,255,255,0.18)] whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeletePlaylist(playlist)}
                        disabled={deletingId === playlist.id}
                        className="h-9 px-3.5 rounded-xl lg:rounded-full bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 hover:text-red-300 text-xs font-mono transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
                        title="Eliminar playlist"
                      >
                        {deletingId === playlist.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin flex-shrink-0" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5 flex-shrink-0" />
                        )}
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-20 px-6 text-center border border-dashed border-white/[0.08] rounded-2xl bg-[#0a0a0e] space-y-3">
                <Disc className="w-10 h-10 text-[#3a3a44] mx-auto" />
                <p className="font-mono text-xs text-[#8c8c96]">
                  {statusFilter === 'ALL'
                    ? 'No se encontraron playlists en la base de datos.'
                    : 'No hay lanzamientos en esta categoría.'}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* PESTAÑA: PERFIL DEL CURADOR */}
      {/* ======================================================== */}
      {adminTab === 'profile' && !isFormOpen && (
        <div className="max-w-3xl mx-auto bg-[#0d0d12] border border-white/[0.08] rounded-2xl p-5 sm:p-8 space-y-6 shadow-2xl">
          <div className="pb-4 border-b border-white/[0.08]">
            <h2 className="text-base font-bold uppercase font-mono tracking-wider text-white flex items-center gap-2">
              <Settings className="w-4 h-4 text-cyan-400" />
              <span>Perfil de Curador</span>
            </h2>
            <p className="text-xs text-[#8c8c96] font-sans mt-1">
              Personaliza tu presentación pública en Molva (guardado localmente en este navegador).
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-6">
            <div>
              <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-2">
                Foto de Perfil / Avatar:
              </label>
              <div className="flex flex-col xs:flex-row items-start xs:items-center gap-4 sm:gap-5">
                <div className="relative w-16 h-16 rounded-full overflow-hidden bg-black border border-white/20 flex-shrink-0 flex items-center justify-center">
                  {userProfile.avatarUrl ? (
                    <Image src={userProfile.avatarUrl} alt="Avatar" fill unoptimized={userProfile.avatarUrl.startsWith('data:')} className="object-cover" />
                  ) : (
                    <User className="w-7 h-7 text-[#50505a]" />
                  )}
                </div>

                <div className="space-y-2.5 flex-1 w-full min-w-0">
                  <input
                    type="file"
                    ref={avatarInputRef}
                    onChange={handleAvatarUpload}
                    accept="image/*"
                    className="hidden"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      className="h-9 px-4 rounded-full bg-[#16161d] border border-white/[0.1] hover:border-white/30 text-xs font-mono text-zinc-200 transition-colors inline-flex items-center gap-1.5"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Subir Foto</span>
                    </button>
                    {userProfile.avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setUserProfile((prev) => ({ ...prev, avatarUrl: '' }))}
                        className="h-9 px-3.5 rounded-full bg-[#16161d] border border-white/[0.08] text-xs font-mono text-[#8c8c96] hover:text-red-400 transition-colors"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                  <input
                    type="url"
                    placeholder="O pegar URL de imagen..."
                    value={userProfile.avatarUrl || ''}
                    onChange={(e) => setUserProfile({ ...userProfile, avatarUrl: e.target.value })}
                    className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-xs font-mono text-zinc-300 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1">
                  Nombre Público:
                </label>
                <input
                  type="text"
                  value={userProfile.displayName || ''}
                  onChange={(e) => setUserProfile({ ...userProfile, displayName: e.target.value })}
                  className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1">
                  Usuario (@):
                </label>
                <input
                  type="text"
                  disabled
                  value={userProfile.username}
                  className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.04] rounded-xl text-xs font-mono text-[#60606a] cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1">
                  Enlace de Spotify:
                </label>
                <input
                  type="url"
                  placeholder="https://open.spotify.com/user/..."
                  value={userProfile.spotifyUrl || ''}
                  onChange={(e) => setUserProfile({ ...userProfile, spotifyUrl: e.target.value })}
                  className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-xs font-mono text-zinc-300 focus:outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1">
                  Enlace de Last.fm:
                </label>
                <input
                  type="url"
                  placeholder="https://www.last.fm/user/Vrak_23"
                  value={userProfile.lastfmUrl || ''}
                  onChange={(e) => setUserProfile({ ...userProfile, lastfmUrl: e.target.value })}
                  className="w-full h-10 px-3.5 bg-[#060608] border border-white/[0.1] rounded-xl text-xs font-mono text-zinc-300 focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono uppercase text-[#8c8c96] mb-1">
                Biografía del Curador:
              </label>
              <textarea
                rows={3}
                value={userProfile.bio || ''}
                onChange={(e) => setUserProfile({ ...userProfile, bio: e.target.value })}
                className="w-full px-4 py-2.5 bg-[#060608] border border-white/[0.1] rounded-xl text-xs text-white focus:outline-none focus:border-cyan-400 font-sans"
              />
            </div>

            <div className="pt-4 border-t border-white/[0.08] flex justify-end">
              <button
                type="submit"
                className="w-full sm:w-auto h-10 px-6 rounded-xl sm:rounded-full bg-white text-black font-bold text-xs font-mono uppercase tracking-wider hover:bg-zinc-200 transition-colors inline-flex items-center justify-center gap-2 shadow-[0_0_12px_rgba(255,255,255,0.2)]"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar Cambios</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
