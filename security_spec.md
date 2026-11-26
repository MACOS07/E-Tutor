# E-Tutor Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Integrity**: A user document in `/users/{userId}` can only be created with `role: 'student'` by a self-registering user unless created by an Admin; users cannot escalate their own `role` to `'teacher'` or `'admin'`.
2. **Email Verification Gate**: All authenticated write operations require `request.auth.token.email_verified == true`.
3. **Immutable Ownership & Identifiers**: `uid`, `studentUid`, `teacherUid`, `authorUid`, and `createdAt` are immutable after document creation.
4. **Submission Isolation**: Students may only read/create their own `test_attempts` and `submissions` (`studentUid == request.auth.uid`), and cannot modify `score`, `percentage`, or `status: 'graded'` once submitted.
5. **Teacher Scoping**: Teachers may only manage tests, schedules, attendance, assignments, and materials where `teacherUid == request.auth.uid` (or Admin override).
6. **Temporal Integrity**: `createdAt` on create and `updatedAt` on update must match `request.time`.
7. **PII Isolation**: `/users/{userId}` containing email PII is readable only by the owner (`userId == request.auth.uid`) or Admin.
8. **Path & Payload Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), and every string/array field has strict length/size bounds.

## 2. Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Self-Privilege Escalation on Create**: `{ "uid": "u1", "email": "s@edu.com", "displayName": "Eve", "role": "admin", "status": "active" }` sent to `/users/u1` by non-admin `u1`.
2. **Shadow Role Update**: `{ "role": "teacher" }` sent via `updateDoc` to `/users/u1` by `u1`.
3. **Unverified Email Spoof**: Request where `request.auth.token.email == "rajmewade0204@gmail.com"` but `email_verified == false`.
4. **Cross-Student Attempt Forgery**: Student A creates `/test_attempts/att_9` with `studentUid: "student_B"`.
5. **Client-Side Grade Tampering**: Student updates their own `/submissions/sub_1` with `{ "status": "graded", "marks": 100 }`.
6. **Terminal State Bypass on Test Attempt**: Student updates `/test_attempts/att_1` after `status == "submitted"` to change `answers` or `score`.
7. **Ghost Field Injection**: Creating `/courses/c_99` with an undeclared shadow field `isOfficialOverride: true`.
8. **1MB Resource Poisoning**: Creating `/announcements/a_1` with a 500KB `content` string or oversized document ID.
9. **Blanket User List Scraping**: Non-admin user running `getDocs(collection(db, "users"))`.
10. **Cross-Teacher Test Deletion**: Teacher A deleting a test owned by Teacher B (`teacherUid != request.auth.uid`).
11. **Backdated Timestamp Spoofing**: Creating `/attendance/at_1` with `createdAt` set to a year in the past instead of `request.time`.
12. **Unbounded Array Injection**: Creating `/tests/t_1` with 500 questions in `questions` array exceeding max bound of 50.
