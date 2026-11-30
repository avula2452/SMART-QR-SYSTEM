import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatINR,
  generateNextOrderNumber,
  calculateOrderTotal,
  canTransitionOrderStatus,
  buildUpiPaymentUri,
  formatElapsedMinutes,
  calculateTodayRevenue,
  sortMenuItemsByCategory,
} from './order-logic';

test('formatINR formats Indian Rupees cleanly without trailing decimals for integers', () => {
  assert.equal(formatINR(280), '₹280');
  assert.equal(formatINR(1250), '₹1,250');
  assert.equal(formatINR(145.5), '₹145.50');
});

test('generateNextOrderNumber starts at ORD-101 and increments above max existing', () => {
  assert.equal(generateNextOrderNumber([]), 'ORD-101');
  assert.equal(generateNextOrderNumber(['ORD-101', 'ORD-102']), 'ORD-103');
  assert.equal(generateNextOrderNumber(['ORD-105', 'ORD-102']), 'ORD-106');
});

test('calculateOrderTotal computes exact server-side total and rejects invalid quantities', () => {
  const total = calculateOrderTotal([
    { menuItemId: 1, quantity: 2, unitPrice: 90 },
    { menuItemId: 2, quantity: 1, unitPrice: 45 },
  ]);
  assert.equal(total, 225);

  assert.throws(() =>
    calculateOrderTotal([{ menuItemId: 1, quantity: 0, unitPrice: 90 }])
  );
  assert.throws(() =>
    calculateOrderTotal([{ menuItemId: 1, quantity: -2, unitPrice: 90 }])
  );
});

test('canTransitionOrderStatus enforces valid kitchen workflow transitions', () => {
  assert.equal(canTransitionOrderStatus('PENDING', 'PREPARING'), true);
  assert.equal(canTransitionOrderStatus('PREPARING', 'READY'), true);
  assert.equal(canTransitionOrderStatus('READY', 'SERVED'), true);
  assert.equal(canTransitionOrderStatus('SERVED', 'PENDING'), false);
  assert.equal(canTransitionOrderStatus('CANCELLED', 'PREPARING'), false);
  assert.equal(canTransitionOrderStatus('PENDING', 'CANCELLED'), true);
});

test('buildUpiPaymentUri produces valid sanitized upi://pay URL', () => {
  const uri = buildUpiPaymentUri({ orderNumber: 'ORD-103', amount: 345 });
  assert.ok(uri.startsWith('upi://pay?'));
  assert.ok(uri.includes('tr=ORD-103'));
  assert.ok(uri.includes('am=345.00'));
  assert.ok(uri.includes('cu=INR'));
});

test('formatElapsedMinutes formats seconds and minutes cleanly', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatElapsedMinutes(new Date(now - 45_000), now), '45s');
  assert.equal(formatElapsedMinutes(new Date(now - 185_000), now), '3m 05s');
});

test('calculateTodayRevenue excludes cancelled and previous-day orders', () => {
  const now = new Date('2026-11-29T18:00:00');
  const yesterday = new Date('2026-11-28T22:00:00');
  const res = calculateTodayRevenue(
    [
      { totalAmount: 280, status: 'PENDING', createdAt: now },
      { totalAmount: 340, status: 'SERVED', createdAt: now },
      { totalAmount: 500, status: 'CANCELLED', createdAt: now },
      { totalAmount: 900, status: 'SERVED', createdAt: yesterday },
    ],
    now
  );
  assert.equal(res.revenue, 620);
  assert.equal(res.count, 2);
});

test('sortMenuItemsByCategory orders Starters -> Mains -> Beverages -> Desserts', () => {
  const sorted = sortMenuItemsByCategory([
    { id: 1, category: 'Desserts' },
    { id: 2, category: 'Beverages' },
    { id: 3, category: 'Starters' },
    { id: 4, category: 'Mains' },
  ]);
  assert.deepEqual(
    sorted.map((i) => i.category),
    ['Starters', 'Mains', 'Beverages', 'Desserts']
  );
});
