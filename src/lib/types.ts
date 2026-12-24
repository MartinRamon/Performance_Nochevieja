export type ItemKind = 'image' | 'video' | 'audio' | 'text';
export type ItemStatus = 'pending' | 'approved' | 'rejected';

export interface EventSettings {
  imageSeconds: number; // tiempo de exposición de una imagen antes de revelar
  textSeconds: number; // tiempo de exposición de un texto
  revealSeconds: number; // tiempo que se muestra la bola revelada
  numberSeconds: number; // tiempo que se muestra una bola sin contenido asignado
  countdownSeconds: number; // cuenta atrás antes de cada bola
  maxClipSeconds: number; // duración máxima de un clip de vídeo/audio
  autoAdvance: boolean; // avance automático (modo mixto: se puede pausar)
}

export const DEFAULT_SETTINGS: EventSettings = {
  imageSeconds: 10,
  textSeconds: 10,
  revealSeconds: 6,
  numberSeconds: 4,
  countdownSeconds: 3,
  maxClipSeconds: 20,
  autoAdvance: true,
};

export interface BingoEvent {
  id: string;
  slug: string;
  name: string;
  upload_code: string;
  uploads_open: boolean;
  frozen: boolean;
  card_seed: string | null;
  num_cards: number;
  settings: EventSettings;
  created_at: string;
}

export interface Item {
  id: string;
  event_id: string;
  kind: ItemKind;
  title: string; // título corto (oculto hasta el revelado)
  ball_number: number | null; // 1..90; se asigna al azar al generar los cartones
  text_content: string | null;
  storage_path: string | null;
  /** Canción de Deezer (kind 'audio' sin fichero). Falta si la base de datos aún no se ha actualizado. */
  deezer_id?: number | null;
  thumb_path: string | null;
  mime: string | null;
  size_bytes: number | null;
  duration_s: number | null;
  clip_start: number | null;
  clip_end: number | null;
  status: ItemStatus;
  uploader_name: string | null;
  created_at: string;
}

export interface PublicEvent {
  slug: string;
  name: string;
  frozen: boolean;
  card_seed: string | null;
  num_cards: number;
}

export interface UploadContext {
  event_name: string;
  uploads_open: boolean;
  max_clip_seconds: number;
  /** La base de datos admite canciones de Deezer (falta en versiones anteriores del esquema). */
  songs?: boolean;
}

export interface CardRow {
  number: number;
  player_name: string | null;
  channel: 'digital' | 'impreso' | null;
  claimed_at: string | null;
  totem: string | null; // identificador del tótem elegido (catálogo en el frontend)
}

/** Resultado de pedir un cartón: el número y una clave privada del jugador que permite
 * cambiar después su tótem sin tener cuenta. */
export interface ClaimedCard {
  number: number;
  token: string;
}

/** Identificador de tótem: minúsculas, dígitos y guiones (mismo patrón que en SQL). */
export const TOTEM_ID_RE = /^[a-z0-9-]{1,24}$/;

export interface NewItem {
  kind: ItemKind;
  title: string;
  text_content: string | null;
  storage_path: string | null;
  /** Canción de Deezer (kind 'audio' sin fichero). Falta si la base de datos aún no se ha actualizado. */
  deezer_id?: number | null;
  thumb_path: string | null;
  mime: string | null;
  size_bytes: number | null;
  duration_s: number | null;
  clip_start: number | null;
  clip_end: number | null;
  uploader_name: string | null;
}

export type ItemPatch = Partial<Pick<Item, 'status' | 'title' | 'clip_start' | 'clip_end' | 'text_content'>>;
export type EventPatch = Partial<Pick<BingoEvent, 'name' | 'upload_code' | 'uploads_open' | 'settings'>>;
