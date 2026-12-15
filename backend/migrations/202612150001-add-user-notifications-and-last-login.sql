ALTER TABLE users
  ADD COLUMN lastLoginAt DATETIME NULL;

CREATE TABLE user_notifications (
  id VARCHAR(36) NOT NULL,
  userId VARCHAR(36) NOT NULL,
  title VARCHAR(120) NOT NULL,
  body VARCHAR(500) NOT NULL,
  isRead TINYINT(1) NOT NULL DEFAULT 0,
  readAt DATETIME NULL,
  reaction VARCHAR(20) NULL,
  createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX IDX_user_notifications_user_created (userId, createdAt),
  INDEX IDX_user_notifications_user_unread (userId, isRead),
  CONSTRAINT FK_user_notifications_user FOREIGN KEY (userId)
    REFERENCES users (id) ON DELETE CASCADE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
