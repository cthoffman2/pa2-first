-- Run this on your MySQL database if you prefer not to use EF migrations.
-- Adds recurring package columns to training_sessions.

ALTER TABLE training_sessions
  ADD COLUMN start_date datetime(6) NULL,
  ADD COLUMN end_date datetime(6) NULL,
  ADD COLUMN weeks_duration int NULL,
  ADD COLUMN sessions_per_week int NULL,
  ADD COLUMN recurring_schedule varchar(500) NULL;
