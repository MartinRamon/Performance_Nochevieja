import { formatBytes, kindOf, normalizeMime } from './media';
import type { ItemKind } from './types';

/** Límite razonable por lote para no saturar la memoria del móvil con miniaturas/blobs. */
export const MAX_BATCH_FILES = 20;

export interface AcceptedFile {
  file: File;
  kind: ItemKind;
}

export interface RejectedFile {
  name: string;
  reason: string;
}

/** Valida una selección de ficheros (galería múltiple o drag & drop) respetando el tope del lote. */
export function partitionBatchFiles(
  files: readonly File[],
  existingCount: number,
  maxBytes: number,
  maxBatch = MAX_BATCH_FILES,
): { accepted: AcceptedFile[]; rejected: RejectedFile[]; truncated: number } {
  const accepted: AcceptedFile[] = [];
  const rejected: RejectedFile[] = [];
  let truncated = 0;

  for (const f of files) {
    const k = kindOf(f);
    if (!k) {
      rejected.push({ name: f.name, reason: 'Formato no admitido. Usa imagen, vídeo o audio.' });
      continue;
    }
    if (k !== 'image') {
      if (!normalizeMime(f)) {
        rejected.push({ name: f.name, reason: `Formato no admitido (${f.type || f.name}).` });
        continue;
      }
      if (f.size > maxBytes) {
        rejected.push({
          name: f.name,
          reason: `Ocupa ${formatBytes(f.size)}; el máximo es ${formatBytes(maxBytes)}.`,
        });
        continue;
      }
    }
    if (existingCount + accepted.length >= maxBatch) {
      truncated++;
      continue;
    }
    accepted.push({ file: f, kind: k });
  }

  return { accepted, rejected, truncated };
}

/** Genera títulos numerados a partir de un título base para los huecos vacíos de un lote. */
export function fillEmptyTitles(titles: readonly string[], baseTitle: string, maxLen = 60): string[] {
  const base = baseTitle.trim();
  if (!base) return [...titles];
  const emptyCount = titles.filter((t) => !t.trim()).length;
  if (emptyCount === 0) return [...titles];
  let idx = 0;
  return titles.map((t) => {
    if (t.trim()) return t;
    idx++;
    if (emptyCount === 1) return base.slice(0, maxLen);
    const suffix = ` (${idx})`;
    return `${base.slice(0, Math.max(1, maxLen - suffix.length))}${suffix}`;
  });
}
