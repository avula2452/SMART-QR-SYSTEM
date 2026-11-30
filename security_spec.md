# Security Specification & Threat Model (`security_spec.md`)

## 1. Data Invariants
1. **Default Deny**: All paths under `/databases/{database}/documents` default to `allow read, write: if false`.
2. **Verified Identity & Anti-Escalation**:
   - All write operations require a verified Google user (`request.auth != null && request.auth.token.email_verified == true`).
   - User profiles (`/users/{userId}`) cannot contain `role` or `isAdmin` fields; `/admins/{userId}` cannot be written from client SDKs.
   - Admin access is derived strictly from `/admins/$(request.auth.uid)` existence OR the bootstrapped verified admin email (`avula2452@gmail.com` with `email_verified == true`).
3. **Catalog Integrity (`/tables`, `/menuItems`)**:
   - Menu items and tables contain zero PII and can only be created, updated, or deleted by verified admins (`isAdmin()`).
4. **Order Ownership & Lifecycle Integrity (`/orders/{orderId}`)**:
   - An order cannot be created unless `customerUid == request.auth.uid`, the referenced `/tables/{tableId}` exists and is active, `status == 'PENDING'`, `paymentStatus == 'UNPAID'`, `totalAmount > 0`, and `createdAt == request.time && updatedAt == request.time`.
   - `allow get` and `allow list` on `/orders/{orderId}` strictly enforce `isAdmin() || (isVerifiedUser() && resource.data.customerUid == request.auth.uid)` with zero `get()` calls in `allow list`.
   - Guests can only update their own active order to confirm UPI payment (`paymentStatus: 'UNPAID' -> 'PAID'` and `updatedAt == request.time`).
   - Kitchen/admin updates enforce valid status state transitions (`PENDING -> PREPARING/READY/SERVED/CANCELLED`, `PREPARING -> READY/SERVED/CANCELLED`, `READY -> SERVED/CANCELLED`) and terminal state locking (`SERVED` and `CANCELLED` cannot transition).
   - Immutable fields (`orderNumber`, `tableId`, `tableNumber`, `tableSlug`, `customerUid`, `totalAmount`, `itemCount`, `itemSummary`, `createdAt`) cannot be altered after creation.
5. **Relational Subcollection Atomicity (`/orders/{orderId}/items/{itemId}`)**:
   - Line items must belong to an order (`existsAfter(/databases/$(database)/documents/orders/$(orderId))`), match `customerUid == request.auth.uid`, reference an existing `/menuItems/{menuItemId}` (`exists(...)`), and have `quantity` in `[1, 50]` and `priceAtOrder > 0`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Identity Spoofing on Order Create**: Authenticated user `uid_attacker` creates `/orders/ORD-999` with `customerUid: "uid_victim"`.
2. **Unverified Email Bypass**: User with `token.email_verified == false` (even matching admin email) attempts to write `/menuItems/item-1`.
3. **Shadow / Ghost Field Injection on Order Create**: Attacker creates `/orders/ORD-999` with extra field `isAdminApproved: true`.
4. **Pre-Paid Order Spoofing on Create**: Attacker creates `/orders/ORD-999` with `status: "SERVED"` or `paymentStatus: "PAID"` on creation.
5. **Orphaned Order / Inactive Table Injection**: Attacker creates `/orders/ORD-999` referencing non-existent `tableId: "table-999"`.
6. **Client Timestamp Forgery**: Attacker creates `/orders/ORD-999` with backdated `createdAt` instead of `request.time`.
7. **PII / Order Scraping via Blanket List**: Non-admin user `uid_attacker` lists `/orders` without constraining `customerUid == "uid_attacker"`.
8. **Cross-User Payment Tampering**: Non-admin user `uid_attacker` updates `/orders/ORD-101` owned by `uid_victim` to `paymentStatus: "PAID"`.
9. **Customer Status Bypass (Tier Violation)**: Non-admin order owner attempts to update `status: "SERVED"` or `totalAmount: 1` on their own order.
10. **Terminal State Re-opening**: Admin or user attempts to transition an order from `SERVED` or `CANCELLED` back to `PENDING`.
11. **Self-Assigned Admin Privilege Escalation**: Attacker creates `/admins/uid_attacker` or writes `isAdmin: true` inside `/users/uid_attacker`.
12. **Resource Poisoning / Invalid ID**: Attacker writes `/orders/../../bad_id` or a `specialNotes` string exceeding `300` characters or `menuItems` with `price: -50`.
