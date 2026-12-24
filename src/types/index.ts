export type ReleaseType = 'Semestral' | 'LP' | 'EP' | 'Single' | 'Mixtape' | 'Compilación' | 'Sesión';
export type ReleaseStatus = 'published' | 'announced' | 'draft';

export interface Track {
  id: string;
  playlist_id: string;
  position: number;
  title: string;
  artist: string;
  album?: string;
  duration_ms?: number;
  notes?: string;
  plays?: number; // Streams acumulados en Tune Tracker
  uri?: string;
  spotify_track_id?: string;
  youtube_video_id?: string;
  // Metadatos editoriales / despliegue tipo álbum real
  is_single?: boolean;
  single_release_date?: string;
  is_tba?: boolean; // Pista por anunciar / oculta en álbumes anunciados
  is_featured?: boolean; // Pista clave / destacada
  // Enriquecimiento desde Tune Tracker
  cover_url?: string;
  first_played?: string;
  is_surge_or_peak?: boolean;
  is_past_stage?: boolean;
}

export interface Playlist {
  id: string;
  slug: string;
  title: string;
  description?: string;
  story?: string; // Liner notes / Memoria conceptual del lanzamiento
  cover_url?: string;
  dominant_color?: string;
  spotify_url?: string;
  youtube_url?: string;
  tags?: string[];

  // Estado de publicación / despliegue tipo álbum
  status?: ReleaseStatus;
  expected_release_label?: string; // Ej: "Verano 2027", "Por confirmar"
  hide_title_tba?: boolean; // Ocultar título real públicamente mientras está anunciado
  use_collage_cover?: boolean; // Mostrar collage 2x2 automático en lugar de Portada TBA si no hay cover_url
  featured_track_id?: string;
  source_draft_key?: string; // Ej: "2027-1" vinculado a spotitracker_profile.state.curatorDrafts

  // Metadatos de Lanzamiento tipo Álbum / Semestral
  release_date: string; // Fecha de creación / lanzamiento (YYYY-MM-DD o ISO)
  release_type: ReleaseType;
  catalog_number?: string;
  upcoming_album?: string;

  // Metadatos específicos de ciclo y rango de streams de Tune Tracker
  cycle_year?: string;
  cycle_half?: string;
  period_str?: string;
  range_start?: string; // YYYY-MM-DD (ej. 2026-12-01)
  range_end?: string;   // YYYY-MM-DD (ej. 2026-12-15 o 2026-12-20)
  target_count?: number;

  // Metadatos del Creador / Curador (Vrak)
  creator_id?: string;
  creator_username: string;
  creator_name?: string;
  creator_avatar?: string;

  created_at: string;
  updated_at: string;
  tracks?: Track[];
}

export interface UserProfile {
  id?: string;
  username: string;
  displayName?: string;
  email?: string;
  bio?: string;
  avatarUrl?: string;
  spotifyUrl?: string;
  lastfmUrl?: string;
  joined_at?: string;
}
