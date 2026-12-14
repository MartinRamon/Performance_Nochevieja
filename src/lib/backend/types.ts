import type {
  BingoEvent, CardRow, Category, EventPatch, Item, ItemPatch, NewItem, PublicEvent, UploadContext,
} from '../types';

/** Límite por fichero del plan gratuito de Supabase (50 MB). */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export interface Backend {
  readonly mode: 'supabase' | 'demo';

  // ---- Administración ----
  adminSession(): Promise<{ email: string } | null>;
  adminSignIn(email: string, password: string): Promise<void>;
  adminSignOut(): Promise<void>;
  listEvents(): Promise<BingoEvent[]>;
  createEvent(name: string, slug: string): Promise<BingoEvent>;
  getEvent(slug: string): Promise<BingoEvent>;
  updateEvent(id: string, patch: EventPatch): Promise<void>;
  listCategories(eventId: string): Promise<Category[]>;
  addCategory(eventId: string, name: string): Promise<void>;
  renameCategory(id: string, name: string): Promise<void>;
  deleteCategory(id: string): Promise<void>;
  listItems(eventId: string): Promise<Item[]>;
  updateItem(id: string, patch: ItemPatch): Promise<void>;
  deleteItem(id: string): Promise<void>;
  /** URL reproducible (firmada o local) para previsualizar en moderación. */
  mediaUrl(path: string): Promise<string>;
  /** Descarga completa del fichero (precarga del bombo). */
  downloadMedia(path: string): Promise<Blob>;
  /** Congela categorías (las que tienen contenido aprobado), crea semilla y cartones. */
  freezeEvent(eventId: string, numCards: number): Promise<void>;
  unfreezeEvent(eventId: string): Promise<void>;
  listCards(eventId: string): Promise<CardRow[]>;
  /** Reserva un rango de cartones como impresos para que no se asignen en digital. */
  markPrinted(eventId: string, from: number, to: number): Promise<void>;

  // ---- Público ----
  getPublicEvent(slug: string): Promise<PublicEvent>;
  getUploadContext(slug: string, code: string): Promise<UploadContext>;
  uploadMedia(blob: Blob, ext: string, contentType: string): Promise<string>;
  submitItem(slug: string, code: string, item: NewItem): Promise<void>;
  claimCard(slug: string, playerName: string): Promise<number>;
}

export class BackendError extends Error {}
