// Supabase Edge Function to broadcast OTA update notification to all users
// Call this after publishing an OTA update

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { version, message, adminKey } = await req.json()

    // Simple admin key check (set ADMIN_BROADCAST_KEY in secrets)
    const expectedKey = Deno.env.get('ADMIN_BROADCAST_KEY')
    if (expectedKey && adminKey !== expectedKey) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    const title = '🚀 App Update Available'
    const body = message || 'A new update is available! Open the app to get the latest features.'

    // Get all users with active push tokens
    const { data: users, error: usersError } = await supabase
      .from('user_push_tokens')
      .select('user_id, push_token, device_info')
      .eq('active', true)

    if (usersError) {
      throw usersError
    }

    console.log(`Broadcasting to ${users?.length || 0} users`)

    let successCount = 0
    let failCount = 0

    // Send to each user
    for (const user of users || []) {
      try {
        // Create in-app notification
        await supabase.from('notifications').insert({
          user_id: user.user_id,
          type: 'app_update',
          title,
          message: body,
          data: { version: version || 'latest', type: 'ota_update' },
          read: false,
        })

        // Send push notification
        const tokenType = user.device_info?.tokenType || 
          (user.push_token.startsWith('Expo') ? 'expo' : 'fcm')

        if (tokenType === 'expo') {
          const response = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              to: user.push_token,
              title,
              body,
              sound: 'default',
              data: { type: 'app_update', version },
              priority: 'high',
            }),
          })
          const result = await response.json()
          if (result?.data?.status === 'ok' || result?.status === 'ok') {
            successCount++
          } else {
            failCount++
          }
        } else {
          // FCM - call the send-push-notification function
          await supabase.functions.invoke('send-push-notification', {
            body: {
              token: user.push_token,
              title,
              body,
              data: { type: 'app_update', version },
              tokenType: 'fcm',
            },
          })
          successCount++
        }
      } catch (err) {
        console.error(`Failed to notify user ${user.user_id}:`, err)
        failCount++
      }
    }

    return new Response(JSON.stringify({
      success: true,
      totalUsers: users?.length || 0,
      successCount,
      failCount,
      message: `Broadcast sent to ${successCount} users`,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  } catch (error) {
    console.error('Broadcast error:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
