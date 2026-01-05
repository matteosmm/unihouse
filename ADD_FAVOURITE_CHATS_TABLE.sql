-- Create favourite_chats table for storing user's favourite chats
-- Run this SQL in your Supabase SQL Editor

CREATE TABLE IF NOT EXISTS favourite_chats (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chat_id UUID NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(user_id, chat_id)
);

-- Add index for faster lookups
CREATE INDEX IF NOT EXISTS idx_favourite_chats_user_id ON favourite_chats(user_id);
CREATE INDEX IF NOT EXISTS idx_favourite_chats_chat_id ON favourite_chats(chat_id);

-- Enable RLS
ALTER TABLE favourite_chats ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own favourites
CREATE POLICY "Users can view own favourites" ON favourite_chats
  FOR SELECT USING (auth.uid() = user_id);

-- Policy: Users can add their own favourites
CREATE POLICY "Users can add own favourites" ON favourite_chats
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Policy: Users can delete their own favourites
CREATE POLICY "Users can delete own favourites" ON favourite_chats
  FOR DELETE USING (auth.uid() = user_id);
