export function sanitizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidIdString(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function validateAttachmentFile(file: File): { valid: boolean; error?: string } {
  const allowedExtensions = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.txt', '.md', '.zip', '.png', '.jpg'];
  const maxBytes = 5 * 1024 * 1024;
  const lower = file.name.toLowerCase();
  const hasAllowedExt = allowedExtensions.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return { valid: false, error: 'Unsupported file type. Allowed: PDF, DOCX, PPTX, TXT, PNG, JPG, ZIP.' };
  }
  if (file.size > maxBytes) {
    return { valid: false, error: 'File size exceeds 5 MB limit.' };
  }
  return { valid: true };
}

export function formatCsvCell(value: string | number | boolean | undefined): string {
  const str = String(value ?? '');
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}
