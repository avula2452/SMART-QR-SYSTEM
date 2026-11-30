import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BLUEPRINT_LIMITS } from './src/lib/order-logic';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  entities: Record<string, { required: string[] }>;
  firestore: Record<string, unknown>;
};

test('firestore.rules begins with deny-all safety net and covers every blueprint path', () => {
  assert.ok(
    rulesContent.includes('allow read, write: if false;'),
    'Expected global deny-all fallback rule'
  );
  for (const collectionPath of [
    '/tables/{tableId}',
    '/menuItems/{menuItemId}',
    '/orders/{orderId}',
    '/orders/{orderId}/items/{itemId}',
    '/users/{userId}',
    '/admins/{userId}',
  ]) {
    assert.ok(
      collectionPath in blueprint.firestore,
      `Blueprint missing path ${collectionPath}`
    );
  }
  assert.ok(rulesContent.includes('match /tables/{tableId}'));
  assert.ok(rulesContent.includes('match /menuItems/{menuItemId}'));
  assert.ok(rulesContent.includes('match /orders/{orderId}'));
  assert.ok(rulesContent.includes('match /items/{itemId}'));
  assert.ok(rulesContent.includes('match /users/{userId}'));
  assert.ok(rulesContent.includes('match /admins/{userId}'));
});

test('Dirty Dozen boundary invariants are enforced in firestore.rules', () => {
  // Vector: Unauthenticated / unverified write rejection
  assert.ok(rulesContent.includes('request.auth != null'));
  assert.ok(rulesContent.includes('request.auth.token.email_verified == true'));

  // Vector: Admin allowlist cannot be written by clients
  assert.ok(rulesContent.includes('allow list, create, update, delete: if false;'));

  // Vector: Orders require server timestamps, PENDING initial status, UNPAID initial payment
  assert.ok(rulesContent.includes("incoming().status == 'PENDING'"));
  assert.ok(rulesContent.includes("incoming().paymentStatus == 'UNPAID'"));
  assert.ok(rulesContent.includes('incoming().createdAt == request.time'));
  assert.ok(rulesContent.includes('incoming().updatedAt == request.time'));

  // Vector: Immutable order core fields + state transition locking
  assert.ok(rulesContent.includes('hasImmutableOrderCoreFields()'));
  assert.ok(rulesContent.includes("existing().status != 'SERVED'"));
  assert.ok(rulesContent.includes("existing().status != 'CANCELLED'"));

  // Vector: Atomic subcollection integrity via existsAfter/getAfter
  assert.ok(rulesContent.includes('existsAfter(/databases/$(database)/documents/orders/$(orderId))'));
  assert.ok(rulesContent.includes('getAfter(/databases/$(database)/documents/orders/$(orderId))'));
});

test('Client IDs and order numbers match blueprint regex patterns', () => {
  assert.equal(BLUEPRINT_LIMITS.ID_PATTERN.test('item-12-1732920000000'), true);
  assert.equal(BLUEPRINT_LIMITS.ID_PATTERN.test('../evil'), false);
  assert.equal(BLUEPRINT_LIMITS.SLUG_PATTERN.test('table-1'), true);
  assert.equal(BLUEPRINT_LIMITS.SLUG_PATTERN.test('Table_1'), false);
  assert.equal(BLUEPRINT_LIMITS.ORDER_NUMBER_PATTERN.test('ORD-101'), true);
  assert.equal(BLUEPRINT_LIMITS.ORDER_NUMBER_PATTERN.test('ORD-ABC'), false);
});
