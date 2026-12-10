import { productImage } from '../../product-display';
import { ProductInterface } from '../../monthly-purchase.service';
import type { Order } from '../purchases.component';

export type OrderTone = 'ok' | 'warn' | 'bad' | 'info';
export type TimelineState = 'done' | 'current' | 'waiting' | 'bad';

export type TimelineStep = {
  label: string;
  at: string | null;
  state: TimelineState;
  hint?: string;
};

export type OrderLine = {
  item: Order['products'][number];
  name: string;
  image: string;
  quantity: number;
  unitPrice: number;
  total: number;
  resale: boolean;
  retailPrice: number;
  margin: number;
};

export type OrderStatusMeta = {
  tone: OrderTone;
  label: string;
  title: string;
  message: string;
  icon: string;
};

const CANCELLED = ['Cancelled', 'Voided'];

export function orderNumber(order: Order): string {
  return order.orderNumber || `PRD-${String(order._id ?? '').slice(-6).toUpperCase()}`;
}

export function orderItemCount(order: Order): number {
  return (order.products ?? []).reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
}

export function orderItemName(item: Order['products'][number]): string {
  return item.product?.name || 'Product no longer available';
}

export function orderItemImage(item: Order['products'][number]): string {
  const product = item.product;
  if (!product) return '';
  return productImage(product as ProductInterface);
}

export function orderItemUnitPrice(item: Order['products'][number]): number {
  const price = Number(item.price ?? item.product?.price ?? 0);
  return Number.isFinite(price) ? price : 0;
}

export function orderItemTotal(item: Order['products'][number]): number {
  return orderItemUnitPrice(item) * (Number(item.quantity) || 0);
}

export function orderItemsSubtotal(order: Order): number {
  return (order.products ?? []).reduce((sum, item) => sum + orderItemTotal(item), 0);
}

export function orderTotal(order: Order): number {
  const total = Number(order.totalCost);
  return Number.isFinite(total) ? total : 0;
}

export function orderFees(order: Order): number {
  return Math.round((orderTotal(order) - orderItemsSubtotal(order)) * 100) / 100;
}

export function orderIsResale(order: Order): boolean {
  return order.saleMode === 'resale'
    || order.saleMode === 'mixed'
    || (order.products ?? []).some((item) => item.saleMode === 'resale');
}

export function orderIsCancelled(order: Order): boolean {
  return CANCELLED.includes(order.orderStatus);
}

export function orderResaleMargin(order: Order): number {
  return (order.products ?? []).reduce((sum, item) => {
    if (item.saleMode !== 'resale') return sum;
    const retail = Number(item.retailPrice) || 0;
    return sum + Math.max(retail - orderItemUnitPrice(item), 0) * (Number(item.quantity) || 0);
  }, 0);
}

export function orderEscrowLine(order: Order): { label: string; at: string | null } | null {
  const escrow = order.escrow;
  if (!escrow || !escrow.status || escrow.status === 'none') return null;
  if (escrow.status === 'released') {
    return { label: 'Supplier payout released', at: escrow.releasedAt ?? null };
  }
  if (escrow.status === 'refunded') {
    return { label: 'Supplier escrow refunded', at: escrow.refundedAt ?? null };
  }
  return {
    label: 'Supplier payout held for buyer protection',
    at: escrow.releaseAt ?? null,
  };
}

export function orderShippingLine(order: Order): string {
  const shipping = order.shipping;
  if (!shipping) return '';
  return [shipping.street, shipping.city, shipping.state, shipping.country]
    .filter(Boolean)
    .join(', ');
}

export function orderStatusTone(status: string): OrderTone {
  switch (String(status ?? '').toLowerCase()) {
    case 'fulfilled': return 'ok';
    case 'pending': return 'warn';
    case 'cancelled':
    case 'voided': return 'bad';
    default: return 'info';
  }
}

export function orderStatusLabel(status: string): string {
  const value = String(status ?? '').trim();
  if (!value) return 'Unknown';
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

export function orderStatusMeta(order: Order): OrderStatusMeta {
  const tone = orderStatusTone(order.orderStatus);
  const label = orderStatusLabel(order.orderStatus);

  if (tone === 'ok') {
    return {
      tone, label,
      title: 'Order fulfilled',
      message: 'This order is complete. Your items and delivery record stay here whenever you need them.',
      icon: 'check_circle',
    };
  }

  if (tone === 'bad') {
    return {
      tone, label,
      title: 'Order cancelled',
      message: 'This order was cancelled and the value was returned to your wallet. Contact support if anything looks wrong.',
      icon: 'cancel',
    };
  }

  if (tone === 'warn') {
    return {
      tone, label,
      title: 'Processing your order',
      message: 'Payment is confirmed and your order is being prepared. The timeline updates when delivery is fulfilled.',
      icon: 'schedule',
    };
  }

  return {
    tone, label,
    title: `Order ${label.toLowerCase()}`,
    message: 'We are tracking the latest update on this order for you.',
    icon: 'info',
  };
}

export function orderTimeline(order: Order): TimelineStep[] {
  const placed = order.createdAt ?? null;
  const decided = order.fulfilledAt ?? order.cancelledAt ?? order.decidedAt ?? null;

  if (orderIsCancelled(order)) {
    return [
      { label: 'Order placed', at: placed, state: 'done' },
      { label: 'Cancelled', at: decided, state: 'bad', hint: 'Returned to wallet' },
    ];
  }

  if (order.orderStatus === 'Fulfilled') {
    return [
      { label: 'Order placed', at: placed, state: 'done' },
      { label: 'Processing', at: null, state: 'done', hint: 'Completed' },
      { label: 'Fulfilled', at: decided, state: 'done' },
    ];
  }

  return [
    { label: 'Order placed', at: placed, state: 'done' },
    { label: 'Processing', at: null, state: 'current', hint: 'In progress' },
    { label: 'Fulfilled', at: null, state: 'waiting' },
  ];
}

export function orderLines(order: Order): OrderLine[] {
  return (order.products ?? []).map((item) => {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = orderItemUnitPrice(item);
    const retailPrice = Number(item.retailPrice) || 0;
    const resale = item.saleMode === 'resale';
    return {
      item,
      name: orderItemName(item),
      image: orderItemImage(item),
      quantity,
      unitPrice,
      total: unitPrice * quantity,
      resale,
      retailPrice,
      margin: resale ? Math.max(retailPrice - unitPrice, 0) * quantity : 0,
    };
  });
}

export function orderSearchText(order: Order): string {
  return [
    orderNumber(order),
    order.orderStatus,
    order.shipping?.fullName ?? '',
    order.shipping?.city ?? '',
    order.shipping?.state ?? '',
    ...(order.products ?? []).flatMap((item) => [
      item.product?.name ?? '',
      item.product?.category ?? '',
      item.saleMode ?? '',
    ]),
  ].join(' ').toLowerCase();
}

export function downloadOrderReceipt(order: Order): void {
  const rows = orderLines(order).map((line) => `
    <tr>
      <td>${escapeHtml(line.name)}</td>
      <td>${line.quantity}</td>
      <td>${money(line.unitPrice)}</td>
      <td>${money(line.total)}</td>
    </tr>`).join('');

  const fees = orderFees(order);
  const feesRow = fees === 0
    ? ''
    : `<p class="line"><span>${fees > 0 ? 'Delivery &amp; fees' : 'Discount'}</span><span>${money(Math.abs(fees))}</span></p>`;

  const resale = orderIsResale(order)
    ? `
      <div class="box">
        <strong>Resale purchase</strong>
        <p class="muted">Your margin at suggested retail: ${money(orderResaleMargin(order))}. This margin is yours when you sell; MarketSpase does not charge it.</p>
      </div>`
    : '';

  const shipping = order.shipping
    ? `
      <p>
        <strong>Deliver to</strong><br>
        ${escapeHtml(order.shipping.fullName || '')}<br>
        ${escapeHtml(orderShippingLine(order))}<br>
        ${escapeHtml(order.shipping.phone || '')}
      </p>
      ${order.shipping.notes ? `<p class="muted">“${escapeHtml(order.shipping.notes)}”</p>` : ''}`
    : '';

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Receipt ${escapeHtml(orderNumber(order))}</title>
<style>
  body { font-family: Arial, sans-serif; color: #111426; margin: 32px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .muted { color: #676c7e; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin: 18px 0; }
  th, td { text-align: left; border-bottom: 1px solid #e6e8f1; padding: 8px 6px; font-size: 13px; }
  th:last-child, td:last-child { text-align: right; }
  .line { display: flex; justify-content: space-between; margin: 3px 0; font-size: 13px; }
  .line.total { margin-top: 8px; padding-top: 8px; border-top: 1px solid #e6e8f1; font-size: 16px; font-weight: bold; }
  .box { border: 1px solid #e6e8f1; border-radius: 10px; padding: 12px 14px; margin: 14px 0; }
</style>
</head>
<body>
  <h1>MarketSpase receipt</h1>
  <p class="muted">Order ${escapeHtml(orderNumber(order))} &middot; ${escapeHtml(String(order.createdAt ?? '').slice(0, 10))} &middot; ${escapeHtml(order.orderStatus)}</p>
  <table>
    <thead><tr><th>Product</th><th>Qty</th><th>Unit</th><th>Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="line"><span>Items subtotal</span><span>${money(orderItemsSubtotal(order))}</span></p>
  ${feesRow}
  <p class="line total"><span>Total paid</span><span>${money(orderTotal(order))}</span></p>
  ${resale}
  <div class="box">${shipping || '<p class="muted">Delivery address not recorded on this order.</p>'}</div>
  <p class="muted">Paid from the MarketSpase wallet. Keep this receipt for your records.</p>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `marketspase-${orderNumber(order)}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function money(value: number): string {
  return `₦${Number(value || 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
