# K-Tutor

K-Tutor is a Korean language learning platform designed to support learners through interactive learning features and AI-powered tools.

The project consists of a frontend application, a backend server, and a dedicated AI service.

## Project Overview

K-Tutor aims to provide a convenient environment for learning Korean by combining traditional learning features with AI technologies.

The system is divided into three main components:

* Frontend: User interface and client-side application.
* Backend: Business logic, authentication, data management, and API services.
* AI Service: AI-powered features such as Optical Character Recognition (OCR) and Text-to-Speech (TTS).

## System Architecture

```text
                         K-Tutor
                            |
              +-------------+-------------+
              |             |             |
              v             v             v
         Frontend        Backend      AI Service
                            |             |
                            |       +-----+-----+
                            |       |           |
                            |       v           v
                            |      OCR         TTS
                            |
                            v
                        Database
```

The frontend communicates with the backend through APIs.

The backend is responsible for application logic, authentication, data management, and communication with the AI service.

The AI service handles AI-related processing independently from the main backend.

## Project Structure

```text
K-Tutor/
â”œâ”€â”€ frontend/
â”‚   â”œâ”€â”€ public/
â”‚   â””â”€â”€ src/
â”œâ”€â”€ backend/
â”‚   â”œâ”€â”€ src/
â”‚   â””â”€â”€ test/
â”œâ”€â”€ ai-service/
â”‚   â”œâ”€â”€ ocr/
â”‚   â”œâ”€â”€ tts/
â”‚   â””â”€â”€ README.md
â”‚
â”œâ”€â”€ .gitignore
â””â”€â”€ README.md
```

## Components

### Frontend

The frontend provides the user interface for K-Tutor.

Responsibilities include:

* User interface
* Learning pages
* User interactions
* Communication with backend APIs
* Displaying OCR results
* Playing generated audio

The frontend is located in:

```text
frontend/
```

### Backend

The backend provides the main server-side functionality of K-Tutor.

Responsibilities include:

* Authentication and authorization
* User management
* Business logic
* Data management
* API endpoints
* Communication with the AI service

The backend is located in:

```text
backend/
```

### AI Service (v1 vs v2)

- **v1 (Current)**: Pronunciation uses the browser Web Speech API (`ko-KR`), while upcoming AI features (highlight-to-translate, TOPIK PDF/image OCR, and Writing 53/54 grading) call the **Google Gemini API** from the NestJS backend.
- **v2 (`ai-service/`, model training in progress)**: Dedicated Python service under `ai-service/ocr/` and `ai-service/tts/` for self-hosted custom-trained OCR and TTS models.

More information is available in `ai-service/README.md` and [System Architecture](docs/architecture/system-architecture.md).

## Main Features

### Implemented

* Level and topic browsing, vocabulary flashcards, and grammar reading.
* Browser Web Speech API pronunciation for Korean learning content.
* Vocabulary learning and review using backend API data.
* Personal Flashcards: learner-owned decks and cards CRUD, search, pronunciation, and flip/shuffle study mode.
* TOPIK exam management for admins (audio upload, question images, categories, listening time ranges) and published exam practice for learners (per-question practice vs single-play exam mode, Study4-style result analytics).
* Admin user management, content management (with `.xlsx` import), and statistics dashboards.
* User registration, login, and role-based admin access.

### In Progress / Planned

* Highlight text to translate, lookup dictionary, and save directly to Personal Flashcards (via backend Gemini API).
* Admin TOPIK PDF scanner tool (region-selection OCR and answer/transcript extraction via Gemini API).
* TOPIK Writing questions (53/54) with grid input or handwriting upload and AI grading.
* Custom-trained OCR & TTS models in `ai-service/` (v2).

## Technology Stack

### Frontend

* React 19
* Vite 8
* JavaScript (JSX)
* Tailwind CSS v4

### Backend

* NestJS
* TypeScript
* REST API

### AI Service

* Python
* OCR
* Text-to-Speech
* Machine Learning models

### Database

* MySQL with TypeORM

## Development Setup

### Prerequisites

* **Node.js** `>= 20` and **npm**
* **MySQL** `8.0+` (running locally or via Docker)
* **Python** `3.10–3.12` (required for AI Face Recognition & OCR services)

### 1. Clone & Create Database

```bash
git clone https://github.com/Hoang-Ngoc-Thach/K-Tutor.git
cd K-Tutor
```

Create the MySQL database before starting the backend:

```sql
CREATE DATABASE k_tutor CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

*(In development, `NODE_ENV=development` enables TypeORM `synchronize: true`, so tables are created automatically on first startup.)*

### 2. Backend (`backend/`, port `3000`)

```bash
cd backend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
```

Edit `backend/.env` based on `backend/.env.example`:

| Variable | Example / Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development` auto-syncs TypeORM schema |
| `PORT` | `3000` | Backend HTTP port |
| `DATABASE_HOST` | `localhost` | MySQL host |
| `DATABASE_PORT` | `3306` | MySQL port |
| `DATABASE_USER` | `root` | MySQL username |
| `DATABASE_PASSWORD` | `` | MySQL password |
| `DATABASE_NAME` | `k_tutor` | MySQL database name |
| `JWT_SECRET` | `replace-with-a-random-local-secret` | Secret key for JWT signing |
| `JWT_EXPIRES_IN` | `1d` | Access token TTL |
| `FRONTEND_URL` | `http://localhost:5173` | Allowed CORS origin for the web app |
| `GEMINI_API_KEY` | `` | Google Gemini API key (required for AI translate/vision/writing features) |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model name |
| `AI_SERVICE_URL` | `http://localhost:8001` | Python OCR service URL |
| `FACE_SERVICE_URL` | `http://localhost:8002` | Python Face Recognition service URL |
| `FACE_MATCH_THRESHOLD` | `0.45` | Cosine similarity threshold for 1:N face login |
| `PUBLIC_BASE_URL` | `` | Optional public origin for uploaded files |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`, `EMAIL_VERIFICATION_TTL_HOURS` | `""` / `587` / `false` | Optional SMTP settings; if `MAIL_HOST` is blank in dev, verification links are logged in the backend terminal |

Start the backend:

```bash
npm run start:dev
```

API base URL: `http://localhost:3000/api/v1`.

### 3. AI Services (`ai-service/`)

```bash
cd ai-service
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
```

Variables in `ai-service/.env.example`:
* `MODEL_DIR`, `PADDLEOCR_DIR`: optional custom model paths for OCR.
* `OCR_PORT=8001`: port for the OCR FastAPI server.

**Face Recognition Service (port `8002`, used for Mobile Face Login):**

```bash
pip install -r ai-service/face/requirements.txt
python ai-service/face/main.py
```

*(On first startup, `ai-service/face/main.py` automatically downloads OpenCV YuNet & SFace ONNX models into `ai-service/face/models/`.)*

**OCR Service (port `8001`, optional for Won-Go-Ji handwriting OCR):**

```bash
pip install -r ai-service/ocr/requirements.txt
python ai-service/ocr/main.py
```

### 4. Web Frontend (`frontend/`, port `5173`)

```bash
cd frontend
npm install
cp .env.example .env   # PowerShell: Copy-Item .env.example .env
```

`frontend/.env.example` contains:

```env
VITE_BACKEND_URL=http://localhost:3000/api/v1
```

Start the Vite dev server:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser.

## Environment Variables

Each component may require environment variables for configuration.

Sensitive information should not be committed to the repository.

Example:

```text
frontend/.env
backend/.env
ai-service/.env
```

Use `.env.example` files to document required environment variables without exposing sensitive information.

## Development

The project follows a modular architecture where each component can be developed independently.

```text
Frontend
    |
    v
Backend
    |
    +----> Database
    |
    +----> AI Service
              |
              +----> OCR
              |
              +----> TTS
```

## Documentation & E2E Testing

- Full project docs index: [docs/README.md](docs/README.md)
- System architecture & ERD: [docs/architecture/system-architecture.md](docs/architecture/system-architecture.md)
- API Contract: [docs/architecture/api-contract.md](docs/architecture/api-contract.md)
- User Guide (Learner & Admin): [docs/user-guide.md](docs/user-guide.md)
- UI Design Spec: [docs/design/ui-spec.md](docs/design/ui-spec.md)
- Prompt Engineering Logs: [docs/AI_PROMPT_ENGINEERING_LOGS.md](docs/AI_PROMPT_ENGINEERING_LOGS.md)

Run Playwright E2E tests from the repo root (generates an HTML report in `playwright-report/`):

```powershell
npm run test:e2e
```

## Project Status

K-Tutor is currently under development.

Features, technologies, APIs, and system architecture may be updated as development progresses.

## License

This project is developed for educational purposes.
