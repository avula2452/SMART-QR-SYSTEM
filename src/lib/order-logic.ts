export const MENU_CATEGORIES = ['Starters', 'Mains', 'Beverages', 'Desserts'] as const;
export type MenuCategory = (typeof MENU_CATEGORIES)[number];

export const ORDER_STATUSES = ['PENDING', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ['UNPAID', 'PAID'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const NEXT_KITCHEN_STATUS: Record<string, OrderStatus | null> = {
  PENDING: 'PREPARING',
  PREPARING: 'READY',
  READY: 'SERVED',
  SERVED: null,
  CANCELLED: null,
};

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
}

export function generateNextOrderNumber(existingNumbers: string[]): string {
  let maxNum = 100;
  for (const code of existingNumbers) {
    const match = /^ORD-(\d+)$/.exec(code.trim().toUpperCase());
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `ORD-${maxNum + 1}`;
}

export interface PricedLineInput {
  menuItemId: number;
  quantity: number;
  unitPrice: number;
}

export function calculateOrderTotal(lines: PricedLineInput[]): number {
  const sum = lines.reduce((acc, line) => {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
      throw new Error(`Invalid quantity for item ${line.menuItemId}`);
    }
    if (!Number.isFinite(line.unitPrice) || line.unitPrice < 0) {
      throw new Error(`Invalid price for item ${line.menuItemId}`);
    }
    return acc + line.unitPrice * line.quantity;
  }, 0);
  return Math.round(sum * 100) / 100;
}

export function isValidOrderStatus(status: string): status is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(status);
}

export function isValidPaymentStatus(status: string): status is PaymentStatus {
  return (PAYMENT_STATUSES as readonly string[]).includes(status);
}

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  if (to === 'CANCELLED' && from !== 'SERVED') return true;
  const allowed: Record<OrderStatus, OrderStatus[]> = {
    PENDING: ['PREPARING', 'READY', 'SERVED', 'CANCELLED'],
    PREPARING: ['READY', 'SERVED', 'CANCELLED'],
    READY: ['SERVED', 'CANCELLED'],
    SERVED: [],
    CANCELLED: [],
  };
  return allowed[from]?.includes(to) ?? false;
}

export function buildUpiPaymentUri(params: {
  payeeVpa?: string;
  payeeName?: string;
  orderNumber: string;
  amount: number;
}): string {
  const vpa = params.payeeVpa ?? 'tadkaandtable@okicici';
  const pn = params.payeeName ?? 'Tadka and Table Canteen';
  const safeOrder = params.orderNumber.replace(/[^A-Za-z0-9-_]/g, '');
  const safeAmount = Math.max(0, Math.round(params.amount * 100) / 100).toFixed(2);
  const query = new URLSearchParams({
    pa: vpa,
    pn,
    tr: safeOrder,
    tn: `Order ${safeOrder}`,
    am: safeAmount,
    cu: 'INR',
  });
  return `upi://pay?${query.toString()}`;
}

export function formatElapsedMinutes(createdAt: Date | string, nowMs: number = Date.now()): string {
  const createdMs = typeof createdAt === 'string' ? new Date(createdAt).getTime() : createdAt.getTime();
  if (!Number.isFinite(createdMs)) return '0m';
  const diffSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

export function getCategoryImage(category: string): string {
  switch (category) {
    case 'Starters':
      return '/images/cat-starters.jpg';
    case 'Mains':
      return '/images/cat-mains.jpg';
    case 'Beverages':
      return '/images/cat-beverages.jpg';
    case 'Desserts':
      return '/images/cat-desserts.jpg';
    default:
      return '/images/cat-mains.jpg';
  }
}

export function calculateTodayRevenue(
  orders: Array<{ totalAmount: number; status: string; createdAt: Date | string }>,
  referenceNow: Date = new Date()
): { revenue: number; count: number } {
  const startOfDay = new Date(referenceNow);
  startOfDay.setHours(0, 0, 0, 0);
  const startMs = startOfDay.getTime();

  let revenue = 0;
  let count = 0;
  for (const order of orders) {
    const createdMs =
      typeof order.createdAt === 'string' ? new Date(order.createdAt).getTime() : order.createdAt.getTime();
    if (createdMs >= startMs && order.status !== 'CANCELLED') {
      revenue += order.totalAmount;
      count += 1;
    }
  }
  return { revenue: Math.round(revenue * 100) / 100, count };
}

export function sortMenuItemsByCategory<T extends { category: string; id: number }>(
  items: T[]
): T[] {
  const rank = new Map<string, number>(
    MENU_CATEGORIES.map((cat, index) => [cat, index])
  );
  return [...items].sort((a, b) => {
    const ra = rank.get(a.category) ?? 99;
    const rb = rank.get(b.category) ?? 99;
    if (ra !== rb) return ra - rb;
    return a.id - b.id;
  });
}

