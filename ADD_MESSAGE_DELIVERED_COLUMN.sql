-- Add delivered column to chat_messages table for message status tracking
-- Run this SQL in your Supabase SQL Editor

-- Add the delivered column with default value false
ALTER TABLE chat_messages 
ADD COLUMN IF NOT EXISTS delivered BOOLEAN DEFAULT false;

-- Update existing messages: mark all as delivered since they were already sent
UPDATE chat_messages SET delivered = true WHERE delivered IS NULL;

-- Add index for faster queries on delivered status
CREATE INDEX IF NOT EXISTS idx_chat_messages_delivered ON chat_messages(delivered);

-- Optional: Create a function to auto-mark messages as delivered when fetched
-- This can be used if you want to automatically mark messages as delivered
-- when the recipient fetches them

COMMENT ON COLUMN chat_messages.delivered IS 'Indicates if the message has been delivered to the recipient device';
