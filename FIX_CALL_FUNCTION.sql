-- Fix get_active_call function to match our schema
-- Run this in Supabase Dashboard -> SQL Editor

-- Drop the incorrect function
DROP FUNCTION IF EXISTS get_active_call(uuid);

-- Recreate with correct schema (uses call_sessions and users tables)
CREATE OR REPLACE FUNCTION get_active_call(p_user_id uuid)
RETURNS TABLE (
  id TEXT,
  caller_id UUID,
  caller_name TEXT,
  receiver_id UUID,
  receiver_name TEXT,
  call_type TEXT,
  status TEXT,
  channel_id TEXT,
  chat_id UUID,
  started_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cs.id,
    cs.caller_id,
    cs.caller_name,
    cs.receiver_id,
    cs.receiver_name,
    cs.call_type,
    cs.status,
    cs.channel_id,
    cs.chat_id,
    cs.started_at
  FROM call_sessions cs
  WHERE (cs.caller_id = p_user_id OR cs.receiver_id = p_user_id)
    AND cs.status IN ('ringing', 'connected')
  ORDER BY cs.started_at DESC
  LIMIT 1;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION get_active_call(uuid) TO authenticated;

-- Verify it works
SELECT 'Function get_active_call created successfully!' as result;
