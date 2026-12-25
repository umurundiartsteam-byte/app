# Security Specification — UMURUNDI ART MANAGER

## 1. Data Invariants
1. **Identity Integrity**: Every user-authored record (`posts`, `comments`, `likes`, `membershipRequests`, `messages`) must match `request.auth.uid` on creation and never allow spoofing another UID.
2. **PII Isolation**: Member email, phone, and address live strictly inside `/members/{uid}/private/contact`, never in `/members/{uid}`, and are readable/writable only by `uid == request.auth.uid` or verified admin.
3. **Privilege Escalation Prevention**: Users cannot assign themselves `admin`/`super_admin` roles, modify `/admins/{uid}`, or approve their own `/membershipRequests/{requestId}`.
4. **Confidential Finances**: `/finances/{txId}` is strictly readable and writable only by verified admins (`pequenakiduga1@gmail.com` with `email_verified == true` or verified `/admins/{uid}` document).
5. **Query-Enforced List Boundaries**: Every `allow list` checks `resource.data` (e.g., `visibility == 'public'` for unauthenticated public view, `applicantUid == request.auth.uid || isAdmin()` for applications, `visibility == 'channel' || senderUid == uid || recipientUid == uid || isAdmin()` for messages).
6. **Temporal & Volumetric Bounds**: Every string validates `.size() <= N`, arrays validate `.size() <= MAX` and first-element type, timestamps enforce `request.time`, and IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Admin Escalation**: `POST /admins/{attackerUid}` with `{ uid: attackerUid, role: "super_admin" }` by non-admin.
2. **Role Tampering on Profile**: `PATCH /members/{attackerUid}` changing `role` from `"member"` to `"super_admin"`.
3. **Spoofed Post Author**: `POST /posts/p1` with `authorUid: "victim_uid"`.
4. **Shadow Field Injection**: `POST /posts/p1` containing extra key `isVerified: true`.
5. **PII Read Leak**: `GET /members/{victimUid}/private/contact` by another authenticated non-admin user.
6. **Finance Snooping**: `GET /finances` or `POST /finances/tx1` by a regular `member` or `artist`.
7. **Self-Approved Membership**: `PATCH /membershipRequests/req1` by applicant changing `status` to `"approved"`.
8. **Spoofed Admin Email**: Token with `email: "pequenakiduga1@gmail.com"` and `email_verified: false`.
9. **ID Poisoning**: `POST /posts/{150-char-invalid-id}` with spaces/symbols.
10. **Unbounded Text Payload**: `POST /posts/p2` with `content` length > 2000 characters.
11. **Backdated Timestamp**: `POST /posts/p3` with client-forged `createdAt` instead of `serverTimestamp()`.
12. **Cross-User DM Read**: `GET /messages/m1` where `visibility == "direct"` and caller is neither `senderUid`, `recipientUid`, nor admin.
