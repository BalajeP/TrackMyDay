-- Upgrade TMD Chat: Disappearing Messages (1d / 2d / 1w) + Automatic Month-End Purge

-- 1. Track conversation vanish timer preference ('month_end' | '1d' | '2d' | '1w')
ALTER TABLE tmd_chat_conversations
  ADD COLUMN IF NOT EXISTS vanish_mode TEXT NOT NULL DEFAULT 'month_end';

-- 2. Track per-message expiry & vanish_mode (defaults to end of current calendar month)
ALTER TABLE tmd_chat_messages
  ADD COLUMN IF NOT EXISTS vanish_mode TEXT NOT NULL DEFAULT 'month_end';

ALTER TABLE tmd_chat_messages
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE
  DEFAULT (date_trunc('month', NOW()) + INTERVAL '1 month' - INTERVAL '1 millisecond');

-- Backfill any existing messages missing expires_at to end of their creation month
UPDATE tmd_chat_messages
SET expires_at = (date_trunc('month', created_at) + INTERVAL '1 month' - INTERVAL '1 millisecond')
WHERE expires_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_tmd_chat_msg_expires_at
  ON tmd_chat_messages(expires_at);

-- 3. Database cleanup function: deletes expired messages AND all messages from past months
CREATE OR REPLACE FUNCTION public.purge_expired_chat_messages()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted_count INTEGER := 0;
BEGIN
  DELETE FROM public.tmd_chat_messages
  WHERE expires_at <= NOW()
     OR date_trunc('month', created_at) < date_trunc('month', NOW());

  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

  -- Reset stale last_message_text for conversations whose messages all vanished
  UPDATE public.tmd_chat_conversations c
  SET last_message_text = ''
  WHERE c.last_message_text <> ''
    AND NOT EXISTS (
      SELECT 1 FROM public.tmd_chat_messages m WHERE m.conversation_id = c.id
    );

  RETURN v_deleted_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.purge_expired_chat_messages() TO anon, authenticated;

-- 4. Schedule automatic hourly & month-end cleanup via pg_cron if available on your Supabase plan
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'tmd_chat_vanish_purge',
      '15 * * * *',
      $cron$SELECT public.purge_expired_chat_messages();$cron$
    );
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;
