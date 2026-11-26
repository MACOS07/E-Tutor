# Migrating E-Tutor from React + Express/Firestore to PHP 8 + MySQL 8

This project is structured cleanly so every data collection and API endpoint maps directly to relational MySQL tables (`database/etutor_schema.sql`) and beginner-friendly PHP 8 PDO controllers.

## 1. Equivalent PHP 8 Folder Structure

```text
etutor-php/
├── config/
│   └── database.php          # PDO MySQL 8 connection (prepared statements enabled)
├── includes/
│   ├── auth.php              # session_start(), requireRole(['admin'|'teacher'|'student'])
│   └── csrf.php              # CSRF token generation and verification
├── public/
│   ├── login.php             # Login + Forgot Password
│   ├── logout.php
│   ├── admin/                # Admin dashboard, students.php, teachers.php, courses.php, reports.php
│   ├── teacher/              # Teacher dashboard, attendance.php, tests.php, materials.php, assignments.php
│   └── student/              # Student dashboard, take_test.php, materials.php, performance.php
└── database/
    └── etutor_schema.sql     # Complete MySQL schema
```

## 2. Database Connection (`config/database.php`)

```php
<?php
$pdo = new PDO(
    'mysql:host=127.0.0.1;dbname=etutor_db;charset=utf8mb4',
    $_ENV['DB_USER'] ?? 'root',
    $_ENV['DB_PASS'] ?? '',
    [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]
);
```

## 3. Authentication & Role Guard (`includes/auth.php`)

In `server.ts`, authentication uses `crypto.scryptSync` + HMAC Bearer tokens. In PHP 8, replace that with native `password_hash($pwd, PASSWORD_DEFAULT)` / `password_verify()` and PHP sessions:

```php
<?php
session_start();

function requireRole(array $allowedRoles): array {
    if (empty($_SESSION['user']) || !in_array($_SESSION['user']['role'], $allowedRoles, true)) {
        http_response_code(403);
        header('Location: /login.php');
        exit;
    }
    return $_SESSION['user'];
}
```

## 4. Mapping API Routes to PHP Controllers

| Prototype Endpoint (`server.ts`) | PHP 8 + MySQL Table(s) | SQL Operation |
| :--- | :--- | :--- |
| `POST /api/auth/login` | `users` | `SELECT * FROM users WHERE email = ? OR username = ?` + `password_verify()` |
| `POST /api/demo/students` | `users`, `students` | Transaction: `INSERT INTO users` -> `INSERT INTO students` |
| `POST /api/demo/attendance/bulk` | `attendance` | `INSERT INTO attendance (...) VALUES (...) ON DUPLICATE KEY UPDATE status = VALUES(status)` |
| `POST /api/demo/tests` | `tests`, `questions` | Transaction: `INSERT INTO tests` -> loop `INSERT INTO questions` |
| `POST /api/demo/test-attempts` | `test_attempts`, `student_answers`, `results` | Auto-grade MCQs in PHP, insert attempt, answers, and final `results` row |
| `PUT /api/demo/submissions/:id/grade` | `submissions`, `notifications` | `UPDATE submissions SET marks = ?, feedback = ?, status = ? WHERE id = ?` |
