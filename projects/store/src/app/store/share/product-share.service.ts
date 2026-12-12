import { Injectable } from '@angular/core';
import { StoreProductShare } from '../store.models';

export type ProductShareOutcome = 'shared' | 'copied' | 'cancelled' | 'failed';

type ShareNavigator = Navigator & {
  canShare?: (data?: ShareData) => boolean;
  share?: (data?: ShareData) => Promise<void>;
};

/**
 * Native-first product sharing with graceful fallbacks.
 *
 * WhatsApp cannot be opened directly on its Status screen from the web. Mobile
 * gets the native share sheet (WhatsApp is usually the first target); desktop
 * and unsupported browsers fall back to copying the caption + reseller link.
 */
@Injectable({ providedIn: 'root' })
export class ProductShareService {
  async share(share: StoreProductShare): Promise<ProductShareOutcome> {
    const nav = typeof navigator !== 'undefined' ? navigator as ShareNavigator : null;
    if (nav?.share) {
      let file: File | null = null;
      try {
        file = await this.statusCard(share);
      } catch {
        file = null;
      }
      try {
        if (file && nav.canShare?.({ files: [file] })) {
          await nav.share({
            title: share.title,
            text: share.caption,
            files: [file],
          });
          return 'shared';
        }
        await nav.share({
          title: share.title,
          text: share.caption,
        });
        return 'shared';
      } catch (error) {
        if ((error as { name?: string })?.name === 'AbortError') return 'cancelled';
      }
    }

    const text = share.caption.includes(share.shareUrl)
      ? share.caption
      : `${share.caption}\n${share.shareUrl}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return 'copied';
      }
    } catch {
      /* fall through to WhatsApp */
    }
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer',
    );
    return 'shared';
  }

  private async statusCard(share: StoreProductShare): Promise<File | null> {
    if (!share.image || typeof document === 'undefined') return null;
    const response = await fetch(share.image, { mode: 'cors', credentials: 'omit' });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) return null;
    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = await this.loadImage(objectUrl);
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1920;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;

      ctx.fillStyle = '#071a12';
      ctx.fillRect(0, 0, 1080, 1920);

      const imageBox = { x: 40, y: 120, w: 1000, h: 1180 };
      this.drawCover(ctx, image, imageBox.x, imageBox.y, imageBox.w, imageBox.h);

      const gradient = ctx.createLinearGradient(0, 1180, 0, 1920);
      gradient.addColorStop(0, 'rgba(7,26,18,0)');
      gradient.addColorStop(0.32, 'rgba(7,26,18,0.92)');
      gradient.addColorStop(1, '#071a12');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 1120, 1080, 800);

      ctx.fillStyle = '#7cf7b0';
      ctx.font = '700 34px Inter, system-ui, sans-serif';
      ctx.fillText('MARKETSPASE STORE', 72, 1370);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 68px Inter, system-ui, sans-serif';
      const titleLines = this.wrap(ctx, share.title.split('|')[0].trim(), 930);
      titleLines.slice(0, 2).forEach((line, index) => {
        ctx.fillText(line, 72, 1470 + index * 78);
      });

      const priceY = 1470 + Math.min(titleLines.length, 2) * 78 + 28;
      ctx.fillStyle = '#7cf7b0';
      ctx.font = '800 62px Inter, system-ui, sans-serif';
      ctx.fillText(share.priceLabel, 72, priceY);

      ctx.fillStyle = '#d7e7de';
      ctx.font = '500 34px Inter, system-ui, sans-serif';
      ctx.fillText(`Shop from ${share.storeName}`, 72, priceY + 66);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 32px Inter, system-ui, sans-serif';
      ctx.fillText('Tap the link to order', 72, 1820);

      const out = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((value) => resolve(value), 'image/jpeg', 0.92);
      });
      if (!out) return null;
      return new File([out], `marketspase-${share.productId}.jpg`, { type: 'image/jpeg' });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Image could not be loaded'));
      image.src = src;
    });
  }

  private drawCover(
    ctx: CanvasRenderingContext2D,
    image: HTMLImageElement,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const sourceWidth = image.naturalWidth || 1;
    const sourceHeight = image.naturalHeight || 1;
    const scale = Math.max(width / sourceWidth, height / sourceHeight);
    const drawWidth = sourceWidth * scale;
    const drawHeight = sourceHeight * scale;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 42);
    ctx.clip();
    ctx.drawImage(
      image,
      x + (width - drawWidth) / 2,
      y + (height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
    ctx.restore();
  }

  private wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const words = String(text ?? '').split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth || !current) {
        current = next;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }
}
