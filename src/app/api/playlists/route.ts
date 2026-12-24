import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isRequestAuthenticated } from '@/lib/auth';

const DEFAULT_SUPABASE_URL = 'https://znbihwazambtwjwizmsn.supabase.co';
const DEFAULT_ANON_KEY = 'sb_publishable_C7JjbD4TMFzBGysYO835GQ_s1rRzvm-';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function getSupabase() {
  const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/^["']|["']$/g, '');
  const envKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim().replace(/^["']|["']$/g, '');

  const url = (envUrl && envUrl.startsWith('https://')) ? envUrl : DEFAULT_SUPABASE_URL;
  const key = (envKey && (envKey.startsWith('sb_publishable_') || envKey.startsWith('eyJ')))
    ? envKey
    : DEFAULT_ANON_KEY;

  return createClient(url, key);
}

function sanitizeRowForPublic(row: any) {
  const molva = row?.settings?.molva || {};
  const isAnnounced = molva.status === 'announced';
  const hideTitle = isAnnounced && Boolean(molva.hide_title_tba);

  const rawTracks = Array.isArray(row.selected_tracks) ? row.selected_tracks : [];
  const sanitizedTracks = rawTracks.map((t: any, idx: number) => {
    const trackId = t.id || t.uri || `track-${row.id}-${idx + 1}`;
    const meta = molva.trackMeta?.[trackId] || {};
    const isTba = Boolean(t.is_tba || meta.is_tba);

    if (!isTba) return t;

    return {
      id: trackId,
      name: 'Pista por anunciar',
      title: 'Pista por anunciar',
      artist: 'TBA',
      album: '',
      duration_ms: 0,
      plays: 0,
      notes: '',
      is_tba: true,
      is_single: false,
      is_featured: false,
    };
  });

  return {
    ...row,
    selected_tracks: sanitizedTracks,
    settings: {
      ...row.settings,
      playlist_name: hideTitle ? 'Próximo Lanzamiento' : row.settings?.playlist_name,
      molva: {
        ...molva,
        ...(hideTitle ? { title: 'Próximo Lanzamiento', story: '' } : {}),
      },
    },
  };
}

export async function GET(req: NextRequest) {
  try {
    const isAdmin = isRequestAuthenticated(req);
    let supabase = getSupabase();

    let { data: rows, error } = await supabase
      .from('spotitracker_curator')
      .select('*')
      .order('updated_at', { ascending: false });

    // Si la clave del entorno de Vercel falló por "Invalid API key", reintentar con la clave pública verificada
    if (error && (error.message.includes('Invalid API key') || error.code === 'PGRST301')) {
      console.warn('Clave de Supabase en Vercel inválida, aplicando clave de respaldo garantizada.');
      supabase = createClient(DEFAULT_SUPABASE_URL, DEFAULT_ANON_KEY);
      const retry = await supabase
        .from('spotitracker_curator')
        .select('*')
        .order('updated_at', { ascending: false });
      rows = retry.data;
      error = retry.error;
    }

    if (error) {
      console.error('Error obteniendo spotitracker_curator en /api/playlists:', error);
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    const filteredRows = isAdmin
      ? (rows || [])
      : (rows || [])
          .filter((row: any) => row?.settings?.molva?.status !== 'draft')
          .map(sanitizeRowForPublic);

    const response = NextResponse.json({
      success: true,
      rows: filteredRows,
    });

    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');

    return response;
  } catch (err: any) {
    console.error('Excepción en /api/playlists:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error del servidor al obtener playlists.' },
      { status: 500 }
    );
  }
}
