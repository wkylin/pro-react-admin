# Password Storage Implementation Plan

> **For agentic workers:** Execute the following tasks in order and validate each public boundary.

**Goal:** Remove plaintext demo password storage and use secure generation and salted verification.

**Architecture:** A shared Web Crypto helper owns password generation and PBKDF2 records. A demo credential module owns migration, persistence and in-memory autofill. The sign-in page awaits initialization and hash verification.

**Tech Stack:** TypeScript, Web Crypto, React, Jest and existing enterprise scrypt.

**Spec:** [Password storage design](../specs/2026-11-29-password-storage-design.md).

## Global constraints

- PBKDF2-HMAC-SHA-256: 600,000 iterations, 16-byte salt, 32-byte hash.
- Generate 20-character demo passwords with rejection sampling and `crypto.getRandomValues()`.
- Never persist plaintext or fall back to weak randomness or plaintext verification.
- Preserve existing enterprise scrypt and authentication wire formats; add no dependencies.

## Review focus

- Unknown accounts and malformed hash records must fail verification.
- UTF-8 and whitespace must survive hashing without normalization.
- Storage failures must permit in-memory demo operation.
- Missing Web Crypto must disable demo password login with an actionable error.
- Async initialization must not permit autofill or login with incomplete credentials.

## Tasks

### Task 1: Secure password primitives

Files: `src/shared/lib/password.ts`, `src/shared/lib/password.test.ts`, `src/shared/lib/publicFn/index.tsx`.

- [x] Test a PBKDF2 reference vector, salted round trips, invalid records, secure random rejection and unavailable crypto.
- [x] Implement `generatePassword(length?, alphabet?)`, `hashPassword(value)` and `verifyPassword(value, stored)`; route the existing random-string helper through secure generation.
- [x] Run the targeted Jest tests.

### Task 2: Demo credential storage and sign-in

Files: `src/platform/auth/mocks/demoPasswords.ts`, `src/platform/auth/mocks/demoPasswords.test.ts`, `src/platform/auth/services/authService.ts`, `src/platform/auth/services/authService.test.ts`, `src/pages/signin/index.tsx`, `src/pages/signin/index.test.tsx`, `docs/development/GETTING_STARTED.md`.

- [x] Test legacy cleanup, hash-only persistence, regeneration, storage errors and sign-in success/failure through the public demo credential and component interfaces.
- [x] Implement `createDemoPasswords(emails)` returning in-memory `passwords` and async `verify(email, password)`; initialize once per mounted sign-in page and disable incomplete/failed password login.
- [x] Update demo password lifecycle documentation and run the relevant authentication tests.
- [x] Run TypeScript, formatting, lint and import-boundary checks; inspect the page at desktop and mobile sizes.

## Validation results

26 tests passed across six password and authentication suites. Application and strict-boundary TypeScript checks, ESLint, Prettier, Markdown lint, documentation links and import boundaries passed. Browser inspection confirmed hash-only storage, 20-character autofill, no overflow at 390px, and legacy cleanup during authenticated session restoration.
