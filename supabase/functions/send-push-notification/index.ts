// Supabase Edge Function for sending push notifications
// Supports both Firebase Cloud Messaging (FCM v1 API) and Expo Push

declare const Deno: {
  env: {
    get: (key: string) => string | undefined
  }
}

// @ts-ignore Edge Functions resolve remote URL imports at runtime in Deno.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
// @ts-ignore Edge Functions resolve remote URL imports at runtime in Deno.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
// @ts-ignore Edge Functions resolve remote URL imports at runtime in Deno.
import { create } from 'https://deno.land/x/djwt@v2.8/mod.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

// Firebase Service Account credentials (set these as Supabase secrets)
const FIREBASE_PROJECT_ID = Deno.env.get('FIREBASE_PROJECT_ID')
const FIREBASE_CLIENT_EMAIL = Deno.env.get('FIREBASE_CLIENT_EMAIL')

interface NotificationPayload {
  record?: {
    id: string
    user_id: string
    type: string
    title: string
    message: string
    data: any
  }
  // Direct call parameters
  userId?: string  // Look up token by user ID
  token?: string   // Or provide token directly
  title?: string
  body?: string
  data?: any
  tokenType?: 'fcm' | 'expo'
}

const getTokenType = (token: string): 'fcm' | 'expo' =>
  token.startsWith('ExponentPushToken') || token.startsWith('ExpoPushToken')
    ? 'expo'
    : 'fcm'

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

const imageFromData = (data: any): string | null => {
  if (!data || typeof data !== 'object') return null

  const raw = data.image_url || data.image || data.thumbnail
  if (!raw || typeof raw !== 'string') return null

  const trimmed = raw.trim()
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null
  if (/^https:\/\//i.test(trimmed)) return trimmed
  if (/^[a-z]+:/i.test(trimmed)) return null

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  if (!supabaseUrl) return null

  const bucket = data.type === 'marketplace' ? 'marketplace' : 'listings'
  return `${supabaseUrl}/storage/v1/object/public/${bucket}/${trimmed.replace(/^\/+/, '')}`
}

const shouldRetireToken = (error?: string): boolean => {
  if (!error) return false
  return [
    'DeviceNotRegistered',
    'NotRegistered',
    'SenderId mismatch',
    'UNREGISTERED',
    'Requested entity was not found',
  ].some((marker) => error.includes(marker))
}

/**
 * Expo's send endpoint returns a ticket, not a delivery confirmation. Reconcile
 * recent tickets opportunistically whenever the function runs so stale device
 * tokens are retired and the delivery log reflects the final provider result.
 */
const reconcileExpoReceipts = async (supabase: any): Promise<void> => {
  try {
    const now = Date.now()
    const { data: pending, error } = await supabase
      .from('push_notification_logs')
      .select('id, receipt_id, push_token, user_id')
      .eq('status', 'sent')
      .not('receipt_id', 'is', null)
      .gte('created_at', new Date(now - 24 * 60 * 60 * 1000).toISOString())
      .lte('created_at', new Date(now - 60 * 1000).toISOString())
      .limit(100)

    if (error || !pending?.length) return

    const receiptIds = pending
      .map((row: any) => row.receipt_id)
      .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)

    if (!receiptIds.length) return

    const response = await fetch('https://exp.host/--/api/v2/push/getReceipts', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ids: receiptIds }),
    })

    if (!response.ok) return

    const result = await response.json()
    const receipts = result?.data || {}

    await Promise.all(
      pending.map(async (row: any) => {
        const receipt = receipts[row.receipt_id]
        if (!receipt) return

        if (receipt.status === 'ok') {
          await supabase
            .from('push_notification_logs')
            .update({ status: 'delivered', error_message: null })
            .eq('id', row.id)
          return
        }

        const providerError = receipt.details?.error || receipt.message || 'Expo delivery failed'
        await supabase
          .from('push_notification_logs')
          .update({ status: 'failed', error_message: providerError })
          .eq('id', row.id)

        if (row.push_token && shouldRetireToken(providerError)) {
          await supabase
            .from('user_push_tokens')
            .update({ active: false })
            .eq('push_token', row.push_token)

          if (row.user_id) {
            await supabase
              .from('users')
              .update({ push_token: null })
              .eq('id', row.user_id)
              .eq('push_token', row.push_token)
          }
        }
      })
    )
  } catch (error) {
    // Receipt cleanup must never prevent a new notification from being sent.
    console.warn('Expo receipt reconciliation failed:', getErrorMessage(error))
  }
}

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const payload: NotificationPayload = await req.json()
    
    let pushToken: string | null = null
    let title: string = ''
    let body: string = ''
    let data: any = {}
    let tokenType: 'fcm' | 'expo' = 'expo'
    let userId: string | null = null

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    await reconcileExpoReceipts(supabase)

    // Database-trigger calls carry the service-role token. App calls must be
    // made by a signed-in user, and may identify a recipient but may never
    // supply an arbitrary device token or impersonate a database trigger.
    const authorization = req.headers.get('Authorization') || ''
    const isServiceRequest = authorization === `Bearer ${supabaseKey}`

    if (!isServiceRequest) {
      const callerClient = createClient(
        supabaseUrl,
        Deno.env.get('SUPABASE_ANON_KEY')!,
        { global: { headers: { Authorization: authorization } } }
      )
      const { data: authData, error: authError } = await callerClient.auth.getUser()

      if (authError || !authData.user) {
        return new Response(JSON.stringify({ success: false, reason: 'unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }

      if (payload.token || payload.record) {
        return new Response(JSON.stringify({ success: false, reason: 'forbidden_payload' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    if ((payload.title?.length || 0) > 160 || (payload.body?.length || 0) > 2000) {
      return new Response(JSON.stringify({ success: false, reason: 'invalid_content' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (payload.token) {
      // Direct call with token provided
      pushToken = payload.token
      title = payload.title || 'UniHouse'
      body = payload.body || ''
      data = payload.data || {}
      tokenType = payload.tokenType || getTokenType(pushToken)
    } else if (payload.userId) {
      // Look up token by user ID
      userId = payload.userId
      title = payload.title || 'UniHouse'
      body = payload.body || ''
      data = payload.data || {}

      // Get user's push token
      const { data: tokenData } = await supabase
        .from('user_push_tokens')
        .select('push_token, device_info')
        .eq('user_id', userId)
        .eq('active', true)
        .order('last_used_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (tokenData?.push_token) {
        pushToken = tokenData.push_token
        const resolvedToken = tokenData.push_token
        tokenType = tokenData.device_info?.tokenType || getTokenType(resolvedToken)
      } else {
        // Fallback to users table
        const { data: userData } = await supabase
          .from('users')
          .select('push_token')
          .eq('id', userId)
          .maybeSingle()

        if (userData?.push_token) {
          pushToken = userData.push_token
          const resolvedToken = userData.push_token
          tokenType = getTokenType(resolvedToken)
        }
      }
    } else if (payload.record) {
      // Trigger-based call (database webhook)
      const { record } = payload
      userId = record.user_id
      title = record.title
      body = record.message
      data = { ...record.data, notification_id: record.id, type: record.type }

      // Get user's push token
      const { data: tokenData } = await supabase
        .from('user_push_tokens')
        .select('push_token, device_info')
        .eq('user_id', record.user_id)
        .eq('active', true)
        .order('last_used_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      if (tokenData?.push_token) {
        pushToken = tokenData.push_token
        const resolvedToken = tokenData.push_token
        tokenType = tokenData.device_info?.tokenType || getTokenType(resolvedToken)
      } else {
        // Fallback to users table
        const { data: userData } = await supabase
          .from('users')
          .select('push_token')
          .eq('id', record.user_id)
          .maybeSingle()

        if (userData?.push_token) {
          pushToken = userData.push_token
          const resolvedToken = userData.push_token
          tokenType = getTokenType(resolvedToken)
        }
      }
    }

    if (!pushToken) {
      console.log('No push token found')
      if (userId) {
        await supabase.from('push_notification_logs').insert({
          user_id: userId,
          push_token: null,
          title,
          body,
          data,
          status: 'failed',
          error_message: 'No active push token',
        })
      }
      return new Response(JSON.stringify({ success: false, reason: 'no_token' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    console.log(`Sending ${tokenType} notification to token: ${pushToken.substring(0, 30)}...`)

    let result: any
    let isSuccess = false

    if (tokenType === 'fcm') {
      // Send via Firebase Cloud Messaging
      result = await sendFCMNotification(pushToken, title, body, data)
      isSuccess = result.success
    } else {
      // Send via Expo Push API
      result = await sendExpoNotification(pushToken, title, body, data)
      isSuccess = result.success
    }

    // Log the result
    if (userId) {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!
      const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
      const supabase = createClient(supabaseUrl, supabaseKey)

      await supabase.from('push_notification_logs').insert({
        user_id: userId,
        push_token: pushToken,
        title,
        body,
        data,
        status: isSuccess ? 'sent' : 'failed',
        error_message: result.error || null,
        receipt_id: result.ticketId || result.messageId || null,
      })
    }

    if (!isSuccess && shouldRetireToken(result.error)) {
      await supabase
        .from('user_push_tokens')
        .update({ active: false })
        .eq('push_token', pushToken)

      if (userId) {
        await supabase
          .from('users')
          .update({ push_token: null })
          .eq('id', userId)
          .eq('push_token', pushToken)
      }
    }

    return new Response(JSON.stringify({ 
      success: isSuccess, 
      result,
      tokenType,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

  } catch (error) {
    console.error('Edge function error:', error)
    return new Response(JSON.stringify({ error: getErrorMessage(error) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})

/**
 * Send notification via Firebase Cloud Messaging (FCM v1 API)
 * Uses service account authentication
 */
async function sendFCMNotification(
  token: string,
  title: string,
  body: string,
  data: any
): Promise<{ success: boolean; error?: string; messageId?: string }> {
  try {
    // Get Firebase private key from environment
    const privateKey = Deno.env.get('FIREBASE_PRIVATE_KEY')
    const projectId = FIREBASE_PROJECT_ID
    const clientEmail = FIREBASE_CLIENT_EMAIL

    if (!projectId || !clientEmail) {
      console.error('FIREBASE_PROJECT_ID or FIREBASE_CLIENT_EMAIL not configured, falling back to Expo')
      return await sendExpoNotification(token, title, body, data)
    }
    
    if (!privateKey) {
      console.error('FIREBASE_PRIVATE_KEY not configured, falling back to Expo')
      return await sendExpoNotification(token, title, body, data)
    }

    // Get OAuth2 access token using service account
    const accessToken = await getFirebaseAccessToken(privateKey, clientEmail)
    
    if (!accessToken) {
      console.error('Failed to get Firebase access token, falling back to Expo')
      return await sendExpoNotification(token, title, body, data)
    }

    const image = imageFromData(data)

    // FCM v1 API message format
    const message = {
      message: {
        token: token,
        notification: {
          title,
          body,
          ...(image ? { image } : {}),
        },
        android: {
          priority: 'high',
          notification: {
            channel_id: 'default',
            sound: 'default',
            default_vibrate_timings: true,
            default_light_settings: true,
            ...(image ? { image } : {}),
          },
        },
        apns: {
          payload: {
            aps: {
              sound: 'default',
              badge: 1,
              ...(image ? { 'mutable-content': 1 } : {}),
            },
          },
          ...(image ? { fcm_options: { image } } : {}),
        },
        data: Object.fromEntries(
          Object.entries(data || {}).map(([k, v]) => [k, String(v)])
        ),
      },
    }

    const response = await fetch(
      `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(message),
      }
    )

    const result = await response.json()
    console.log('FCM v1 response:', JSON.stringify(result))

    if (response.ok && result.name) {
      return { success: true, messageId: result.name }
    } else {
      return { 
        success: false, 
        error: result.error?.message || 'FCM send failed' 
      }
    }
  } catch (error) {
    console.error('FCM error:', error)
    return { success: false, error: getErrorMessage(error) }
  }
}

/**
 * Get Firebase OAuth2 access token using service account JWT
 */
async function getFirebaseAccessToken(privateKeyPem: string, clientEmail: string): Promise<string | null> {
  try {
    const now = Math.floor(Date.now() / 1000)
    
    // Create JWT claims
    const claims = {
      iss: clientEmail,
      sub: clientEmail,
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600, // 1 hour
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
    }

    // Parse the private key
    const privateKey = privateKeyPem.replace(/\\n/g, '\n')
    
    // Import the private key
    const keyData = privateKey
      .replace('-----BEGIN PRIVATE KEY-----', '')
      .replace('-----END PRIVATE KEY-----', '')
      .replace(/\s/g, '')
    
    const binaryKey = Uint8Array.from(atob(keyData), c => c.charCodeAt(0))
    
    const cryptoKey = await crypto.subtle.importKey(
      'pkcs8',
      binaryKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    )

    // Create JWT
    const jwt = await create(
      { alg: 'RS256', typ: 'JWT' },
      claims,
      cryptoKey
    )

    // Exchange JWT for access token
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt,
      }),
    })

    const tokenData = await tokenResponse.json()
    
    if (tokenData.access_token) {
      return tokenData.access_token
    }
    
    console.error('Failed to get access token:', tokenData)
    return null
  } catch (error) {
    console.error('Error getting Firebase access token:', error)
    return null
  }
}

/**
 * Send notification via Expo Push API
 */
async function sendExpoNotification(
  token: string,
  title: string,
  body: string,
  data: any
): Promise<{ success: boolean; error?: string; ticketId?: string }> {
  try {
    // Validate Expo token format
    if (!token.startsWith('ExponentPushToken[') && !token.startsWith('ExpoPushToken[')) {
      return { success: false, error: 'Invalid Expo token format' }
    }

    const image = imageFromData(data)

    const message = {
      to: token,
      sound: 'default',
      title,
      body,
      data: data || {},
      priority: 'high',
      channelId: 'default',
      ...(image ? { richContent: { image } } : {}),
      ttl: 3600,
    }

    const response = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(message),
    })

    const result = await response.json()
    console.log('Expo response:', JSON.stringify(result))

    const ticket = Array.isArray(result?.data) ? result.data[0] : result?.data
    const isSuccess = ticket?.status === 'ok'

    if (isSuccess) {
      return { success: true, ticketId: ticket?.id }
    } else {
      return { 
        success: false, 
        error: ticket?.message || ticket?.details?.error || 'Expo send failed' 
      }
    }
  } catch (error) {
    console.error('Expo error:', error)
    return { success: false, error: getErrorMessage(error) }
  }
}
