import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isRequestAuthenticated } from '@/lib/auth';

const DEFAULT_SUPABASE_URL = 'https://znbihwazambtwjwizmsn.supabase.co';
const DEFAULT_ANON_KEY = 'sb_publishable_C7JjbD4TMFzBGysYO835GQ_s1rRzvm-';

export const dynamic = 'force-dynamic';

function getSupabase(useDefault = false) {
  if (useDefault) {
    return createClient(DEFAULT_SUPABASE_URL, DEFAULT_ANON_KEY);
  }
  const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/^["']|["']$/g, '');
  const envKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim().replace(/^["']|["']$/g, '');

  const url = (envUrl && envUrl.startsWith('https://')) ? envUrl : DEFAULT_SUPABASE_URL;
  const key = (envKey && (envKey.startsWith('sb_publishable_') || envKey.startsWith('eyJ')))
    ? envKey
    : DEFAULT_ANON_KEY;

  return createClient(url, key);
}

export async function POST(req: NextRequest) {
  try {
    if (!isRequestAuthenticated(req)) {
      return NextResponse.json(
        { success: false, error: 'No autorizado. Inicia sesión en el Estudio.' },
        { status: 401 }
      );
    }

    const { id } = await req.json();

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'El id de la playlist es requerido.' },
        { status: 400 }
      );
    }

    let supabase = getSupabase();

    let { error } = await supabase
      .from('spotitracker_curator')
      .delete()
      .eq('id', id);

    if (error && (error.message.includes('Invalid API key') || error.code === 'PGRST301')) {
      supabase = getSupabase(true);
      const retry = await supabase
        .from('spotitracker_curator')
        .delete()
        .eq('id', id);
      error = retry.error;
    }

    if (error) {
      console.error('Error eliminando en spotitracker_curator:', error);
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error('Excepción en /api/playlist/delete:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Error del servidor al eliminar la playlist.' },
      { status: 500 }
    );
  }
}
