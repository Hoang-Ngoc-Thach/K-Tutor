ALTER TABLE topik_questions
  MODIFY COLUMN section ENUM('reading', 'listening', 'writing') NOT NULL DEFAULT 'reading',
  MODIFY COLUMN answerIndex INT NULL,
  ADD COLUMN writing_type INT NULL,
  ADD COLUMN writing_info TEXT NULL,
  ADD COLUMN min_characters INT NULL,
  ADD COLUMN max_characters INT NULL,
  ADD COLUMN model_essay TEXT NULL,
  ADD COLUMN grading_criteria TEXT NULL;
