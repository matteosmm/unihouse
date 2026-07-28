import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';

serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 });
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response('Unauthorized', { status: 401 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
  if (authError || !user) {
    return new Response('Unauthorized', { status: 401 });
  }

  const forwarded = req.headers.get('x-forwarded-for');
  const ipAddress = forwarded?.split(',')[0]?.trim() || 'unknown';

  const body = await req.json().catch(() => ({}));
  const deviceId: string | null = body.deviceId ?? null;

  const { error } = await supabase.from('user_devices').upsert(
    {
      user_id: user.id,
      ip_address: ipAddress,
      device_id: deviceId,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: 'user_id, device_id' }
  );

  if (error) {
    console.error('Failed to record device', error);
    return new Response('Server Error', { status: 500 });
  }

  return new Response(JSON.stringify({ success: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
});
