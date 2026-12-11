-- Upgrade TMD Chat with Request/Accept Consent Flow + X25519 End-to-End Encryption Keys

-- 1. Store each user's X25519 Public Key & encrypted key backup on tmd_chat_profiles
ALTER TABLE tmd_chat_profiles
  ADD COLUMN IF NOT EXISTS e2ee_public_key TEXT;

ALTER TABLE tmd_chat_profiles
  ADD COLUMN IF NOT EXISTS e2ee_key_backup TEXT;

-- 2. Add explicit request/accept consent status on tmd_chat_conversations
-- Existing pre-007 conversations default to 'accepted', then new rows default to 'pending'.
ALTER TABLE tmd_chat_conversations
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'accepted';

ALTER TABLE tmd_chat_conversations
  ALTER COLUMN status SET DEFAULT 'pending';

CREATE INDEX IF NOT EXISTS idx_tmd_chat_conv_status
  ON tmd_chat_conversations(status);
