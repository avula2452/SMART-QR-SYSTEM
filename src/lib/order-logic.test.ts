import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLUEPRINT_LIMITS,
  buildItemSummary,
  buildUpiPaymentUri,
  calculateOrderTotal,
  calculateTodayRevenue,
  canTransitionOrderStatus,
  formatElapsedMinutes,
  formatINR,
  generateNextOrderNumber,
  sortMenuItemsByCategory,
  validateMenuItemInput,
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

test('calculateOrderTotal computes exact total and rejects out-of-bounds quantities or prices', () => {
  const total = calculateOrderTotal([
    { menuItemId: 'item-1', quantity: 2, unitPrice: 90 },
    { menuItemId: 'item-8', quantity: 1, unitPrice: 45 },
  ]);
  assert.equal(total, 225);

  assert.throws(() =>
    calculateOrderTotal([{ menuItemId: 'item-1', quantity: 0, unitPrice: 90 }])
  );
  assert.throws(() =>
    calculateOrderTotal([{ menuItemId: 'item-1', quantity: -2, unitPrice: 90 }])
  );
  assert.throws(() =>
    calculateOrderTotal([
      {
        menuItemId: 'item-1',
        quantity: BLUEPRINT_LIMITS.MAX_ITEM_QUANTITY + 1,
        unitPrice: 90,
      },
    ])
  );
  assert.throws(() =>
    calculateOrderTotal([{ menuItemId: 'item-1', quantity: 1, unitPrice: 0 }])
  );
});

test('buildItemSummary formats concise order line summaries within blueprint bounds', () => {
  const summary = buildItemSummary([
    { quantity: 1, name: 'Punjabi Samosa Duo' },
    { quantity: 2, name: 'Kulhad Masala Chai' },
  ]);
  assert.equal(summary, '1x Punjabi Samosa Duo, 2x Kulhad Masala Chai');

  const huge = buildItemSummary(
    Array.from({ length: 40 }, (_, i) => ({
      quantity: 1,
      name: `Very Long Canteen Specialty Dish Name ${i}`,
    }))
  );
  assert.ok(huge.length <= BLUEPRINT_LIMITS.ITEM_SUMMARY_MAX);
  assert.ok(huge.endsWith('...'));
});

test('validateMenuItemInput enforces dish bounds and defaults empty description safely', () => {
  const valid = validateMenuItemInput({
    name: '  Aloo Paratha  ',
    description: '',
    price: 120,
    category: 'Mains',
    prepTimeMins: 12,
    isVeg: true,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.name, 'Aloo Paratha');
    assert.ok(valid.data.description.length > 0);
  }

  const invalidName = validateMenuItemInput({
    name: 'A',
    description: 'Short',
    price: 100,
    category: 'Starters',
    prepTimeMins: 5,
    isVeg: true,
  });
  assert.equal(invalidName.ok, false);

  const invalidCategory = validateMenuItemInput({
    name: 'Masala Toast',
    description: 'Crispy toast',
    price: 80,
    category: 'Snacks',
    prepTimeMins: 5,
    isVeg: true,
  });
  assert.equal(invalidCategory.ok, false);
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
    { id: 'item-11', itemNumber: 11, category: 'Desserts' },
    { id: 'item-8', itemNumber: 8, category: 'Beverages' },
    { id: 'item-1', itemNumber: 1, category: 'Starters' },
    { id: 'item-4', itemNumber: 4, category: 'Mains' },
  ]);
  assert.deepEqual(
    sorted.map((i) => i.category),
    ['Starters', 'Mains', 'Beverages', 'Desserts']
  );
});
