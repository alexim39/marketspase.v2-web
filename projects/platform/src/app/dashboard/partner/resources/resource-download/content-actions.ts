/** Clipboard, WhatsApp and image-download helpers for the content library. */

export async function copyText(value: string): Promise<boolean> {
  const text = String(value ?? '');
  if (!text) return false;

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path below.
  }

  if (typeof document === 'undefined') return false;

  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    return copied;
  } catch {
    return false;
  }
}

export function openWhatsApp(value: string): void {
  const text = encodeURIComponent(String(value ?? ''));
  window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
}

export function messageWithLink(description: string, link: string): string {
  return `${String(description ?? '').trim()}\n\nStart here: ${link}`;
}

export function captionWithLink(title: string, link: string): string {
  return `${String(title ?? '').trim()}\n\n${link}`;
}

export function safeFileName(title: string): string {
  const base = String(title ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${base || 'marketspase-image'}.jpg`;
}

/**
 * Download an image through a blob so the browser saves it instead of opening
 * a new tab. Falls back to a direct anchor when the fetch is blocked.
 */
export async function downloadImageFile(url: string, title: string): Promise<boolean> {
  const fileName = safeFileName(title);

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Image request failed: ${response.status}`);
    const blob = await response.blob();
    const objectUrl = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
    return true;
  } catch {
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      anchor.target = '_blank';
      anchor.rel = 'noopener';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch {
      // Nothing else we can do; the caller shows the failure message.
    }
    return false;
  }
}
