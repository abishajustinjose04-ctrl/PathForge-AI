# PathForge AI — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **User Profile Isolation (PII Protection)**: A `users/{userId}` document contains PII (`email`) and may only be read (`get`), created, or updated by the verified authenticated owner (`request.auth.uid == userId`). Collection-wide `list` on `users` is strictly denied.
2. **Student Ownership**: Every `students/{studentId}` record has an immutable `ownerId` matching `request.auth.uid`. Users may only `get`, `list`, `create`, `update`, or `delete` students where `ownerId == request.auth.uid`.
3. **Archived Student Locking**: Once a `students/{studentId}` document transitions to `status == 'archived'`, profile fields cannot be mutated; only status restoration or deletion is permitted if explicitly allowed, or terminal locking prevents further edits.
4. **Master Gate on Subcollections**: An assessment, resume analysis, career recommendation, learning roadmap, admission conversation, eligibility check, or document checklist under `students/{studentId}/...` cannot exist unless the parent `students/{studentId}` document exists and is owned by `request.auth.uid`.
5. **Relational Integrity on AI Sessions**: Every `aiSessions/{sessionId}` document must reference an existing `studentId` owned by `request.auth.uid`.
6. **Temporal & Key Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`. All documents reject unknown ("shadow") keys via `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.
7. **Admission Subcollection Isolation**: Admission conversations (`admissionConversations`), eligibility history (`admissionEligibilityChecks`), and document checklists (`admissionChecklists`) enforce `ownerId == request.auth.uid`, `studentId == studentId`, `isVerifiedUser()`, and bounded arrays/strings.
8. **Interview Preparation Subcollection Isolation**: Interview question sets (`interviewQuestionSets`), practice sessions (`interviewPracticeSessions`), evaluations (`interviewEvaluations`), and mock interviews (`mockInterviews`) enforce `ownsStudent(studentId)`, `ownerId == request.auth.uid`, `studentId == studentId`, `isVerifiedUser()`, `request.time` timestamp validation, and strict `keys().hasOnly` / `affectedKeys().hasOnly` checks.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: Any operation with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified == false` attempting create/update -> `PERMISSION_DENIED`.
3. **Cross-Tenant User Profile Read**: User B attempting `get(/users/userA)` -> `PERMISSION_DENIED`.
4. **Users Collection Scrape**: Authenticated user attempting `list(/users)` -> `PERMISSION_DENIED`.
5. **Student Owner Spoofing**: User A creating `/students/s1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: Creating `/students/s1` or admission documents with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: Creating `/students/` with invalid ID `"bad$id.."` or 200-char ID -> `PERMISSION_DENIED`.
8. **Client Timestamp Forgery**: Creating `/students/s1` with `createdAt: Timestamp(2020-01-01)` -> `PERMISSION_DENIED`.
9. **Immutable Owner Mutation**: Updating `/students/s1` or `/students/s1/admissionConversations/c1` changing `ownerId` or `studentId` -> `PERMISSION_DENIED`.
10. **Orphan Subcollection Creation**: Creating `/students/nonexistent/assessments/a1` or `/students/nonexistent/admissionEligibilityChecks/e1` -> `PERMISSION_DENIED`.
11. **Cross-Owner Subcollection Read**: User B reading `/students/userAStudent/admissionConversations/c1` -> `PERMISSION_DENIED`.
12. **Unbounded String/Array Poisoning**: Creating admission conversation with >40 messages or `fullName` of 5,000 characters -> `PERMISSION_DENIED`.

