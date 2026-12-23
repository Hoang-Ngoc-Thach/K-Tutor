# K-Tutor: Full-Stack Korean Language Learning Platform Documentation

**K-Tutor** is a full-stack Korean language learning platform (Web + Mobile) built with **React + Vite** for the web frontend, **Expo (React Native)** for the mobile app ([K-TutorMB](https://github.com/Hoang-Ngoc-Thach/K-TutorMB)), **NestJS + TypeORM + MySQL** for the backend, and dedicated **Python FastAPI AI Services** for Face Recognition and OCR.

---

## Features

### Learner (Web & Mobile)
* **Account & Security:**
  * Email/password registration and login with email verification link.
  * **Auto-Scan 1:N Face Login** on mobile (`expo-camera` + OpenCV YuNet/SFace in `ai-service/face`) — works on any phone with a front camera without OS face-biometric hardware.
  * **Device Biometric Quick Login** (`expo-local-authentication` + `expo-secure-store`) for Face ID / Fingerprint.
* **Structured Korean Learning:**
  * Browse levels and topics, study vocabulary flashcards, and read grammar lessons.
  * Korean pronunciation via Web Speech API (Web) and `expo-speech` / audio playback (Mobile).
* **Personal Flashcards & AI Tools:**
  * Create and manage personal decks and flashcards (CRUD, search, flip/shuffle study mode).
  * Highlight-to-translate and dictionary lookup powered by **Google Gemini API**.
  * **Camera Object Scan (Mobile):** Tap the center QR-style scan button on the bottom bar to capture an object, identify its Korean vocabulary, and save it to a personal deck.
* **Review Games & TOPIK Practice:**
  * Interactive review mini-games (Word Rain, Typing Rain, Memory Match, Syllable Builder).
  * TOPIK exam practice (listening audio, question images, per-question vs single-play exam mode, result analytics) and TOPIK Writing (53/54) with Won-Go-Ji grid / handwriting OCR & AI grading.

### Admin Panel (Web)
* **Content Management:** Manage levels, topics, vocabularies, grammar points, and bulk import via `.xlsx`.
* **TOPIK Exam Management:** Create/edit TOPIK exams, upload listening audio and question images, and use the TOPIK PDF Scanner tool.
* **User & Notification Management:** View learner statistics, lock/unlock accounts, and send push/in-app notifications.

---

## Technology Stack

### Web Frontend (`frontend/`)
* React 19
* Vite 8
* Tailwind CSS v4
* React Router DOM 7
* Lucide React
* PDF.js (`pdfjs-dist`)

### Mobile Frontend (`K-TutorMB`)
* Expo SDK 58 & React Native 0.88
* Expo Router
* Expo Camera (`expo-camera`) & Expo Image Picker (`expo-image-picker`)
* Expo Local Authentication (`expo-local-authentication`) & Expo Secure Store (`expo-secure-store`)
* Expo Notifications, Expo Audio, Expo Speech, Expo Symbols

### Backend (`backend/`)
* Node.js & NestJS 10 (TypeScript)
* TypeORM & MySQL (`mysql2`)
* Passport & JWT (`@nestjs/jwt`, `passport-jwt`)
* Bcrypt
* Nodemailer
* ExcelJS
* Google Gemini API

### AI Services (`ai-service/`)
* Python 3.10–3.12, FastAPI & Uvicorn
* **Face Recognition (`ai-service/face/`):** OpenCV YuNet (`FaceDetectorYN`) + SFace (`FaceRecognizerSF`), NumPy
* **OCR (`ai-service/ocr/`):** PaddleOCR, PaddlePaddle, OpenCV

---

## Testing Instructions

### Web Application
1. Ensure MySQL, Backend (`3000`), and Web Frontend (`5173`) are running.
2. Open `http://localhost:5173` in your browser.
3. Run Playwright E2E tests from the `K-Tutor` root:
   ```bash
   npm run test:e2e
   ```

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

## Backend & AI Service Setup

### Database Setup (MySQL)
1. Start your local MySQL 8.0+ server.
2. Create the database:
   ```sql
   CREATE DATABASE k_tutor CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. In development (`NODE_ENV=development`), TypeORM automatically synchronizes all tables (`users`, `faceEmbedding`, learning tables, TOPIK, etc.) on first startup.

### Environment Variables

#### 1. `backend/.env` (copy from `backend/.env.example`)
Ensure the following environment variables are set:
* `NODE_ENV` (e.g. `development`)
* `PORT` (default `3000`)
* `DATABASE_HOST` (e.g. `localhost`)
* `DATABASE_PORT` (default `3306`)
* `DATABASE_USER` (e.g. `root`)
* `DATABASE_PASSWORD`
* `DATABASE_NAME` (e.g. `k_tutor`)
* `JWT_SECRET`
* `JWT_EXPIRES_IN` (e.g. `1d`)
* `FRONTEND_URL` (default `http://localhost:5173`)
* `GEMINI_API_KEY` (required for AI translate, object scan, and writing grading)
* `GEMINI_MODEL` (default `gemini-3.5-flash-lite`)
* `AI_SERVICE_URL` (default `http://localhost:8001`)
* `FACE_SERVICE_URL` (default `http://localhost:8002`)
* `FACE_MATCH_THRESHOLD` (default `0.45`)
* `PUBLIC_BASE_URL` (optional public base URL for uploaded files)
* `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`, `EMAIL_VERIFICATION_TTL_HOURS` (optional; if `MAIL_HOST` is empty in dev, email verification links are printed in the backend terminal)

#### 2. `frontend/.env` (copy from `frontend/.env.example`)
* `VITE_BACKEND_URL=http://localhost:3000/api/v1`

#### 3. `ai-service/.env` (copy from `ai-service/.env.example`)
* `MODEL_DIR=` (optional custom OCR model directory)
* `PADDLEOCR_DIR=` (optional custom PaddleOCR directory)
* `OCR_PORT=8001`

> **Note:**
> * When testing with a physical phone via Expo Go, configure `EXPO_PUBLIC_API_URL` in `K-TutorMB/.env` using your computer's **IPv4 address** instead of `localhost` (find it with `ipconfig` on Windows or `ifconfig` on macOS/Linux), e.g. `http://192.168.1.10:3000/api/v1`.

### Starting the Backend
```bash
cd backend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run start:dev
```
The backend server runs at `http://localhost:3000/api/v1`.

### Starting the AI Services
**Face Recognition Service (port `8002`, required for Mobile Face Login):**
```bash
pip install -r ai-service/face/requirements.txt
python ai-service/face/main.py
```
*(Automatically downloads YuNet & SFace ONNX models on first run.)*

**OCR Service (port `8001`, optional for Won-Go-Ji OCR):**
```bash
pip install -r ai-service/ocr/requirements.txt
python ai-service/ocr/main.py
```

### Starting the Web Frontend
```bash
cd frontend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
npm run dev
```
The web frontend runs at `http://localhost:5173`.

---

## API & Project Documentation
* **API Contract:** [docs/architecture/api-contract.md](docs/architecture/api-contract.md)
* **System Architecture & ERD:** [docs/architecture/system-architecture.md](docs/architecture/system-architecture.md)
* **Full Docs Index:** [docs/README.md](docs/README.md)
* **UI Design Spec:** [docs/design/ui-spec.md](docs/design/ui-spec.md)
* **AI Service Docs:** [ai-service/README.md](ai-service/README.md)

---

## User Manual

### Backend & Database
1. Start MySQL and create the `k_tutor` database.
2. Fill in `backend/.env` (database credentials, `JWT_SECRET`, and optional `GEMINI_API_KEY` / `MAIL_*`).
3. Run `npm run start:dev` inside `backend/`.
4. Run `python ai-service/face/main.py` if using mobile Face Login.

### Web & Mobile Frontend
1. Start `frontend/` with `npm run dev` and open `http://localhost:5173`.
2. Register a new account; if SMTP is not configured, copy the verification link from the `backend` terminal log to verify the email.
3. For Mobile (`K-TutorMB`), follow the [K-TutorMB README](https://github.com/Hoang-Ngoc-Thach/K-TutorMB) to set `EXPO_PUBLIC_API_URL` and start Expo Go.
4. Once logged in on mobile, go to **Tài khoản → Đăng ký khuôn mặt (Camera)** to enroll your face for auto-scan login.
