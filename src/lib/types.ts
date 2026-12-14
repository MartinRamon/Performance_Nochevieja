export type ItemKind = 'image' | 'video' | 'audio' | 'text';
export type ItemStatus = 'pending' | 'approved' | 'rejected';

export interface EventSettings {
  imageSeconds: number; // tiempo de exposición de una imagen antes de revelar
  textSeconds: number; // tiempo de exposición de un texto
  revealSeconds: number; // tiempo que se muestra la bola revelada
  countdownSeconds: number; // cuenta atrás antes de cada bola
  maxClipSeconds: number; // duración máxima de un clip de vídeo/audio
  autoAdvance: boolean; // avance automático (modo mixto: se puede pausar)
}

export const DEFAULT_SETTINGS: EventSettings = {
  imageSeconds: 10,
  textSeconds: 10,
  revealSeconds: 6,
  countdownSeconds: 3,
  maxClipSeconds: 20,
  autoAdvance: true,
};

export interface CategoryRef {
  id: string;
  name: string;
}

export interface Category extends CategoryRef {
  event_id: string;
  sort: number;
}

export interface BingoEvent {
  id: string;
  slug: string;
  name: string;
  upload_code: string;
  uploads_open: boolean;
  frozen: boolean;
  card_seed: string | null;
  num_cards: number;
  card_categories: CategoryRef[] | null; // instantánea al congelar
  settings: EventSettings;
  created_at: string;
}

export interface Item {
  id: string;
  event_id: string;
  category_id: string;
  kind: ItemKind;
  title: string; // título corto de la bola (oculto hasta el revelado)
  text_content: string | null;
  storage_path: string | null;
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
  card_categories: CategoryRef[] | null;
}

export interface UploadContext {
  event_name: string;
  uploads_open: boolean;
  categories: CategoryRef[];
  max_clip_seconds: number;
}

export interface CardRow {
  number: number;
  player_name: string | null;
  channel: 'digital' | 'impreso' | null;
  claimed_at: string | null;
}

export interface NewItem {
  category_id: string;
  kind: ItemKind;
  title: string;
  text_content: string | null;
  storage_path: string | null;
  thumb_path: string | null;
  mime: string | null;
  size_bytes: number | null;
  duration_s: number | null;
  clip_start: number | null;
  clip_end: number | null;
  uploader_name: string | null;
}

export type ItemPatch = Partial<Pick<Item, 'status' | 'category_id' | 'title' | 'clip_start' | 'clip_end' | 'text_content'>>;
export type EventPatch = Partial<Pick<BingoEvent, 'name' | 'upload_code' | 'uploads_open' | 'settings'>>;
