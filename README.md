# K-Tutor: Full-Stack Korean Language Learning Platform Documentation

**K-Tutor** is a full-stack Korean language learning platform (Web + Mobile) built with **React + Vite** for the web frontend, **Expo (React Native)** for the mobile app ([K-TutorMB](https://github.com/Hoang-Ngoc-Thach/K-TutorMB)), **NestJS + TypeORM + MySQL** for the backend, and dedicated **Python FastAPI AI Services** for Face Recognition and OCR.

---

## Features

### Learner (Web & Mobile)
* **Account & Security:**
  * Email/password registration and login (password **8–72 characters**) with JWT authentication and email verification link.
  * **Auto-Scan 1:N Face Login** on mobile (`expo-camera` + OpenCV YuNet/SFace in `ai-service/face/`) — works on any phone with a front camera without OS face-biometric hardware.
  * **Device Biometric Quick Login** (`expo-local-authentication` + `expo-secure-store`) for Face ID / Fingerprint.
* **Structured Korean Learning:**
  * Browse levels and topics, study vocabulary flashcards, and read grammar lessons.
  * Korean pronunciation via Web Speech API (`ko-KR`, Web) and `expo-speech` / audio playback (Mobile).
* **Personal Flashcards & AI Tools:**
  * Create and manage personal decks and flashcards (CRUD, search, flip/shuffle study mode).
  * Highlight-to-translate and dictionary lookup powered by **Google Gemini API** (with database translation caching).
  * **Camera Object Scan (Mobile):** Tap the center QR-style scan button on the bottom bar to capture an object, identify its Korean vocabulary, ask follow-up questions (Vision Chat), and save words to a personal deck.
* **Review Games & TOPIK Practice:**
  * Interactive review mini-games (Word Rain, Typing Rain, Memory Match, Syllable Builder).
  * TOPIK exam practice (listening audio, question images, per-question vs single-play exam mode, AI question explanation, result analytics) and TOPIK Writing (53/54) with Won-Go-Ji grid / handwriting OCR & AI grading.

### Admin Panel (Web)
* **Content Management:** Manage levels, topics, vocabularies, grammar points, and bulk import via `.xlsx` (`exceljs`).
* **TOPIK Exam Management:** Create/edit TOPIK exams, upload listening audio and question images, configure listening time ranges, and use the TOPIK PDF Scanner tool (OCR questions + parse answers/scripts).
* **User & Notification Management:** View learner statistics, lock/unlock accounts, and send in-app / email notifications.

---

## Project Structure

```text
K-Tutor/
├── frontend/                  # React 19 + Vite 8 + Tailwind CSS v4 (JSX)
│   ├── public/
│   ├── src/
│   └── .env.example
├── backend/                   # NestJS 10 + TypeORM + MySQL (TypeScript)
│   ├── migrations/            # SQL migrations for upgrading existing DBs
│   ├── scripts/               # Utility scripts (verify-uploads.ps1)
│   ├── src/modules/           # admin, ai, auth, learning, mail, notifications,
│   │                          # personal-flashcards, storage, study, topik, users
│   ├── test/
│   └── .env.example
├── ai-service/                # Python FastAPI services
│   ├── face/                  # Face recognition login service (port 8002)
│   │   ├── main.py
│   │   ├── face_pipeline.py
│   │   └── requirements.txt
│   ├── ocr/                   # Won-Go-Ji handwriting OCR service (port 8001)
│   │   ├── main.py
│   │   ├── wongoji_pipeline.py
│   │   ├── align2.py
│   │   └── requirements.txt
│   ├── .env.example
│   └── README.md
├── docs/                      # PRD, architecture, API contract, UI spec, user guide
├── e2e/                       # Playwright E2E tests and fixtures
├── .agents/                   # Project agent context/skills
├── AGENTS.md
├── playwright.config.mjs
├── package.json
└── README.md
```

---

## Technology Stack

### Web Frontend (`frontend/`)
* React 19, Vite 8 (JavaScript / JSX)
* Tailwind CSS v4
* React Router DOM 7
* Lucide React
* PDF.js (`pdfjs-dist`)

### Mobile Frontend (`K-TutorMB`)
* Expo SDK 58 & React Native 0.88 (TypeScript)
* Expo Router
* Expo Camera (`expo-camera`) & Expo Image Picker (`expo-image-picker`)
* Expo Local Authentication (`expo-local-authentication`) & Expo Secure Store (`expo-secure-store`)
* Expo Notifications, Expo Audio, Expo Speech, Expo Symbols

### Backend (`backend/`)
* Node.js & NestJS 10 (TypeScript)
* TypeORM & MySQL (`mysql2`)
* Passport & JWT (`@nestjs/jwt`, `passport-jwt`)
* Bcrypt & `class-validator`
* Nodemailer (SMTP; logs emails to console when `MAIL_HOST` is empty in dev)
* ExcelJS
* Google Gemini API

### AI Services (`ai-service/`)
* Python 3.10–3.12, FastAPI & Uvicorn
* **Face Recognition (`ai-service/face/`):** OpenCV YuNet (`FaceDetectorYN`) + SFace (`FaceRecognizerSF`), NumPy
* **OCR (`ai-service/ocr/`):** PaddleOCR, PaddlePaddle, OpenCV

### Testing
* Jest (backend unit/e2e tests)
* Playwright (browser E2E tests under `e2e/`)

---

## Prerequisites

* **Node.js** 18+ (20+ recommended) & **npm**
* **MySQL** 8.0+ running locally (default port `3306`)
* **Python** 3.10–3.12 (for `ai-service/face/` and/or `ai-service/ocr/`)
* Optional: **Google Gemini API key** (required for AI translate, object scan, PDF scanner, TOPIK explanations, and writing grading)
* Optional: **SMTP credentials** (if `MAIL_HOST` is unset in dev, verification/notification emails are logged to the backend console)

---

## Backend & AI Service Setup

### 1. Database Setup (MySQL)
1. Start your local MySQL 8.0+ server.
2. Connect with your local MySQL user/password (commonly `root` with an empty password or your chosen local password) and create the database:
   ```sql
   CREATE DATABASE IF NOT EXISTS k_tutor
     CHARACTER SET utf8mb4
     COLLATE utf8mb4_unicode_ci;
   ```
3. In development (`NODE_ENV=development`), TypeORM runs with `synchronize: true`, so all tables (`users`, `faceEmbedding`, learning tables, TOPIK, notifications, etc.) are automatically created on first backend startup.

> **Migrations note:** The SQL files under `backend/migrations/` are **only for upgrading an existing database** created before those features were added:
> * `202612060001-add-topik-writing-questions.sql`
> * `202612150001-add-user-notifications-and-last-login.sql`

### 2. Environment Variables

#### `backend/.env` (copy from `backend/.env.example`)
Never commit `backend/.env` or real secrets. Configure:

| Variable | Description | Example / Default |
|---|---|---|
| `NODE_ENV` | Runtime mode (`synchronize` enabled when not `production`) | `development` |
| `PORT` | Backend HTTP port | `3000` |
| `DATABASE_HOST` | MySQL host | `localhost` |
| `DATABASE_PORT` | MySQL port | `3306` |
| `DATABASE_USER` | MySQL username | `root` |
| `DATABASE_PASSWORD` | MySQL password | *(your local MySQL password, or empty)* |
| `DATABASE_NAME` | MySQL database name | `k_tutor` |
| `JWT_SECRET` | Secret key for signing JWT tokens | *(random local secret)* |
| `JWT_EXPIRES_IN` | JWT expiration time | `1d` |
| `FRONTEND_URL` | Allowed CORS origin & verification link base URL | `http://localhost:5173` |
| `GEMINI_API_KEY` | Google Gemini API key (required for AI features) | *(leave empty if unused)* |
| `GEMINI_MODEL` | Gemini model name | `gemini-3.5-flash-lite` |
| `AI_SERVICE_URL` | Base URL for the Won-Go-Ji OCR service | `http://localhost:8001` |
| `FACE_SERVICE_URL` | Base URL for the Face Recognition service | `http://localhost:8002` |
| `FACE_MATCH_THRESHOLD` | Cosine/match threshold for 1:N face login | `0.45` |
| `PUBLIC_BASE_URL` | Optional public base URL for uploaded media files | `http://localhost:3000` |
| `MAIL_HOST` | SMTP host (optional in dev; emails log to console if empty) | *(empty or SMTP host)* |
| `MAIL_PORT` | SMTP port | `587` |
| `MAIL_SECURE` | `true` for TLS (`465`), `false` for STARTTLS (`587`) | `false` |
| `MAIL_USER` | SMTP username | *(empty or SMTP user)* |
| `MAIL_PASSWORD` | SMTP password / app password | *(empty or SMTP password)* |
| `MAIL_FROM` | Sender header | `"K-Tutor <no-reply@example.com>"` |
| `EMAIL_VERIFICATION_TTL_HOURS` | Verification link validity in hours | `24` |

#### `frontend/.env` (copy from `frontend/.env.example`)
* `VITE_BACKEND_URL=http://localhost:3000/api/v1`

#### `ai-service/.env` (copy from `ai-service/.env.example`)
* `MODEL_DIR=` (optional custom OCR model directory)
* `PADDLEOCR_DIR=` (optional custom PaddleOCR directory)
* `OCR_PORT=8001`
* `FACE_PORT=8002` (optional; defaults to `8002` in `ai-service/face/main.py`)

> **Note:** When testing with a physical phone via Expo Go, configure `EXPO_PUBLIC_API_URL` in `K-TutorMB/.env` using your computer's **IPv4 address** instead of `localhost` (find it with `ipconfig` on Windows or `ifconfig` on macOS/Linux), e.g. `http://192.168.1.10:3000/api/v1`.

### 3. Starting the Backend
```bash
cd backend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run start:dev
```
* API base URL: `http://localhost:3000/api/v1`
* Uploaded media: `http://localhost:3000/uploads/...` (stored locally under `backend/uploads`)

### 4. Starting the AI Services
*(Recommended: create and activate a Python virtual environment with `python -m venv .venv` and `.\.venv\Scripts\Activate.ps1` on PowerShell before installing.)*

**Face Recognition Service (port `8002`, required for Mobile Face Login):**
```bash
pip install -r ai-service/face/requirements.txt
python ai-service/face/main.py
```
* Automatically downloads YuNet & SFace ONNX models on first run.
* Health check: `http://localhost:8002/health` (`{"status": "ok", "modelsReady": true|false}`).

**OCR Service (port `8001`, optional for Won-Go-Ji handwriting OCR):**
```bash
pip install -r ai-service/ocr/requirements.txt
python ai-service/ocr/main.py
```
* Health check: `http://localhost:8001/health` (`{"status": "ok", "modelLoaded": true|false}`).

### 5. Starting the Web Frontend
```bash
cd frontend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run dev
```
The web frontend runs at `http://localhost:5173`.

---

## Accounts: Creating Learner & Admin Users

This repository does **not** ship hardcoded admin credentials or seed passwords. Create your local accounts after starting the backend and frontend:

### Learner Account
1. Open `http://localhost:5173/auth` and register with an email and password (**8–72 characters**).
2. Learner accounts must verify their email before logging in:
   * If **SMTP is configured**, click the verification link sent to your inbox.
   * If **`MAIL_HOST` is empty** (local dev), copy the verification link printed in the backend terminal log, **or** verify the account directly in MySQL:
   ```sql
   USE k_tutor;
   UPDATE users
   SET emailVerifiedAt = NOW()
   WHERE email = 'learner@example.com';
   ```

### First Admin Account (SQL Promotion)
There is no UI to create the first `admin`. Register a normal account at `http://localhost:5173/auth` (or via `POST /api/v1/auth/register`), then promote it in MySQL:
```sql
USE k_tutor;
UPDATE users
SET role = 'admin',
    emailVerifiedAt = NOW()
WHERE email = 'admin@example.com';
```
*(Admin accounts are exempt from email verification at login; setting `emailVerifiedAt` keeps the record consistent.)*

Then sign in at `http://localhost:5173/auth` to access `/admin`.

---

## Useful Commands

```powershell
# Backend (from backend/)
npm run build        # Compile NestJS
npm test             # Run unit tests (Jest)
npm run lint         # ESLint
npm run start:prod   # Run compiled dist/main

# Frontend (from frontend/)
npm run lint         # Oxlint
npm run build        # Production Vite build
npm run preview      # Preview production build
```

---

## Testing Instructions

### Web Application (Playwright E2E)
1. Ensure MySQL, Backend (`3000`), and Web Frontend (`5173`) are running.
2. Install root dependencies and Playwright browsers (first time only):
   ```powershell
   # From K-Tutor/ root
   npm install
   npx playwright install
   ```
3. Set credentials for one verified `admin` and one verified `learner` account (see **Accounts** above) and run E2E tests:
   ```powershell
   $env:TEST_ADMIN_EMAIL="admin@example.com"
   $env:TEST_ADMIN_PASSWORD="your-admin-password"
   $env:TEST_LEARNER_EMAIL="learner@example.com"
   $env:TEST_LEARNER_PASSWORD="your-learner-password"

   npm run test:e2e
   ```
   See [e2e/README.md](e2e/README.md) for more details (including Playwright Codegen).

### Mobile Application (Android & iOS)
* **For Android Users:**
  * Download **Expo Go** on your Android smartphone from Google Play.
  * Connect your phone to the same Wi-Fi network as your computer.
  * Scan the QR code printed by `npx expo start` in `K-TutorMB` using **Expo Go**.
* **For iOS Users:**
  * Download **Expo Go** on your iPhone from the App Store.
  * Connect your phone to the same Wi-Fi network as your computer.
  * Scan the QR code printed by `npx expo start` in `K-TutorMB` using the **Camera** app.

---

## API & Project Documentation
* **API Contract:** [docs/architecture/api-contract.md](docs/architecture/api-contract.md)
* **System Architecture & ERD:** [docs/architecture/system-architecture.md](docs/architecture/system-architecture.md)
* **Full Docs Index:** [docs/README.md](docs/README.md)
* **User Guide (Learner & Admin):** [docs/user-guide.md](docs/user-guide.md)
* **UI Design Spec:** [docs/design/ui-spec.md](docs/design/ui-spec.md)
* **AI Prompt Engineering Logs:** [docs/AI_PROMPT_ENGINEERING_LOGS.md](docs/AI_PROMPT_ENGINEERING_LOGS.md)
* **AI Service Docs:** [ai-service/README.md](ai-service/README.md)

---

## User Manual

### Backend & Database
1. Start MySQL and create the `k_tutor` database.
2. Fill in `backend/.env` (database credentials, `JWT_SECRET`, and optional `GEMINI_API_KEY` / `MAIL_*`).
3. Run `npm run start:dev` inside `backend/`.
4. Run `python ai-service/face/main.py` if using mobile Face Login (and `python ai-service/ocr/main.py` for Won-Go-Ji handwriting OCR).

### Web & Mobile Frontend
1. Start `frontend/` with `npm run dev` and open `http://localhost:5173`.
2. Register a new account; if SMTP is not configured, copy the verification link from the `backend` terminal log (or verify via SQL). Promote the first admin account using the SQL command above.
3. For Mobile (`K-TutorMB`), follow the [K-TutorMB README](https://github.com/Hoang-Ngoc-Thach/K-TutorMB) to set `EXPO_PUBLIC_API_URL` and start Expo Go.
4. Once logged in on mobile, go to **Tài khoản → Đăng ký khuôn mặt (Camera)** to enroll your face for auto-scan login.

## License

This project is developed for educational purposes.
