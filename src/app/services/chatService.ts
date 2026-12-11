import { supabase } from '../../lib/supabaseClient';

export interface ChatProfile {
  user_id: string;
  chat_code: string;
  username: string | null;
  email: string | null;
  display_name: string;
  avatar_type: 'letter' | 'emoji' | 'photo';
  avatar_value: string;
  role: string;
  last_seen_at: string;
  updated_at: string;
}

export interface ChatConversation {
  id: string;
  room_key: string;
  participant_a: string;
  participant_b: string;
  initiated_by: string;
  blocked_by: string | null;
  last_message_text: string;
  last_message_at: string;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface EnrichedConversation {
  conversation: ChatConversation;
  peer: ChatProfile;
  unreadCount: number;
}

export const CHAT_SETUP_SQL = `-- Run this in your Supabase SQL Editor (supabase/migrations/006_create_tmd_chat_tables.sql)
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

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE tmd_chat_profiles; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE tmd_chat_conversations; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE tmd_chat_messages; EXCEPTION WHEN duplicate_object THEN NULL; END $$;`;

export function generateDeterministicChatCode(userId: string): string {
  const clean = (userId || 'tmd').trim();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const unsigned = hash >>> 0;
  const code = unsigned.toString(36).toUpperCase().padStart(4, '0').slice(-4);
  return `TMD-${code}`;
}

export function isMissingChatTableError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    msg.includes('tmd_chat_')
  );
}

export function makeRoomKey(userA: string, userB: string): string {
  return [userA, userB].sort().join('::');
}

export const chatService = {
  async upsertMyProfile(params: {
    userId: string;
    email?: string;
    username?: string;
    displayName: string;
    avatarType: 'letter' | 'emoji' | 'photo';
    avatarValue: string;
    role: string;
  }): Promise<{ profile: ChatProfile | null; missingTables: boolean; error?: string }> {
    const chatCode = generateDeterministicChatCode(params.userId);
    const now = new Date().toISOString();
    const record = {
      user_id: params.userId,
      chat_code: chatCode,
      username: (params.username || params.email?.split('@')[0] || '').trim().toLowerCase(),
      email: (params.email || '').trim().toLowerCase(),
      display_name: params.displayName.trim() || 'TMD User',
      avatar_type: params.avatarType,
      avatar_value: params.avatarValue,
      role: params.role || 'admin',
      last_seen_at: now,
      updated_at: now,
    };

    try {
      const { data, error } = await supabase
        .from('tmd_chat_profiles')
        .upsert(record, { onConflict: 'user_id' })
        .select('*')
        .single();

      if (error) {
        if (isMissingChatTableError(error)) {
          return { profile: null, missingTables: true, error: error.message };
        }
        return { profile: null, missingTables: false, error: error.message };
      }

      return { profile: data as ChatProfile, missingTables: false };
    } catch (err: any) {
      return {
        profile: null,
        missingTables: isMissingChatTableError(err),
        error: err?.message || 'Failed to register chat profile',
      };
    }
  },

  async touchLastSeen(userId: string): Promise<void> {
    if (!userId) return;
    try {
      await supabase
        .from('tmd_chat_profiles')
        .update({ last_seen_at: new Date().toISOString() })
        .eq('user_id', userId);
    } catch {
      // Ignore background heartbeat error
    }
  },

  async searchUsers(query: string, myUserId: string): Promise<{ users: ChatProfile[]; missingTables: boolean; error?: string }> {
    const q = query.trim().toLowerCase().replace(/[,()]/g, '');
    try {
      let builder = supabase
        .from('tmd_chat_profiles')
        .select('*')
        .neq('user_id', myUserId)
        .order('last_seen_at', { ascending: false })
        .limit(20);

      if (q) {
        builder = builder.or(
          `email.ilike.%${q}%,username.ilike.%${q}%,display_name.ilike.%${q}%,chat_code.ilike.%${q}%`
        );
      }

      const { data, error } = await builder;
      if (error) {
        return { users: [], missingTables: isMissingChatTableError(error), error: error.message };
      }
      return { users: (data || []) as ChatProfile[], missingTables: false };
    } catch (err: any) {
      return {
        users: [],
        missingTables: isMissingChatTableError(err),
        error: err?.message || 'Search failed',
      };
    }
  },

  async fetchConversations(myUserId: string): Promise<{
    items: EnrichedConversation[];
    missingTables: boolean;
    error?: string;
  }> {
    try {
      const { data: convRows, error: convErr } = await supabase
        .from('tmd_chat_conversations')
        .select('*')
        .or(`participant_a.eq.${myUserId},participant_b.eq.${myUserId}`)
        .order('last_message_at', { ascending: false });

      if (convErr) {
        return {
          items: [],
          missingTables: isMissingChatTableError(convErr),
          error: convErr.message,
        };
      }

      const conversations = (convRows || []) as ChatConversation[];
      if (conversations.length === 0) {
        return { items: [], missingTables: false };
      }

      const peerIds = Array.from(
        new Set(
          conversations.map((c) => (c.participant_a === myUserId ? c.participant_b : c.participant_a))
        )
      );

      const convIds = conversations.map((c) => c.id);

      const [profilesRes, unreadRes] = await Promise.all([
        supabase.from('tmd_chat_profiles').select('*').in('user_id', peerIds),
        supabase
          .from('tmd_chat_messages')
          .select('id, conversation_id, sender_id')
          .in('conversation_id', convIds)
          .neq('sender_id', myUserId)
          .is('read_at', null),
      ]);

      const profileMap = new Map<string, ChatProfile>();
      (profilesRes.data || []).forEach((p: any) => {
        profileMap.set(p.user_id, p as ChatProfile);
      });

      const unreadMap = new Map<string, number>();
      (unreadRes.data || []).forEach((m: any) => {
        unreadMap.set(m.conversation_id, (unreadMap.get(m.conversation_id) || 0) + 1);
      });

      const items: EnrichedConversation[] = conversations.map((conv) => {
        const peerId = conv.participant_a === myUserId ? conv.participant_b : conv.participant_a;
        const peer: ChatProfile = profileMap.get(peerId) || {
          user_id: peerId,
          chat_code: generateDeterministicChatCode(peerId),
          username: null,
          email: null,
          display_name: 'TMD User',
          avatar_type: 'letter',
          avatar_value: 'T',
          role: 'admin',
          last_seen_at: conv.last_message_at,
          updated_at: conv.last_message_at,
        };

        return {
          conversation: conv,
          peer,
          unreadCount: conv.blocked_by ? 0 : unreadMap.get(conv.id) || 0,
        };
      });

      return { items, missingTables: false };
    } catch (err: any) {
      return {
        items: [],
        missingTables: isMissingChatTableError(err),
        error: err?.message || 'Failed to load chats',
      };
    }
  },

  async getOrCreateConversation(
    myUserId: string,
    peerUserId: string
  ): Promise<{ conversation: ChatConversation | null; error?: string }> {
    const roomKey = makeRoomKey(myUserId, peerUserId);
    const [participant_a, participant_b] = [myUserId, peerUserId].sort();

    try {
      const { data: existing, error: fetchErr } = await supabase
        .from('tmd_chat_conversations')
        .select('*')
        .eq('room_key', roomKey)
        .maybeSingle();

      if (fetchErr) {
        return { conversation: null, error: fetchErr.message };
      }

      if (existing) {
        return { conversation: existing as ChatConversation };
      }

      const { data: created, error: insertErr } = await supabase
        .from('tmd_chat_conversations')
        .insert([
          {
            room_key: roomKey,
            participant_a,
            participant_b,
            initiated_by: myUserId,
            last_message_text: '',
            last_message_at: new Date().toISOString(),
          },
        ])
        .select('*')
        .single();

      if (insertErr) {
        // Handle race condition if peer created simultaneously
        const { data: retry } = await supabase
          .from('tmd_chat_conversations')
          .select('*')
          .eq('room_key', roomKey)
          .maybeSingle();
        if (retry) return { conversation: retry as ChatConversation };
        return { conversation: null, error: insertErr.message };
      }

      return { conversation: created as ChatConversation };
    } catch (err: any) {
      return { conversation: null, error: err?.message || 'Could not start chat' };
    }
  },

  async fetchMessages(conversationId: string): Promise<{ messages: ChatMessage[]; error?: string }> {
    try {
      const { data, error } = await supabase
        .from('tmd_chat_messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })
        .limit(200);

      if (error) return { messages: [], error: error.message };
      return { messages: (data || []) as ChatMessage[] };
    } catch (err: any) {
      return { messages: [], error: err?.message || 'Failed to load messages' };
    }
  },

  async sendMessage(params: {
    conversationId: string;
    senderId: string;
    senderName: string;
    body: string;
  }): Promise<{ message: ChatMessage | null; error?: string }> {
    const trimmed = params.body.trim();
    if (!trimmed) return { message: null };
    const now = new Date().toISOString();

    try {
      const { data, error } = await supabase
        .from('tmd_chat_messages')
        .insert([
          {
            conversation_id: params.conversationId,
            sender_id: params.senderId,
            sender_name: params.senderName,
            body: trimmed,
          },
        ])
        .select('*')
        .single();

      if (error) {
        return { message: null, error: error.message };
      }

      await supabase
        .from('tmd_chat_conversations')
        .update({
          last_message_text: trimmed.slice(0, 140),
          last_message_at: now,
        })
        .eq('id', params.conversationId);

      return { message: data as ChatMessage };
    } catch (err: any) {
      return { message: null, error: err?.message || 'Failed to send message' };
    }
  },

  async markConversationRead(conversationId: string, myUserId: string): Promise<void> {
    if (!conversationId || !myUserId) return;
    try {
      await supabase
        .from('tmd_chat_messages')
        .update({ read_at: new Date().toISOString() })
        .eq('conversation_id', conversationId)
        .neq('sender_id', myUserId)
        .is('read_at', null);
    } catch {
      // Non-fatal
    }
  },

  async setConversationBlocked(
    conversationId: string,
    blockedByUserId: string | null
  ): Promise<{ error?: string }> {
    try {
      const { error } = await supabase
        .from('tmd_chat_conversations')
        .update({ blocked_by: blockedByUserId })
        .eq('id', conversationId);
      return error ? { error: error.message } : {};
    } catch (err: any) {
      return { error: err?.message || 'Failed to update block status' };
    }
  },

  async deleteConversation(conversationId: string): Promise<{ error?: string }> {
    try {
      const { error } = await supabase
        .from('tmd_chat_conversations')
        .delete()
        .eq('id', conversationId);
      return error ? { error: error.message } : {};
    } catch (err: any) {
      return { error: err?.message || 'Failed to delete conversation' };
    }
  },

  async deleteMessage(messageId: string): Promise<{ error?: string }> {
    try {
      const { error } = await supabase
        .from('tmd_chat_messages')
        .delete()
        .eq('id', messageId);
      return error ? { error: error.message } : {};
    } catch (err: any) {
      return { error: err?.message || 'Failed to delete message' };
    }
  },
};
