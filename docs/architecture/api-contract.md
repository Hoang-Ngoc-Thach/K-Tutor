# API Contract

**Status:** Accepted (synced with implemented v1 endpoints)

Single source of truth for the frontend, backend and AI service. Derived from `3.5-feature-specification.md`. Sections marked **(Proposed)** go beyond the accepted PRD and need a PRD revision before implementation.

## 1. Conventions

| Topic            | Rule                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------- |
| Base URL         | `/api/v1`. Local: `http://localhost:3000/api/v1`. All paths below are relative to it                            |
| Frontend config  | `VITE_BACKEND_URL=http://localhost:3000/api/v1`, so the frontend `api/` layer calls paths like `/topics`        |
| Auth             | `Authorization: Bearer <accessToken>`. Missing or expired token → `401` (frontend redirects to Login)           |
| Roles            | `learner`, `admin`. Admin routes (`/admin/*`) reject learners with `403`                                        |
| Success envelope | `{ "statusCode": 200, "message": "...", "data": ... }`                                                          |
| Error shape      | NestJS default: `{ "statusCode": 400, "message": "..." \| ["..."], "error": "Bad Request" }`                    |
| Naming           | JSON fields `camelCase`; ids are UUID strings; timestamps ISO 8601                                              |
| Enums            | goal: `conversation` \| `topik`; role: `learner` \| `admin`; item type: `vocabulary` \| `grammar`               |
| Pagination       | Query `current` (1-based) and `pageSize`; response `data: { items: [...], meta: { current, pageSize, total } }` |
| AI calls         | The frontend only talks to the NestJS backend. The backend calls Gemini and `ai-service` (OCR/TTS)              |
| UI language      | Messages shown to users are produced by the frontend in Vietnamese; API `message` strings are English           |

## 2. Auth

| Method | Path             | Body                  | Success `data`                                     | Errors                                               |
| ------ | ---------------- | --------------------- | -------------------------------------------------- | ---------------------------------------------------- |
| POST   | `/auth/register` | `{ email, password }` | `{ id, email, emailSent }` (201), no login token   | 400 invalid email / short password, 409 email exists |
| POST   | `/auth/login`    | `{ email, password }` | `{ accessToken, user: { id, email, role, goal } }` | 401 invalid credentials, 403 `ACCOUNT_LOCKED` or `EMAIL_NOT_VERIFIED`; records `lastLoginAt` on success |
| GET    | `/auth/me`       | —                     | `{ id, email, role, goal }`                        | 401; refreshes `lastLoginAt` at most once per hour   |
| PATCH  | `/users/me/goal` | `{ goal }`            | `{ goal }`                                         | 400                                                  |

`goal` is `null` until the user picks one. `goal === null` after login means: show goal selection first. Progress under a previous goal is kept when the goal changes.

### 2.1 Email confirmation and study reminders

Implemented in `backend/src/modules/auth/` (`EmailVerificationService`), `mail/` and `reminders/`. Registering creates the account but the learner cannot log in until the emailed link is confirmed (`403 EMAIL_NOT_VERIFIED`, checked after the password so it does not reveal which emails exist). Admins are exempt. `emailSent` is `false` when the email could not be sent; the learner can then ask for another one.

| Method | Path                        | Body                    | Success `data`                | Errors                                          |
| ------ | --------------------------- | ----------------------- | ----------------------------- | ----------------------------------------------- |
| POST   | `/auth/verify-email`        | `{ token }`             | `{ email }`                   | 400 `INVALID_OR_EXPIRED_TOKEN`                  |
| POST   | `/auth/resend-verification` | `{ email }`             | `{ requested: true }` (always) | 400 invalid email format                        |
| POST   | `/reminders/unsubscribe`    | `{ token }` (from email) | `{ unsubscribed: true }`      | 400 `INVALID_UNSUBSCRIBE_TOKEN`                 |

- The token in the email link is random (32 bytes); only its SHA-256 hash is stored (`email_verification_tokens`). It expires after `EMAIL_VERIFICATION_TTL_HOURS` (default 24) and works once. The web app opens the link with a POST, not a GET, so mail scanners cannot use it up.
- `resend-verification` answers the same way for unknown, verified and unverified emails, and ignores a second request within 60 seconds.
- Study reminders run daily at 19:00 `Asia/Ho_Chi_Minh` (`@Cron` in `RemindersService`). A verified, unlocked learner who has not studied for `REMINDER_INACTIVE_DAYS` (3) days gets an email, at most one per `REMINDER_COOLDOWN_DAYS` (7) days and at most `REMINDER_MAX_IN_ROW` (3) in a row until they study again. "Studied" means any of: sign-up, marking a word learned, a review, a finished daily review. Every email has an unsubscribe link (`users.reminderEmails`). Run a single backend instance, or the job runs twice.
- Email settings are in `.env` (`MAIL_*`). With no `MAIL_HOST` in development, emails are printed in the backend log; in production a missing `MAIL_HOST` makes sending fail.

## 3. Learning path

| Method | Path                           | Notes                                                                                                                                                   | Success `data`            |
| ------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| GET    | `/levels`                      | Available levels, ordered by `sortOrder`                                                                                                                | `[Level]`                 |
| GET    | `/levels/:id`                  | One level                                                                                                                                               | `Level`                   |
| POST   | `/levels`                      | Admin only; body `{ name, description?, sortOrder? }`                                                                                                   | `Level`                   |
| PATCH  | `/levels/:id`                  | Admin only; partial level fields                                                                                                                        | `Level`                   |
| DELETE | `/levels/:id`                  | Admin only                                                                                                                                              | `{ id }`                  |
| GET    | `/topics?levelId=<uuid>`       | Logged-in users; required level UUID; ordered by `sortOrder`; each topic includes `vocabularyCount` and `grammarCount`                                  | `[Topic]`                 |
| GET    | `/topics/:id`                  | Logged-in users; one topic                                                                                                                              | `Topic`                   |
| POST   | `/topics`                      | Admin only; body `{ name, levelId, description?, sortOrder? }`                                                                                          | `Topic`                   |
| PATCH  | `/topics/:id`                  | Admin only; partial topic fields, optional `levelId`                                                                                                    | `Topic`                   |
| DELETE | `/topics/:id`                  | Admin only                                                                                                                                              | `{ id }`                  |
| GET    | `/vocabularies?topicId=<uuid>` | Logged-in users; required topic UUID; ordered by `sortOrder`, then `createdAt`; each vocabulary includes examples ordered by `createdAt`                | `[Vocabulary]`            |
| GET    | `/vocabularies/:id`            | Logged-in users; one vocabulary with examples ordered by `createdAt`                                                                                    | `Vocabulary`              |
| GET    | `/grammars?topicId=<uuid>`     | Logged-in users; required topic UUID; ordered by `sortOrder`, then `createdAt`; each grammar includes examples ordered by `sortOrder`, then `createdAt` | `[Grammar]`               |
| GET    | `/grammars/:id`                | Logged-in users; one grammar with examples                                                                                                              | `Grammar`                 |
| POST   | `/grammars`                    | Admin only; body `{ title, content, topicId, sortOrder?, examples: [{ korean, meaning }] }`; examples required, 1–20                                    | `Grammar` with `examples` |
| PATCH  | `/grammars/:id`                | Admin only; partial grammar fields; optional `examples` replaces all existing examples (1–20 when supplied)                                             | `Grammar` with `examples` |
| DELETE | `/grammars/:id`                | Admin only; deleting a grammar cascades to its examples                                                                                                 | `{ id }`                  |

`Topic`:

```json
{
  "id": "uuid",
  "name": "Chào hỏi",
  "description": null,
  "sortOrder": 0,
  "levelId": "uuid",
  "vocabularyCount": 12,
  "grammarCount": 5,
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

Topic names must be unique within a level. Creating or moving a topic requires an existing `levelId`; deleting a level cascades to its topics.
The vocabulary list requires `topicId`; a missing or invalid UUID returns `400`, and a topic that does not exist returns `404 TOPIC_NOT_FOUND`. A missing vocabulary returns `404 VOCABULARY_NOT_FOUND`.
Grammar examples require non-empty `korean` and `meaning` strings of at most 500 characters; both values are trimmed. Examples are stored with `grammarId`, `vocabularyId: null`, and `sortOrder` matching their array position. Grammar creation and example creation, as well as grammar updates and example replacement, each run in a single transaction. Omitting `examples` in a PATCH leaves existing examples unchanged. The grammar list requires `topicId`; a missing or invalid UUID returns `400`, and an unknown topic returns `404 TOPIC_NOT_FOUND`. An unknown grammar returns `404 GRAMMAR_NOT_FOUND`.

`Grammar` response example:

```json
{
  "id": "uuid",
  "title": "N + 이에요/예요",
  "content": "<p>Giới thiệu danh từ.</p>",
  "sortOrder": 0,
  "topicId": "uuid",
  "examples": [
    {
      "id": "uuid",
      "korean": "저는 학생이에요.",
      "meaning": "Tôi là học sinh.",
      "grammarId": "uuid",
      "vocabularyId": null,
      "sortOrder": 0,
      "createdAt": "2026-01-01T00:00:00.000Z",
      "updatedAt": "2026-01-01T00:00:00.000Z"
    }
  ],
  "createdAt": "2026-01-01T00:00:00.000Z",
  "updatedAt": "2026-01-01T00:00:00.000Z"
}
```

## 4. Vocabulary review

| Method | Path                                | Notes                                                                                                  | Success `data`                                                                                                                                                               |
| ------ | ----------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/topics/:id/review?format=&limit=` | `format`: `type-meaning` \| `type-korean` \| `match-pairs`                                             | `{ format, questions: [{ itemId, prompt }] }`; for `match-pairs`: `{ format, pairs: { korean: [{ itemId, text }], meaning: [{ itemId, text }] } }` (meaning column shuffled) |
| POST   | `/topics/:id/review/submit`         | Body `{ format, answers: [{ itemId, answer }] }`; answers are compared after trimming and case-folding | `{ correct, total, revisit: [{ itemId, korean, meaningVi }] }`                                                                                                               |

A review session does not change learned/not-learned state in v1.

### 4.1 Learned words, streak and daily review (implemented)

Implemented in `backend/src/modules/study/` (tables `learned_vocabularies`, `study_days`). All endpoints need a logged-in user and only touch that user's own data.

A word is "learned" when the learner presses "Đã nhớ" on a flashcard ("Cần ôn" removes it). The daily review builds 4 stages, one per review game (`choice`, `builder`, `memory`, `typing`) in random order, each with up to 5 random learned words. Finishing all stages counts today toward the streak. Days are calendar days in `Asia/Ho_Chi_Minh` (`STUDY_TIMEZONE` in `streak.ts`). The streak stays alive until the end of the day after the last study day.

| Method | Path                           | Notes                                                                                                                                                     | Success `data`                                                                                                           |
| ------ | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/study/learned?topicId=`      | Learned words, optionally of one topic                                                                                                                    | `{ count, items: [{ vocabularyId, topicId }] }`                                                                          |
| PUT    | `/study/learned`               | Body `{ vocabularyIds: [uuid] (1-500), learned: boolean }`. Idempotent. Unknown id -> `404 VOCABULARY_NOT_FOUND`                                          | `{ learnedCount }`                                                                                                       |
| GET    | `/study/streak`                | Current and longest streak, whether today is done, last 7 days                                                                                            | `{ today, current, longest, studiedToday, last7Days: [{ date, studied }], learnedCount, minWords }`                      |
| GET    | `/study/daily-review`          | Needs at least `minWords` (4) learned words, else `400 NOT_ENOUGH_LEARNED_WORDS`                                                                          | `{ date, stages: [{ game, words: [{ id, korean, meaning, pronunciation, topicId }] }], pool: [word] }`                   |
| POST   | `/study/daily-review/complete` | Body `{ results: [{ vocabularyId, correct }] }` (1-200). Updates per-word counters and today's study day. Words not learned -> `400 INVALID_REVIEW_WORDS` | `{ ...streak, streakIncreased, session: { total, correct } }` (`streakIncreased` is false for a second session that day) |

### 4.2 Personal flashcards

All personal flashcard endpoints require an authenticated user and only return or mutate that user's own decks and cards. A deck title must be unique per user. Deleting a deck cascades to its cards.

| Method | Path | Body | Success `data` | Errors |
| ------ | ---- | ---- | -------------- | ------ |
| GET | `/personal-flashcards/decks` | — | `[{ id, title, description, cardCount, createdAt, updatedAt }]` ordered by `updatedAt` descending | 401 |
| POST | `/personal-flashcards/decks` | `{ title, description? }` | `PersonalDeck` | 400 validation, 401, 409 `DECK_TITLE_EXISTS` |
| GET | `/personal-flashcards/decks/:id` | — | `PersonalDeck` with `cards` ordered by `createdAt` descending | 401, 404 `DECK_NOT_FOUND` |
| PATCH | `/personal-flashcards/decks/:id` | Partial `{ title, description? }` | `PersonalDeck` | 400 validation, 401, 404 `DECK_NOT_FOUND`, 409 `DECK_TITLE_EXISTS` |
| DELETE | `/personal-flashcards/decks/:id` | — | `{ id }` | 401, 404 `DECK_NOT_FOUND` |
| POST | `/personal-flashcards/decks/:id/cards` | `{ word, meaning, example?, note? }` | `PersonalCard` | 400 validation, 401, 404 `DECK_NOT_FOUND` |
| PATCH | `/personal-flashcards/cards/:cardId` | Partial `{ word, meaning, example?, note? }` | `PersonalCard` | 400 validation, 401, 404 `CARD_NOT_FOUND` |
| DELETE | `/personal-flashcards/cards/:cardId` | — | `{ id }` | 401, 404 `CARD_NOT_FOUND` |

`PersonalDeck` has `title` (100 characters) and nullable `description` (300 characters). `PersonalCard` has `word` (200), `meaning` (500), nullable `example` (1000) and nullable `note` (300). A deck or card not owned by the current user is returned as not found.

### 4.3 Highlight translation (implemented)

Requires an authenticated user. Korean text is cached by exact trimmed source text in `translation_cache`; cache hits do not call Gemini.

| Method | Path | Body | Success `data` | Errors |
| ------ | ---- | ---- | -------------- | ------ |
| POST | `/ai/translate` | `{ text }` (trimmed, 1–200 characters) | `{ text, meaningVi, partOfSpeech, pronunciation, exampleKo, exampleVi, cached }` | 400 validation, 401, 502 `AI_SERVICE_FAILED`, 503 `AI_NOT_CONFIGURED` |

Gemini credentials are configured through `GEMINI_API_KEY`; `GEMINI_MODEL` defaults to `gemini-2.5-flash`. The frontend can save a returned translation as a personal flashcard using the personal flashcard endpoints above.

## 5. Scan to speech

| Method | Path        | Body                                                            | Success `data`              | Errors                                                                             |
| ------ | ----------- | --------------------------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------- |
| POST   | `/scan/ocr` | `multipart/form-data`, field `image` (jpg, png, webp, max 5 MB) | `{ text }`                  | 400 unsupported format or too large, 422 no readable text, 502 OCR service failure |
| POST   | `/scan/tts` | `{ text }` (max 500 characters)                                 | `{ audioBase64, mimeType }` | 400 empty or too long, 502 TTS service failure                                     |

The frontend plays the audio from a data URL built from `audioBase64`. Nothing is stored.

## 6. Sentence practice

| Method | Path                 | Body           | Success `data`                                                | Errors                                      |
| ------ | -------------------- | -------------- | ------------------------------------------------------------- | ------------------------------------------- |
| POST   | `/practice/sentence` | `{ sentence }` | `{ isCorrect, explanationVi, correctedSentence, suggestion }` | 400 empty, 429 rate limited, 502 AI failure |

Single-turn: each request is evaluated alone. `correctedSentence` is `null` when `isCorrect` is true; `suggestion` is optional.

## 7. TOPIK practice

Implemented in `backend/src/modules/topik/` (tables `topik_exams`, `topik_questions`, `topik_attempts`). An exam has a flat list of `reading`, `listening`, and TOPIK II `writing` questions. Reading/listening questions have exactly 4 options and an answer index. Writing questions store type 51–54, prompt (`text`), optional supplemental text (`writingInfo`), optional character limits, optional model answer/essay and optional grading criteria; the existing question image fields store illustrations or chart images. Questions may be saved incomplete in either draft or published status for later editing. The new writing fields are nullable so existing exam rows remain valid.

Learner endpoints (any logged-in user; published exams only, otherwise `404 TOPIK_EXAM_NOT_FOUND`):

| Method | Path                       | Notes                                                                                                                                        | Success `data`                                                                                          |
| ------ | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| GET    | `/topik-exams`             | Published exams, newest year first; audio public IDs are not returned                                                                       | `[{ id, title, level, year, round, durationMinutes, status, description, audioUrl, questionCount }]`    |
| GET    | `/topik-exams/attempts/me` | All attempts of the current learner, oldest first                                                                                            | `[{ id, examId, score, correct, total, durationSec, createdAt }]`                                       |
| GET    | `/topik-exams/:id`         | One published exam with media URLs and question ranges. **Public IDs, `answerIndex`, `explanation`, model essays and grading criteria are not included** | `{ ...exam, audioUrl, questions: [{ id, section, text, passage, script, options, imageUrl, audioStartSec, audioEndSec, category, sortOrder, writingType, writingInfo, minCharacters, maxCharacters }] }` |
| POST   | `/topik-exams/:id/submit`  | Body `{ answers: [{ questionId, answerIndex }], durationSec }`. The server grades (unanswered = wrong, score = round(correct / total x 100)) | `{ attemptId, score, correct, total, durationSec, review: [{ questionId, answerIndex, explanation }] }` |
| POST   | `/topik-exams/:id/questions/:questionId/grade-writing` | Body `{ answerText }`; grades a published writing question within its saved character limit | AI grading response including the saved model essay, shown after submission |

Admin endpoints (`admin` role, others get `403`). Drafts are included and answers are returned:

| Method | Path                     | Notes                                                                                                                 | Success `data`              |
| ------ | ------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| GET    | `/admin/topik-exams`     | All exams (draft and published), including audio URL and public ID                                                     | `[Exam with questionCount]` |
| GET    | `/admin/topik-exams/:id` | One exam with all questions, media URLs/public IDs, correct answers and explanations                                   | `Exam with questions`       |
| POST   | `/admin/topik-exams`     | Body `{ title, level, year, round?, durationMinutes, status?, description?, audioUrl?, audioPublicId?, questions: [Question] }`; 1-200 questions | `Exam with questions` (201) |
| PATCH  | `/admin/topik-exams/:id` | Partial exam fields; optional `questions` **replaces all** existing questions (1-200 when supplied)                   | `Exam with questions`       |
| DELETE | `/admin/topik-exams/:id` | Cascades to its questions and learners' attempts                                                                      | `{ id }`                    |

`Question` body for reading/listening: `{ section: reading|listening, text?, passage?, script?, options: [4 strings], answerIndex: 0-3, explanation?, imageUrl?, imagePublicId?, audioStartSec?, audioEndSec?, category?, sourceNumber?: 1-500 | null }`. For writing: `{ section: writing, text?, writingType?: 51|52|53|54, writingInfo?, minCharacters?, maxCharacters?, modelEssay?, gradingCriteria?, imageUrl?, imagePublicId?, sourceNumber?: 1-500 | null }`; writing questions do not require options or `answerIndex`, and are allowed only on TOPIK II exams. `sourceNumber` stores the original question number printed in the source PDF and is optional. `audioStartSec` and `audioEndSec` are non-negative numbers with at most one decimal place and are allowed only for listening questions; when both are present, end must be greater than start. `category` is at most 100 characters. Media URLs must use HTTPS, except HTTP URLs when using the local storage driver in development; public IDs must match the existing storage validation rules for their media kind. `level` is `TOPIK I` or `TOPIK II`; `status` is `draft` or `published` (default `draft`).

Admin PDF scanner endpoints (admin role required):

| Method | Path | Body | Success `data` | Errors |
| ------ | ---- | ---- | -------------- | ------ |
| POST | `/ai/topik/ocr-question` | `{ imageBase64, mimeType: image/png\|image/jpeg\|image/webp, mode: single\|page, defaultSection?: reading\|listening\|writing, strictSection?: boolean }` | `{ questions: [{ questionNumber, section, writingType?, writingInfo?, text, passage, options: [4 strings], category, script }] }` | 400 validation, 401, 403, 502 `AI_SERVICE_FAILED`, 503 `AI_NOT_CONFIGURED` |
| POST | `/ai/topik/parse-answers` | `{ text }` (trimmed, 1–100,000 characters) | `{ answers: [{ questionNumber, answerIndex }] }`; answer index is 0–3 | 400 validation, 401, 403, 502 `AI_SERVICE_FAILED`, 503 `AI_NOT_CONFIGURED` |
| POST | `/ai/topik/parse-scripts` | `{ text }` (trimmed, 1–100,000 characters) or `{ pages: [{ imageBase64, mimeType }] }` (1–10 images; transcript UI sends one selected region/page) | `{ scripts: [{ questionNumber, script }] }` | 400 validation, 401, 403, 502 `AI_SERVICE_FAILED`, 503 `AI_NOT_CONFIGURED` |

OCR question options are normalized to four strings. Missing/unusable OCR question content returns `502 AI_SERVICE_FAILED`; unknown section values use `defaultSection` or `reading`. When `strictSection` is true, all OCR questions use `defaultSection`. Empty text/options are allowed for image-led or shared-instruction questions when another question field contains content. Answer and script entries with invalid question numbers or answer indexes are discarded.

Authenticated users can request a short Gemini explanation after answering a question:

| Method | Path | Body | Success `data` | Errors |
| ------ | ---- | ---- | -------------- | ------ |
| POST | `/ai/topik/explain-question` | `{ section: reading\|listening\|writing, text?, passage?, script?, studentAnswer?, referenceAnswer?, options?: [up to 4 strings], correctAnswerIndex?: 0-3, selectedAnswerIndex?: 0-3, imageUrl? }`; text is limited to 1,000 characters, passage to 5,000, script and student answer to 3,000 and 5,000 respectively, reference answer to 10,000, and image URL to 2,048 | `{ explanationVi }` | 400 validation, 401, 502 `AI_SERVICE_FAILED`, 503 `AI_NOT_CONFIGURED` |

The endpoint explains why the correct choice is right and, when applicable, why the learner's choice is wrong. For writing questions it compares the learner's answer with the reference answer, or TOPIK II criteria when no reference answer exists. Readable local upload or Cloudinary images are sent to Gemini; unreadable or unsupported image URLs fall back to text-only explanation.

Error codes: `TOPIK_EXAM_NOT_FOUND` (404), `TOPIK_EXAM_TITLE_EXISTS` (409), `TOPIK_LISTENING_SCRIPT_REQUIRED`, `TOPIK_OPTIONS_DUPLICATED`, `TOPIK_OPTIONS_REQUIRED`, `TOPIK_WRITING_FIELDS_REQUIRED`, `TOPIK_WRITING_LENGTH_INVALID`, `TOPIK_WRITING_QUESTION_NOT_FOUND`, `TOPIK_INVALID_ANSWER` (400).

## 8. AI chat with feedback (Proposed)

| Method | Path                      | Body                           | Success `data`                                                                                                              |
| ------ | ------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/chat/messages`          | `{ conversationId?, message }` | `{ conversationId, reply, feedback: { corrections: [{ original, corrected, explanationVi }], vocabularyNotes: [string] } }` |
| GET    | `/chat/conversations/:id` | —                              | `{ id, messages: [{ role, content, createdAt }] }`                                                                          |

Contradicts the PRD non-goal "open chatbot": needs a PRD revision first.

## 9. Admin (role `admin`)

| Method | Path                    | Body / query                                                                                                                                                     | Success `data`                                                                                                                                                                                                                                                        |
| ------ | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/admin/users`          | `?current=&pageSize=&search=&goal=&locked=&minInactiveDays=&exactInactiveDays=&neverLoggedIn=`; inactivity filters use Vietnam calendar dates; `search` matches email; lists learners only, newest first | `{ items: [{ id, email, role, goal, locked, createdAt, lastLoginAt, daysSinceLogin }], meta, summary: { total, active, locked } }`; `summary` counts all learners and ignores the filters |
| PATCH  | `/admin/users/:id/lock` | `{ locked: boolean }`                                                                                                                                            | `{ id, locked }`; 404 `USER_NOT_FOUND`, 403 `CANNOT_LOCK_ADMIN`                                                                                                                                                                                                       |
| GET    | `/admin/stats`          | —                                                                                                                                                                | `{ totalUsers, byGoal: { conversation, topik }, totalTopics, topicsByLevel: [{ levelId, name, count }], totalVocabularies, totalGrammars, vocabulariesWithExamples }`; `totalUsers` counts learners only                                                              |
| GET    | `/admin/contents`       | `?current=&pageSize=&search=&type=&topicId=`; `type`: `vocabulary` \| `grammar`; `search` matches korean, pronunciation and meaning (grammar: title and content) | `{ items: [{ id, type, korean, pronunciation, meaning, topicId, topicName, createdAt }], meta, summary: { all, vocabulary, grammar } }`; for grammar, `korean` is the title and `meaning` is the content; `summary` follows `search` and `topicId` but ignores `type` |
| POST   | `/vocabularies`         | `{ korean, meaning, topicId, pronunciation?, sortOrder? }`                                                                                                       | `Vocabulary`; 404 `TOPIC_NOT_FOUND`                                                                                                                                                                                                                                   |
| PATCH  | `/vocabularies/:id`     | Partial vocabulary fields, optional `topicId`                                                                                                                    | `Vocabulary`; 404 `VOCABULARY_NOT_FOUND` / `TOPIC_NOT_FOUND`                                                                                                                                                                                                          |
| POST   | `/vocabularies/import`  | `multipart/form-data`: `file` (.xlsx) and `topicId`; columns `Từ tiếng Hàn` (required), `Phát âm`, `Nghĩa tiếng Việt` (required)                                 | `{ imported }`; all-or-nothing                                                                                                                                                                                                                                        |
| DELETE | `/vocabularies/:id`     | —                                                                                                                                                                | `{ id }`; its example sentences are deleted too                                                                                                                                                                                                                       |
| POST   | `/grammars`             | `{ title, content, topicId, sortOrder? }`                                                                                                                        | `Grammar`; 404 `TOPIC_NOT_FOUND`                                                                                                                                                                                                                                      |
| PATCH  | `/grammars/:id`         | Partial grammar fields, optional `topicId`                                                                                                                       | `Grammar`; 404 `GRAMMAR_NOT_FOUND` / `TOPIC_NOT_FOUND`                                                                                                                                                                                                                |
| POST   | `/grammars/import`      | `multipart/form-data`: `file` (.xlsx) and `topicId`; columns `Ngữ pháp` and `Giải thích`, both required                                                          | `{ imported }`; all-or-nothing                                                                                                                                                                                                                                        |
| DELETE | `/grammars/:id`         | —                                                                                                                                                                | `{ id }`; its example sentences are deleted too                                                                                                                                                                                                                       |

All endpoints in this section and the vocabulary/grammar writes are admin-only. Learner-facing reads of vocabulary and grammar are not implemented yet. Learning content endpoints use `/topics` rather than `/admin/topics`; topic create/update/delete are admin-only. Deleting a topic with vocabularies or grammar requires a confirmation step in the frontend. A locked user cannot log in (`403 ACCOUNT_LOCKED`). Example sentences have no endpoints yet.

Excel import (`POST /vocabularies/import`, `POST /grammars/import`): only the first sheet is read, row 1 is the header (matched by name, column order does not matter), blank rows are skipped, and the limits are 2 MB and 500 data rows. Rows are appended to the topic after its current highest `sortOrder`, in file order. Every row is validated first: if any row is invalid nothing is saved and the response is `400 { message: 'IMPORT_INVALID_ROWS', total, errors: [{ row, field, code }] }` (at most 50 errors listed; `code` is `REQUIRED`, `TOO_LONG`, `DUPLICATE_IN_FILE` or `DUPLICATE_EXISTING`; a duplicate is the same korean/title and meaning/content within the topic, case-insensitive). Other errors: `400 IMPORT_FILE_REQUIRED`, `IMPORT_INVALID_FILE` (not a .xlsx), `IMPORT_EMPTY`, `IMPORT_MISSING_COLUMNS { columns }`, `IMPORT_TOO_MANY_ROWS { max }`, `413` (file over 2 MB), `404 TOPIC_NOT_FOUND`. Templates for admins live in `frontend/public/templates`.

## 10. Uploads

Admin-only endpoints use `Authorization: Bearer <accessToken>` and the standard response envelope. Uploads are stored locally by default; configure Cloudinary as the alternate storage driver.

| Method | Path                   | Body / limits                                                                                         | Success `data`                                      | Errors |
| ------ | ---------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------ |
| POST   | `/admin/uploads/image` | `multipart/form-data`, field `file`; JPEG, PNG or WebP; maximum 5 MB                                  | `{ url, publicId, kind: "image", bytes, mimeType }` (201) | 400 `FILE_REQUIRED`, 400 `UNSUPPORTED_FILE_TYPE`, 413 `FILE_TOO_LARGE`, 502 `STORAGE_UPLOAD_FAILED` |
| POST   | `/admin/uploads/audio` | `multipart/form-data`, field `file`; MP3, M4A/AAC, WAV or OGG; maximum 90 MB                         | `{ url, publicId, kind: "audio", bytes, mimeType }` (201) | 400 `FILE_REQUIRED`, 400 `UNSUPPORTED_FILE_TYPE`, 413 `FILE_TOO_LARGE`, 502 `STORAGE_UPLOAD_FAILED` |
| DELETE | `/admin/uploads`       | JSON `{ publicId, kind: "image" \| "audio" }`; `publicId` must match the selected kind                 | `null` (200)                                        | 400 `INVALID_PUBLIC_ID`, 404 `STORAGE_FILE_NOT_FOUND`, 502 `STORAGE_DELETE_FAILED` |

Delete accepts only IDs generated for the specified kind: local image IDs `images/<uuid>.<jpg|jpeg|png|webp>`, local audio IDs `audio/<uuid>.<mp3|m4a|aac|wav|ogg>`, Cloudinary image IDs `ktutor/images/<uuid>`, and Cloudinary audio IDs `ktutor/audio/<uuid>`. IDs longer than 200 characters, traversal segments, backslashes, leading slashes, drive-letter paths, URL-encoded sequences, null bytes, and IDs with a mismatched kind or prefix return `400 INVALID_PUBLIC_ID` before the storage driver is called. A valid ID for a missing file still returns `404 STORAGE_FILE_NOT_FOUND`.

Both uploads validate the declared MIME type, filename extension and file signature. Local URLs are served under `/uploads` with byte-range support. The upload operation itself does not store metadata in the database; the TOPIK admin editor persists the returned URL and public ID when the exam is saved. The learner API exposes media URLs and question ranges but never exposes public IDs.

Implementation status: Implemented and verified via backend unit tests and Playwright E2E (`e2e/topik-media.spec.mjs`). The full backend lint command currently reports existing formatting issues in untouched files.

## 11. Decisions to confirm

1. Minimum password length: 8 characters.
2. Access token only, expires after 1 day, no refresh token in v1.
3. Image upload: jpg, png, webp, max 5 MB.
4. TTS returns base64 JSON instead of a binary stream.
5. Sections 7 and 8 stay Proposed until the PRD is revised.
6. A locked user is blocked at login and rejected with `403` on later requests.

## 12. TOPIK II writing

| Method | Path | Body | Success `data` | Errors |
| --- | --- | --- | --- | --- |
| POST | `/ai/topik/ocr-writing` | Authenticated multipart: `image` (JPEG/PNG/WebP, max 10 MB), `corners` (JSON array of four `[x,y]` points), `rows` (1–40), `rotationDeg` (0/90/180/270), `tiltDeg` (-15..15) | `{ rows, confidences, flags, alignWarning, elapsedMs }` | 400 validation / `FILE_REQUIRED` / `UNSUPPORTED_FILE_TYPE`; 401; 503 `AI_OCR_UNAVAILABLE` |
| POST | `/ai/topik/grade-writing` | `{ questionNumber: 51 \| 52 \| 53 \| 54, promptText, answerText }` (non-empty strings, up to 3000 characters) | `{ score, maxScore, criteria: [{ name, score, maxScore, commentVi }], corrections: [{ original, corrected, explanationVi }], modelEssay, overallFeedbackVi }`; questions 51/52 grade the two blanks for 20 points total | 400 validation; 401; 502 `AI_SERVICE_FAILED`; 503 `AI_NOT_CONFIGURED` |

Writing OCR is served by the separate FastAPI service at `AI_SERVICE_URL` (default `http://localhost:8001`). The grading endpoint uses the configured Gemini model. Both endpoints require a logged-in user.

## 13. Notifications

| Method | Path | Body | Success `data` | Access / errors |
| --- | --- | --- | --- | --- |
| POST | `/admin/notifications` | `{ title, body, userId? }` or `{ title, body, userIds: [uuid, ...] }`; title 1–120 chars, body 1–500 chars; omit both recipient properties to send to all learners | `{ sentCount }` | Admin; 400 validation; 404 `LEARNER_NOT_FOUND` for a missing single recipient |
| GET | `/admin/notifications` | — | Latest 300 sent notification records with `user.email`, title, body, `isRead`, `reaction`, and `createdAt` | Admin |
| GET | `/notifications` | — | `{ items: latest 30 notifications, unreadCount }` for the authenticated user | Authenticated |
| PATCH | `/notifications/:id/read` | `{ reaction? }`, where reaction is `❤️`, `🔥`, or `👍` | Updated notification | Authenticated; 404 `NOTIFICATION_NOT_FOUND` if it does not belong to the current user |

Mobile polls the learner endpoint while active and schedules local device notifications. This works over the local network while the backend is reachable; it does not use a remote push service.
