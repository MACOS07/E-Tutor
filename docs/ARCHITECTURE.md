# E-Tutor — Architecture & Setup Guide

## 1. Project Folder Structure

```text
├── database/
│   └── etutor_schema.sql            # Normalized MySQL 8.0 relational schema (19 tables)
├── docs/
│   ├── ARCHITECTURE.md              # Architecture & setup guide
│   └── PHP_MYSQL_MIGRATION.md       # Guide for migrating to PHP 8 + MySQL PDO
├── src/
│   ├── assets/images/               # Generated visual assets
│   ├── components/
│   │   ├── admin/AdminDashboard.tsx # Admin portal (students, teachers, courses, reports)
│   │   ├── teacher/TeacherDashboard.tsx # Teacher portal (MCQs, attendance, grading, analytics)
│   │   ├── student/
│   │   │   ├── StudentDashboard.tsx # Student portal (schedule, materials, assignments, scores)
│   │   │   └── OnlineTestRunner.tsx # Timed MCQ test runner with auto-submit & scoring
│   │   ├── ErrorBoundary.tsx        # Structured Firestore & runtime error boundary
│   │   ├── LayoutShell.tsx          # Navy sidebar, topbar notifications & profile dropdown
│   │   ├── LoginPage.tsx            # Split-screen login, password reset & demo sandbox switcher
│   │   └── StudentProfileModal.tsx  # Printable student academic report with charts
│   ├── context/AuthDataContext.tsx  # Unified Demo Sandbox + Cloud Firestore provider
│   ├── data/demoSeed.ts             # Isolated demo dataset (1 admin, 3 teachers, 20 students)
│   ├── lib/firebase.ts              # Firebase Auth & Firestore SDK initialization
│   ├── types/etutor.ts              # Shared TypeScript interfaces
│   ├── utils/validation.ts          # URL sanitization, file validation & CSV helpers
│   ├── App.tsx                      # Role-protected URL route gate (/admin/*, /teacher/*, /student/*)
│   └── index.css                    # Tailwind CSS & typography variables
├── server.ts                        # Express backend (scrypt auth, Bearer tokens, demo API)
├── firebase-blueprint.json          # Firestore entity & collection schema blueprint
├── firestore.rules                  # Hardened role-based Firestore security rules
└── package.json                     # Full-stack scripts (dev, build, start, lint)
```

## 2. How It Works

- **Authentication & Role Isolation**:
  - **Demo Sandbox Mode**: Uses `POST /api/auth/login` with Node `crypto.scryptSync` password verification and HMAC-SHA256 signed `Authorization: Bearer` tokens stored in React memory. All demo data persists in `.etutor-demo-db.json` and is completely isolated from Cloud Firestore.
  - **Cloud Firestore Mode**: Uses Firebase Google Sign-In (`signInWithPopup`) backed by `firestore.rules` with real-time `onSnapshot` listeners.
  - **Protected Routes**: `RouterGate` in `src/App.tsx` blocks cross-role URL tampering (e.g., `/admin/*` while signed in as a Student) and Express middleware (`requireRole`) enforces permissions on every `/api/demo/*` endpoint.
- **Online MCQ Examination Engine**:
  - Teachers build tests with custom questions, 4 options, marks, publication toggles, and retake controls.
  - Students launch timed exams with a live countdown timer and question navigator; submissions auto-grade objective MCQs on the server and save results persistently.

## 3. Setup Instructions

1. Install dependencies: `npm install`
2. Start development server on port 3000: `npm run dev`
3. Type-check & production build: `npm run lint && npm run build`
4. Start production server: `npm start`
