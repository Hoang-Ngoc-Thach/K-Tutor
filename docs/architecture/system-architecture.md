# System Architecture

## 1. High-Level Overview

K-Tutor follows a 3-tier client-server architecture with a clear separation between the presentation layer (`frontend/`), application & API layer (`backend/`), and AI capabilities (Gemini API in v1, plus a dedicated Python `ai-service/` for custom-trained OCR/TTS models in v2).

```mermaid
flowchart LR
  User["Learner / Admin (Browser)"] -->|"HTTP / React SPA"| FE["Frontend (React 19 + Vite + Tailwind v4)"]
  FE -->|"REST /api/v1 + JWT"| BE["Backend (NestJS 10 + TypeORM)"]
  BE -->|"SQL (TypeORM)"| DB[("MySQL: k_tutor")]
  BE -->|"Local /uploads or Cloudinary"| Storage["Media Storage (Audio / Images)"]
  BE -->|"REST / Generative AI (v1)"| Gemini["Google Gemini API"]
  BE -.->|"Planned custom models (v2)"| AI["ai-service/ (Python OCR / TTS)"]
  User -->|"Web Speech API (ko-KR)"| TTS["Browser speechSynthesis"]
```

## 2. Core Data Model (ERD)

```mermaid
erDiagram
  users ||--o{ personal_decks : owns
  personal_decks ||--o{ personal_cards : contains
  users ||--o{ topik_attempts : submits
  topik_exams ||--o{ topik_questions : contains
  topik_exams ||--o{ topik_attempts : receives
  levels ||--o{ topics : organizes
  topics ||--o{ vocabularies : contains
  topics ||--o{ grammars : contains
  vocabularies ||--o{ examples : has
  grammars ||--o{ examples : has
  users ||--o{ learned_vocabularies : tracks
  users ||--o{ study_days : records
```

## 3. Authentication & RBAC Flow

1. **Registration & Login**: `POST /auth/register` hashes passwords with bcrypt and creates `learner` accounts. `POST /auth/login` verifies credentials, rejects locked accounts (`403 ACCOUNT_LOCKED`), and issues a signed JWT (`accessToken`, 1-day expiry).
2. **Guard Enforcement**:
   - `JwtAuthGuard` validates the `Authorization: Bearer <token>` header and attaches `req.user` (`{ id, email, role }`).
   - `RolesGuard` with `@Roles(UserRole.ADMIN)` restricts `/admin/*` and content mutation routes to administrators (`403 Forbidden` for learners).
   - User-owned resources (`personal-flashcards`, `study`, `topik/attempts`) scope every query and mutation strictly by `req.user.id`.

## 4. Media Storage & Orphan Cleanup

- Controlled by `STORAGE_DRIVER` (`local` in development, `cloudinary` in production).
- **Local driver**: stores validated files under `backend/uploads/` and serves `/uploads/*` with HTTP byte-range support for TOPIK listening audio scrubbing.
- **Validation**: verifies declared MIME type, file extension, magic bytes/file signature, and max size (5 MB for images, 90 MB for audio).
- **Orphan cleanup**: when an admin replaces or deletes TOPIK exam audio or question images and saves, the backend removes the replaced/removed `publicId` from storage.

## 5. AI Scope: v1 vs v2 (`ai-service/`)

- **v1 (Production-ready path)**:
  - Pronunciation uses the browser Web Speech API (`ko-KR`) via `useSpeak`.
  - Translation/dictionary lookup, TOPIK PDF/image OCR extraction, and Writing 53/54 grading are routed through the NestJS backend to the **Google Gemini API** (never exposing API keys to the frontend).
- **v2 (`ai-service/` — custom model training in progress)**:
  - Dedicated Python service under `ai-service/ocr/` and `ai-service/tts/` for self-hosted, fine-tuned Korean OCR and TTS models once model training completes.
