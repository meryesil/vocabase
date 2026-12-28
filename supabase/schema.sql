-- VocaBase PostgreSQL Şeması (Supabase SQL Editor için isteğe bağlı)
-- Not: Uygulama ilk çalıştığında tabloları otomatik olarak da oluşturur.

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  exam_goal VARCHAR(255),
  exam_field VARCHAR(50),
  target_score NUMERIC(5,2),
  has_taken_exam BOOLEAN DEFAULT FALSE,
  prev_exam_type VARCHAR(20),
  prev_exam_score NUMERIC(5,2),
  prev_exam_correct SMALLINT,
  prev_exam_wrong SMALLINT,
  avatar_url TEXT,
  bio TEXT DEFAULT '',
  study_note VARCHAR(160) DEFAULT '',
  xp INTEGER DEFAULT 0,
  streak_days INTEGER DEFAULT 0,
  last_active_date VARCHAR(50),
  daily_goal INTEGER DEFAULT 15,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sections (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT DEFAULT '',
  color VARCHAR(50) DEFAULT '#6366f1',
  icon VARCHAR(50) DEFAULT 'book',
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS words (
  id SERIAL PRIMARY KEY,
  section_id INTEGER NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  english VARCHAR(255) NOT NULL,
  turkish VARCHAR(255) NOT NULL,
  example TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  mastery_level INTEGER DEFAULT 0,
  last_quizzed TIMESTAMPTZ,
  word_type VARCHAR(50) DEFAULT 'Genel',
  synonyms TEXT DEFAULT '',
  antonyms TEXT DEFAULT '',
  difficulty INTEGER DEFAULT 2,
  is_favorite INTEGER DEFAULT 0,
  correct_count INTEGER DEFAULT 0,
  wrong_count INTEGER DEFAULT 0,
  next_review_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS study_notes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note_date DATE NOT NULL DEFAULT CURRENT_DATE,
  title VARCHAR(200) NOT NULL,
  category VARCHAR(60) DEFAULT 'Ders Kaydı',
  content TEXT DEFAULT '',
  duration_minutes INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS study_sessions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_date DATE NOT NULL DEFAULT CURRENT_DATE,
  mode VARCHAR(30) DEFAULT 'pomodoro',
  duration_minutes INTEGER NOT NULL,
  label VARCHAR(160) DEFAULT '',
  completed_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS study_note_files (
  id SERIAL PRIMARY KEY,
  note_id INTEGER NOT NULL REFERENCES study_notes(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(120) NOT NULL,
  file_size INTEGER NOT NULL,
  file_data BYTEA NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sections_user ON sections(user_id);
CREATE INDEX IF NOT EXISTS idx_words_section ON words(section_id);
CREATE INDEX IF NOT EXISTS idx_words_user ON words(user_id);
CREATE INDEX IF NOT EXISTS idx_study_notes_user_date ON study_notes(user_id, note_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_sessions_user_date ON study_sessions(user_id, session_date DESC, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_study_note_files_note ON study_note_files(note_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_study_note_files_user ON study_note_files(user_id);
