# AutoDialer Firestore Security Specification

## 1. Data Invariants
1. **Strict Identity & Role Isolation**: A user can only create their own `/users/{userId}` document with `role == 'agent'` and `suspended == false` unless their verified Google email matches the bootstrapped admin (`theycallmedude09@gmail.com`). Regular users cannot read other users' PII or escalate their own role.
2. **Parent-Gated Contacts**: A contact in `/lists/{listId}/contacts/{contactId}` cannot be read or written unless the parent `/lists/{listId}` exists and the caller is an active admin, the list creator, or listed in `assignedTo`.
3. **Agent-Scoped Calls, Leads & Attachments**: Non-admin active members may only read, list, create, or update their own call logs (`agentId == request.auth.uid`), leads (`agentId == request.auth.uid`), and attachments (`uploadedBy == request.auth.uid`).
4. **Strict Keys, Types & Sizes**: Every document create enforces `hasAll` + `hasOnly` and every update uses explicit `affectedKeys().hasOnly(...)` action branches wrapped by `isValid[Entity](incoming())`. All strings have `.size()` upper bounds, arrays have `.size() <= MAX` bounds, and document IDs match `^[a-zA-Z0-9_\-]+$`.
5. **Temporal & Ownership Immutability**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update; ownership fields (`uid`, `createdBy`, `agentId`, `uploadedBy`) cannot be spoofed or altered by non-admins.
6. **Terminal State Protection**: Completed call logs cannot be arbitrarily modified by non-admins once their status is `'completed'`, except admins fixing records.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Role Self-Escalation**: Non-admin user creating `/users/{uid}` with `role: 'admin'`. -> DENIED.
2. **Unverified Admin Email Spoof**: Request with `email: 'theycallmedude09@gmail.com'` and `email_verified: false`. -> DENIED.
3. **Cross-User PII Read**: Agent A requesting `get` or `list` on `/users/{agentB}`. -> DENIED.
4. **Shadow Ghost Field Injection**: Creating a `/lists/{id}` document with an extra `isVerified: true` field. -> DENIED.
5. **Orphaned Contact Creation**: Creating `/lists/nonexistent/contacts/c1` where parent list does not exist. -> DENIED.
6. **ID Poisoning**: Attempting `create` on `/lists/..bad$id!` or a 200-char document ID. -> DENIED.
7. **Timestamp Forgery**: Creating a `/calls/{id}` doc with a backdated client timestamp instead of `request.time`. -> DENIED.
8. **Agent Spoofing on Calls**: Agent A creating `/calls/{id}` with `agentId: 'agentB'`. -> DENIED.
9. **Unauthorized Lead Query Scraping**: Agent A issuing unfiltered `list` on `/leads` containing Agent B's leads. -> DENIED.
10. **Immutable Owner Tampering**: Updating `/lists/{id}` to change `createdBy` to another UID. -> DENIED.
11. **Value Poisoning on Update**: Updating a lead's `notes` field with a 50,000-character string or boolean. -> DENIED.
12. **Non-Admin Settings Tampering**: Agent attempting to write `/workspaceSettings/config` to change team caller IDs. -> DENIED.
