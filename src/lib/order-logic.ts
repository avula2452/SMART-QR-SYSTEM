export const MENU_CATEGORIES = ['Starters', 'Mains', 'Beverages', 'Desserts'] as const;
export type MenuCategory = (typeof MENU_CATEGORIES)[number];

export const ORDER_STATUSES = ['PENDING', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ['UNPAID', 'PAID'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  SLUG_PATTERN: /^[a-z0-9-]+$/,
  ORDER_NUMBER_PATTERN: /^ORD-[0-9]+$/,
  NAME_MIN: 2,
  NAME_MAX: 80,
  DESCRIPTION_MIN: 1,
  DESCRIPTION_MAX: 300,
  CUSTOMER_NAME_MAX: 80,
  SPECIAL_NOTES_MAX: 300,
  ITEM_SUMMARY_MAX: 500,
  MAX_PRICE: 100000,
  MAX_PREP_MINS: 180,
  MAX_ITEM_QUANTITY: 50,
  MAX_ORDER_ITEMS: 50,
} as const;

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
  menuItemId: number | string;
  quantity: number;
  unitPrice: number;
}

export function calculateOrderTotal(lines: PricedLineInput[]): number {
  const sum = lines.reduce((acc, line) => {
    if (!Number.isInteger(line.quantity) || line.quantity <= 0 || line.quantity > BLUEPRINT_LIMITS.MAX_ITEM_QUANTITY) {
      throw new Error(`Invalid quantity for item ${line.menuItemId}`);
    }
    if (!Number.isFinite(line.unitPrice) || line.unitPrice <= 0 || line.unitPrice > BLUEPRINT_LIMITS.MAX_PRICE) {
      throw new Error(`Invalid price for item ${line.menuItemId}`);
    }
    return acc + line.unitPrice * line.quantity;
  }, 0);
  return Math.round(sum * 100) / 100;
}

export function buildItemSummary(
  lines: Array<{ quantity: number; name: string }>
): string {
  const raw = lines.map((l) => `${l.quantity}x ${l.name}`).join(', ');
  if (raw.length <= BLUEPRINT_LIMITS.ITEM_SUMMARY_MAX) return raw;
  return `${raw.slice(0, BLUEPRINT_LIMITS.ITEM_SUMMARY_MAX - 3)}...`;
}

export function validateMenuItemInput(input: {
  name: string;
  description: string;
  price: number;
  category: string;
  prepTimeMins: number;
  isVeg: boolean;
}): {
  ok: true;
  data: {
    name: string;
    description: string;
    price: number;
    category: MenuCategory;
    prepTimeMins: number;
    isVeg: boolean;
  };
} | { ok: false; error: string } {
  const name = input.name.trim().slice(0, BLUEPRINT_LIMITS.NAME_MAX);
  const category = input.category.trim();
  const rawDesc = input.description.trim();
  const description = (
    rawDesc.length > 0
      ? rawDesc
      : `Freshly prepared ${category ? category.toLowerCase() : 'canteen'} specialty.`
  ).slice(0, BLUEPRINT_LIMITS.DESCRIPTION_MAX);

  if (name.length < BLUEPRINT_LIMITS.NAME_MIN) {
    return { ok: false, error: 'Enter a dish name (at least 2 characters).' };
  }
  if (!(MENU_CATEGORIES as readonly string[]).includes(category)) {
    return { ok: false, error: 'Select a valid menu category.' };
  }
  if (!Number.isFinite(input.price) || input.price <= 0 || input.price > BLUEPRINT_LIMITS.MAX_PRICE) {
    return { ok: false, error: 'Enter a valid price in ₹ (greater than 0).' };
  }
  if (
    !Number.isInteger(input.prepTimeMins) ||
    input.prepTimeMins < 1 ||
    input.prepTimeMins > BLUEPRINT_LIMITS.MAX_PREP_MINS
  ) {
    return { ok: false, error: 'Prep time must be between 1 and 180 minutes.' };
  }

  return {
    ok: true,
    data: {
      name,
      description,
      price: Math.round(input.price * 100) / 100,
      category: category as MenuCategory,
      prepTimeMins: input.prepTimeMins,
      isVeg: Boolean(input.isVeg),
    },
  };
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

export function sortMenuItemsByCategory<
  T extends { category: string; itemNumber?: number; id: string | number }
>(items: T[]): T[] {
  const rank = new Map<string, number>(
    MENU_CATEGORIES.map((cat, index) => [cat, index])
  );
  return [...items].sort((a, b) => {
    const ra = rank.get(a.category) ?? 99;
    const rb = rank.get(b.category) ?? 99;
    if (ra !== rb) return ra - rb;
    const na = a.itemNumber ?? (typeof a.id === 'number' ? a.id : 0);
    const nb = b.itemNumber ?? (typeof b.id === 'number' ? b.id : 0);
    if (na !== nb) return na - nb;
    return String(a.id).localeCompare(String(b.id));
  });
}
