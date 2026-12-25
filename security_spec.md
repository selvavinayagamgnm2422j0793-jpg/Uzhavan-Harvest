# Security Specification — Uzhavan Harvest

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified document path is denied (`allow read, write: if false`).
2. **Identity Integrity**: Every user-owned document enforces `ownerId == request.auth.uid` (or `customerId`/`uid`) on create and immutability on update.
3. **Self-Assigned Role Prevention**: Standard users cannot create or update their own `role` to `admin` or set `blocked: false` on their profile if blocked.
4. **PII Isolation**: Emails, phone numbers, shipping addresses, and KYC metadata live strictly in `/users/{uid}/private/info`, `/farmerDocuments/{docId}`, and `/orders/{orderId}` restricted to owner/counterparty/admin.
5. **Verified Admin Gate**: Admin privileges check `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or verified runtime owner email (`request.auth.token.email == 'selvavinayagam603@gmail.com' && request.auth.token.email_verified == true`).
6. **Terminal Order Protection**: Once an order reaches `delivered` or `cancelled`, non-admin clients cannot mutate its status or payment status.
7. **Master Gate Sync**: Every `/aiSessions/{sessionId}/messages/{messageId}` read/write fetches the parent `/aiSessions/{sessionId}` document and verifies `ownerId == request.auth.uid`.
8. **Strict Query Enforcement**: `allow list` never permits blanket `isSignedIn()` reads on private collections; it explicitly constrains `resource.data`.
9. **No Ghost Fields & Strict Sizes**: All `create` calls check `hasAll` + `hasOnly`; all `update` calls check `affectedKeys().hasOnly(...)` and re-run `isValid[Entity]()`; all strings enforce `.size()`.
10. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time`.

## 2. Dirty Dozen Adversarial Payloads
1. **Privilege Escalation**: Customer writes `/users/{uid}` with `role: "admin"`. -> DENIED.
2. **Shadow Field Injection**: Farmer creates `/products/p1` with extra `approvedByAdmin: true`. -> DENIED.
3. **Cross-User PII Read**: Customer A reads `/users/{customerB}/private/info`. -> DENIED.
4. **Email Spoof**: Unverified token with `email: "selvavinayagam603@gmail.com", email_verified: false` updates `/settings/platform`. -> DENIED.
5. **ID Poisoning**: Creating `/products/` with a 300-character ID containing spaces/symbols. -> DENIED.
6. **Negative Price Attack**: Farmer updates `/products/p1` with `pricePerUnit: -50`. -> DENIED.
7. **Order Total Tampering**: Customer updates `/orders/o1` `totalAmount` after placement. -> DENIED.
8. **Terminal State Bypass**: Farmer updates a `delivered` order back to `confirmed`. -> DENIED.
9. **Cross-Tenant AI Chat Peek**: User B lists `/aiSessions/{userASession}/messages`. -> DENIED.
10. **Orphaned Review**: Customer writes `/reviews/r1` referencing nonexistent `productId`. -> DENIED.
11. **Unscoped Orders Scrape**: Authenticated user runs `getDocs(collection(db, 'orders'))` without owner filter. -> DENIED.
12. **Fake Timestamp Injection**: Client writes `/products/p1` with `createdAt: "2020-01-01"`. -> DENIED.
