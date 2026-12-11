-- Cross-Account TMD User-to-User Chat Schema
-- Allows any Track My Day account (Main Admin or Sub-Admin) to discover and chat with any other TMD user.

-- 1. Publicly discoverable Chat Profiles directory
CREATE TABLE IF NOT EXISTS tmd_chat_profiles (
  user_id TEXT PRIMARY KEY,
  chat_code TEXT UNIQUE NOT NULL,
  username TEXT,
  email TEXT,
  display_name TEXT NOT NULL,
  avatar_type TEXT DEFAULT 'letter',
  avatar_value TEXT DEFAULT 'U',
  role TEXT DEFAULT 'admin',
  last_seen_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tmd_chat_profiles_email ON tmd_chat_profiles(email);
CREATE INDEX IF NOT EXISTS idx_tmd_chat_profiles_username ON tmd_chat_profiles(username);
CREATE INDEX IF NOT EXISTS idx_tmd_chat_profiles_code ON tmd_chat_profiles(chat_code);

ALTER TABLE tmd_chat_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on tmd_chat_profiles" ON tmd_chat_profiles;
CREATE POLICY "Allow public select on tmd_chat_profiles" ON tmd_chat_profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on tmd_chat_profiles" ON tmd_chat_profiles;
CREATE POLICY "Allow public insert on tmd_chat_profiles" ON tmd_chat_profiles FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on tmd_chat_profiles" ON tmd_chat_profiles;
CREATE POLICY "Allow public update on tmd_chat_profiles" ON tmd_chat_profiles FOR UPDATE USING (true) WITH CHECK (true);

-- 2. 1-to-1 Conversations across any two TMD users
CREATE TABLE IF NOT EXISTS tmd_chat_conversations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  room_key TEXT UNIQUE NOT NULL,
  participant_a TEXT NOT NULL,
  participant_b TEXT NOT NULL,
  initiated_by TEXT NOT NULL,
  blocked_by TEXT,
  last_message_text TEXT DEFAULT '',
  last_message_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tmd_chat_conv_a ON tmd_chat_conversations(participant_a);
CREATE INDEX IF NOT EXISTS idx_tmd_chat_conv_b ON tmd_chat_conversations(participant_b);
CREATE INDEX IF NOT EXISTS idx_tmd_chat_conv_last_at ON tmd_chat_conversations(last_message_at DESC);

ALTER TABLE tmd_chat_conversations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on tmd_chat_conversations" ON tmd_chat_conversations;
CREATE POLICY "Allow public select on tmd_chat_conversations" ON tmd_chat_conversations FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on tmd_chat_conversations" ON tmd_chat_conversations;
CREATE POLICY "Allow public insert on tmd_chat_conversations" ON tmd_chat_conversations FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on tmd_chat_conversations" ON tmd_chat_conversations;
CREATE POLICY "Allow public update on tmd_chat_conversations" ON tmd_chat_conversations FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete on tmd_chat_conversations" ON tmd_chat_conversations;
CREATE POLICY "Allow public delete on tmd_chat_conversations" ON tmd_chat_conversations FOR DELETE USING (true);

-- 3. Chat Messages
CREATE TABLE IF NOT EXISTS tmd_chat_messages (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES tmd_chat_conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tmd_chat_msg_conv_created ON tmd_chat_messages(conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_tmd_chat_msg_unread ON tmd_chat_messages(conversation_id, read_at);

ALTER TABLE tmd_chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public select on tmd_chat_messages" ON tmd_chat_messages;
CREATE POLICY "Allow public select on tmd_chat_messages" ON tmd_chat_messages FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on tmd_chat_messages" ON tmd_chat_messages;
CREATE POLICY "Allow public insert on tmd_chat_messages" ON tmd_chat_messages FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on tmd_chat_messages" ON tmd_chat_messages;
CREATE POLICY "Allow public update on tmd_chat_messages" ON tmd_chat_messages FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public delete on tmd_chat_messages" ON tmd_chat_messages;
CREATE POLICY "Allow public delete on tmd_chat_messages" ON tmd_chat_messages FOR DELETE USING (true);

-- 4. Enable Supabase Realtime for instant message & presence updates
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE tmd_chat_profiles;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE tmd_chat_conversations;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE tmd_chat_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
