# Plotline Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default-Deny Catch-All**: All paths not explicitly matched are denied.
2. **Owner-Only PII Isolation**: User email addresses live strictly under `/users/{userId}/private/{docId}` and are readable/writable only by `request.auth.uid == userId` with verified email.
3. **Graph Edge Integrity**: Every `/users/{userId}/graphEdges/{itemId}` document requires `data.uid == request.auth.uid`, valid bounded strings, valid status enum (`None`, `Want to Watch/Read`, `In Progress`, `Completed`), optional rating in `[1, 5]`, and server timestamp `updatedAt == request.time`.
4. **Bounded Lists**: Every `/users/{userId}/customLists/{listId}` document caps `itemIds.size() <= 50` and validates element type when non-empty.
5. **Path Variable Hardening**: All `{userId}`, `{docId}`, `{itemId}`, `{listId}` path parameters match `^[a-zA-Z0-9_-]+$` with length `<= 128`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/user123`.
2. Reading another user's private PII at `/users/victim/private/profile`.
3. Creating `/users/user123` with unverified email (`email_verified == false`).
4. Identity spoofing: writing `/users/user123/graphEdges/mov_dark` with `uid: "victim"`.
5. Shadow field injection: writing `/users/user123` with extra ghost field `isAdmin: true`.
6. Timestamp spoofing: creating a graph edge with client-supplied past timestamp (`updatedAt != request.time`).
7. Oversized string poisoning: `bio` > 300 chars or `review` > 500 chars.
8. Invalid ID poisoning: document ID containing `/` or > 128 chars.
9. Invalid status enum: writing `status: "ADMIN_OVERRIDE"` on a graph edge.
10. Unbounded array poisoning: `customLists` with `itemIds.size() > 50`.
11. Unauthorized collection list scraping across `/users` without owner gate.
12. Mutating immutable `uid` field during an `update` on `graphEdges` or `customLists`.
