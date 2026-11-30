# Bassify Hub — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **User Profiles (`/users/{userId}`)**:
   - Only the owning user or an admin can read a user document (`PII` isolation for `email`).
   - Users can only create their own document (`uid == request.auth.uid`) with `role == 'user'`. Self-assigning `role: 'admin'` is strictly forbidden.
   - `uid`, `email`, `role`, `joinedDate`, and `createdAt` are immutable for standard users.
   - `bookmarks` is bounded to at most 200 string IDs.
2. **Catalog Items (`/items/{itemId}`), Music Albums (`/albums/{albumId}`), and Songs (`/songs/{songId}`)**:
   - Only verified admins (`request.auth.token.email_verified == true` and admin marker or bootstrapped verified admin email) can create, update, or delete items, albums, and songs.
   - Every song must reference an existing parent album (`exists(/databases/$(database)/documents/albums/$(incoming().albumId))`) on creation.
   - Public queries must filter on `visibility == 'public'`.
3. **Interaction Subcollections (`/items/{itemId}/comments/{commentId}`, `/items/{itemId}/likes/{userId}`, `/items/{itemId}/comments/{commentId}/likes/{userId}`, `/songs/{songId}/likes/{userId}`)**:
   - All writes require a verified signed-in user (`request.auth.token.email_verified == true`).
   - Parent document existence is enforced via `exists(...)` (Master Gate).
   - Identity integrity: `authorUid` or `uid` must strictly equal `request.auth.uid`.
   - Like document IDs must equal `request.auth.uid` so a user can have at most one like per item/comment/song.
4. **Community Chat (`/chatMessages/{messageId}`)**:
   - Only verified signed-in users can post messages, with `authorUid == request.auth.uid`, `isAdmin == isAdmin()`, and `createdAt == request.time`.
5. **Reports (`/reports/{reportId}`)**:
   - Verified users can create reports with initial `status == 'pending'` and `reportedByUid == request.auth.uid`.
   - Only the reporter or an admin can read/list a report.
   - Only an admin can update report status (`reviewed`, `dismissed`, `action_taken`). Once in terminal state (`dismissed` or `action_taken`), only an admin can override.
6. **Moderation Settings (`/settings/{settingId}`)**:
   - Only admins can create or update moderation configuration.

## 2. Dirty Dozen Attack Payloads (Expected: `PERMISSION_DENIED`)
1. **Privilege Escalation on User Create**: Creating `/users/attackerUid` with `{ role: "admin", ... }`.
2. **Role Mutation on User Update**: Updating `/users/attackerUid` changing `role` from `"user"` to `"admin"`.
3. **Ghost Field / Shadow Update**: Updating `/users/attackerUid` with an extra field `{ isVerifiedAdmin: true }`.
4. **Cross-User PII Read**: Authenticated user A reading `/users/userB`.
5. **Unverified Admin Email Spoof**: Request with `email: "grupobassify@gmail.com"` and `email_verified: false` creating `/items/fakeItem`.
6. **ID Poisoning**: Creating `/items/<1500-char-junk-id>` or `/items/bad$id`.
7. **Author Spoofing on Comment**: Creating `/items/item1/comments/c1` with `authorUid: "someoneElse"`.
8. **Orphaned Song**: Creating `/songs/s1` with non-existent `albumId: "missingAlbum"`.
9. **Client Timestamp Forgery**: Creating `/chatMessages/m1` with backdated `createdAt`.
10. **Blanket Report Scrape**: Non-admin listing `/reports` without `where('reportedByUid', '==', uid)`.
11. **Report Self-Resolution**: Standard user updating `/reports/rep1` to `{ status: "dismissed" }`.
12. **Unbounded Array / Resource Exhaustion**: Updating `/users/u1` with 250 bookmarks or a 5KB `name` string.
