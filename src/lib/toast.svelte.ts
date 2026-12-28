// Notificaciones breves (toasts) con acción opcional de deshacer.

export type ToastTone = 'info' | 'ok' | 'warn' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
}

export interface ToastOptions {
  tone?: ToastTone;
  duration?: number;
  actionLabel?: string;
  onAction?: () => void;
}

let seq = 0;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

export const toasts = $state<ToastItem[]>([]);

export function dismissToast(id: number) {
  const t = timers.get(id);
  if (t) { clearTimeout(t); timers.delete(id); }
  const idx = toasts.findIndex((x) => x.id === id);
  if (idx >= 0) toasts.splice(idx, 1);
}

export function showToast(message: string, opts: ToastOptions = {}): number {
  const id = ++seq;
  const item: ToastItem = {
    id,
    message,
    tone: opts.tone ?? 'info',
    actionLabel: opts.actionLabel,
    onAction: opts.onAction,
  };
  toasts.push(item);
  if (toasts.length > 4) dismissToast(toasts[0].id);
  const ms = opts.duration ?? (opts.actionLabel ? 6000 : 3500);
  if (ms > 0) timers.set(id, setTimeout(() => dismissToast(id), ms));
  return id;
}
