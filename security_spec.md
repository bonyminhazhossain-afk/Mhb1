# Security Specification — DON'T STOP! – IMPOSSIBLE CHALLENGE

## 1. Data Invariants
1. Every document in `/leaderboards/{entryId}` is immutable after creation (`allow update, delete: if false`).
2. Every leaderboard entry must be created by a signed-in, email-verified user whose `request.auth.uid == incoming().playerId`.
3. No PII (`email`, `phone`, `address`) is ever permitted in `/leaderboards/{entryId}`.
4. All string IDs match `^[a-zA-Z0-9_\-]+$` and stay within `<= 128` characters.
5. `displayName` matches `^[a-zA-Z0-9 _\-!\.]+$` (1 to 24 chars), preventing script injection and oversized payloads.
6. Numeric scores, distances, and coins are strictly bounded integers (`score <= 5000000`, `distance <= 250000`, `coins <= 25000`).
7. Timestamps (`createdAt`, `updatedAt`) strictly equal `request.time`.
8. `/players/{userId}` is strictly private to the owner (`request.auth.uid == userId`). Blanket reads/lists are denied.
9. `allow list` on `/leaderboards` enforces `resource.data.mode` membership, `resource.data.score >= 0`, and `request.query.limit <= 50`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated create to `/leaderboards/abc123`.
2. Verified user creating `/leaderboards/abc123` with spoofed `playerId: "other-user"`.
3. Creating `/leaderboards/abc123` with shadow field `isAdmin: true`.
4. Creating `/leaderboards/abc123` with `email: "leak@example.com"`.
5. Creating `/leaderboards/abc123` with `score: 999999999` (out of range).
6. Creating `/leaderboards/abc123` with `displayName: "<script>alert(1)</script>"`.
7. Creating `/leaderboards/abc123` with client-supplied past timestamp `createdAt`.
8. Creating `/leaderboards/abc123` with invalid mode `"godmode"`.
9. Updating an existing `/leaderboards/abc123` document to inflate `score`.
10. Deleting an existing `/leaderboards/abc123` document.
11. Reading `/players/other-user` as an authenticated non-owner.
12. Listing `/players` collection to scrape user records.
