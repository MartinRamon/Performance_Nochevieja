import type {
  BingoEvent, CardRow, ClaimedCard, EventPatch, Item, ItemPatch, NewItem, PublicEvent, UploadContext,
} from '../types';
import type { LiveLink } from '../live';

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
  listItems(eventId: string): Promise<Item[]>;
  /** Al dejar de estar aprobado, el elemento pierde su número de bola; si se aprueba con
   * los cartones ya generados, recibe un número libre al azar. */
  updateItem(id: string, patch: ItemPatch): Promise<void>;
  /** Reasigna el número de bola de un elemento aprobado; si lo tenía otro, se intercambian. */
  setBallNumber(itemId: string, ball: number): Promise<void>;
  deleteItem(id: string): Promise<void>;
  /** URL reproducible (firmada o local) para previsualizar en moderación. */
  mediaUrl(path: string): Promise<string>;
  /** Descarga completa del fichero (precarga del bombo). */
  downloadMedia(path: string): Promise<Blob>;
  /** Crea semilla y cartones y reparte al azar los números 1–90 entre el contenido aprobado. */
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
  /** Asigna el siguiente cartón digital libre. `totem` es opcional (null: sin tótem). */
  claimCard(slug: string, playerName: string, totem?: string | null): Promise<ClaimedCard>;
  /** Cambia el tótem de un cartón: el jugador con su clave o el organizador (token null). */
  setCardTotem(slug: string, card: number, token: string | null, totem: string | null): Promise<void>;

  // ---- Tiempo real ----
  /** Canal en tiempo real. TV ('host'): escucha la sala y publica en el bombo.
   * Móvil ('player'): escucha el bombo y envía a la sala. Nunca lanza: los fallos
   * se notifican como estado 'offline'. */
  openLive(slug: string, role: 'host' | 'player'): LiveLink;
}

export class BackendError extends Error {}
