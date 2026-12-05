-- Destructive migration: back up the database before applying. The dropped
-- per-course toggle values cannot be restored without a backup.
ALTER TABLE "courses" DROP COLUMN "topic_mastery_enabled";