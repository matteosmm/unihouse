declare const Deno: {
  env: {
    get: (key: string) => string | undefined;
  };
};

// @ts-ignore Deno Edge runtime import.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
// @ts-ignore Deno Edge runtime import.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
// @ts-ignore Deno Edge runtime import.
import { create } from 'https://deno.land/x/djwt@v2.8/mod.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type ActionPayload = {
  action?: 'listReviews' | 'replyToReview';
  pageToken?: string;
  maxResults?: number;
  reviewId?: string;
  replyText?: string;
};

type ServiceAccount = {
  clientEmail: string;
  privateKey: string;
  packageName: string;
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return jsonResponse({ success: false, error: 'Missing Supabase server secrets' }, 500);
    }

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return jsonResponse({ success: false, error: 'Unauthorized' }, 401);
    }

    const accessToken = authHeader.replace('Bearer ', '');
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey);

    const {
      data: { user },
      error: userError,
    } = await supabaseAdmin.auth.getUser(accessToken);

    if (userError || !user) {
      return jsonResponse({ success: false, error: 'Invalid auth token' }, 401);
    }

    const { data: roleData, error: roleError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('id', user.id)
      .single();

    if (roleError || !roleData || roleData.role !== 'admin') {
      return jsonResponse({ success: false, error: 'Forbidden' }, 403);
    }

    const payload = (await req.json().catch(() => ({}))) as ActionPayload;
    const credentials = getServiceAccount();
    const googleAccessToken = await getGoogleAccessToken(credentials);

    if (!googleAccessToken) {
      return jsonResponse({ success: false, error: 'Failed to obtain Google API access token' }, 500);
    }

    if (payload.action === 'listReviews') {
      const maxResults = Math.min(Math.max(Number(payload.maxResults) || 20, 1), 100);
      const pageToken = payload.pageToken ? `&token=${encodeURIComponent(payload.pageToken)}` : '';
      const endpoint = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(credentials.packageName)}/reviews?maxResults=${maxResults}${pageToken}`;

      const response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${googleAccessToken}`,
          'Content-Type': 'application/json',
        },
      });

      const responseData = await response.json().catch(() => ({}));

      if (!response.ok) {
        return jsonResponse(
          {
            success: false,
            error: responseData?.error?.message || 'Google Play list reviews request failed',
            details: responseData,
          },
          response.status
        );
      }

      const reviews = Array.isArray(responseData?.reviews)
        ? responseData.reviews.map((review: any) => normalizeReview(review))
        : [];

      return jsonResponse({
        success: true,
        reviews,
        nextPageToken: responseData?.tokenPagination?.nextPageToken || null,
      });
    }

    if (payload.action === 'replyToReview') {
      const reviewId = (payload.reviewId || '').trim();
      const replyText = (payload.replyText || '').trim();

      if (!reviewId) {
        return jsonResponse({ success: false, error: 'reviewId is required' }, 400);
      }

      if (!replyText) {
        return jsonResponse({ success: false, error: 'replyText is required' }, 400);
      }

      const endpoint = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(credentials.packageName)}/reviews/${encodeURIComponent(reviewId)}:reply`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${googleAccessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ replyText }),
      });

      const responseData = await response.json().catch(() => ({}));

      if (!response.ok) {
        return jsonResponse(
          {
            success: false,
            error: responseData?.error?.message || 'Google Play review reply failed',
            details: responseData,
          },
          response.status
        );
      }

      return jsonResponse({ success: true, result: responseData });
    }

    return jsonResponse({ success: false, error: 'Unsupported action' }, 400);
  } catch (error: any) {
    return jsonResponse(
      {
        success: false,
        error: error?.message || 'Unexpected server error',
      },
      500
    );
  }
});

const jsonResponse = (body: Record<string, unknown>, status: number = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json',
    },
  });

const getServiceAccount = (): ServiceAccount => {
  const jsonRaw = Deno.env.get('GOOGLE_PLAY_SERVICE_ACCOUNT_JSON');

  if (jsonRaw) {
    const parsed = JSON.parse(jsonRaw);
    const packageName =
      Deno.env.get('GOOGLE_PLAY_PACKAGE_NAME') ||
      parsed.package_name ||
      parsed.packageName ||
      '';

    if (!parsed.client_email || !parsed.private_key || !packageName) {
      throw new Error('Invalid GOOGLE_PLAY_SERVICE_ACCOUNT_JSON secrets');
    }

    return {
      clientEmail: parsed.client_email,
      privateKey: parsed.private_key,
      packageName,
    };
  }

  const clientEmail = Deno.env.get('GOOGLE_PLAY_CLIENT_EMAIL') || '';
  const privateKey = Deno.env.get('GOOGLE_PLAY_PRIVATE_KEY') || '';
  const packageName = Deno.env.get('GOOGLE_PLAY_PACKAGE_NAME') || '';

  if (!clientEmail || !privateKey || !packageName) {
    throw new Error('Missing Google Play credentials env vars');
  }

  return { clientEmail, privateKey, packageName };
};

const toIso = (input: any): string | null => {
  const seconds = Number(input?.seconds || 0);
  const nanos = Number(input?.nanos || 0);

  if (!seconds) return null;

  return new Date(seconds * 1000 + Math.floor(nanos / 1000000)).toISOString();
};

const normalizeReview = (review: any) => {
  const comments = Array.isArray(review?.comments) ? review.comments : [];

  const userComment = comments.find((entry: any) => entry.userComment)?.userComment || null;
  const developerComment = comments.find((entry: any) => entry.developerComment)?.developerComment || null;

  return {
    reviewId: review?.reviewId || '',
    authorName: userComment?.authorName || 'Anonymous',
    starRating: Number(userComment?.starRating || 0),
    comment: userComment?.text || '',
    appVersionCode: userComment?.appVersionCode || null,
    device: userComment?.device || null,
    language: userComment?.reviewerLanguage || null,
    createdAt: toIso(userComment?.lastModified),
    updatedAt: toIso(userComment?.lastModified),
    developerReply: developerComment
      ? {
          text: developerComment?.text || '',
          updatedAt: toIso(developerComment?.lastModified),
        }
      : null,
  };
};

const getGoogleAccessToken = async (account: ServiceAccount): Promise<string | null> => {
  try {
    const now = Math.floor(Date.now() / 1000);

    const claims = {
      iss: account.clientEmail,
      sub: account.clientEmail,
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
    };

    const privateKey = account.privateKey.replace(/\\n/g, '\n');

    const keyData = privateKey
      .replace('-----BEGIN PRIVATE KEY-----', '')
      .replace('-----END PRIVATE KEY-----', '')
      .replace(/\s/g, '');

    const binaryKey = Uint8Array.from(atob(keyData), (c) => c.charCodeAt(0));

    const cryptoKey = await crypto.subtle.importKey(
      'pkcs8',
      binaryKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const jwt = await create({ alg: 'RS256', typ: 'JWT' }, claims, cryptoKey);

    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt,
      }),
    });

    const tokenData = await tokenResponse.json().catch(() => ({}));

    if (!tokenResponse.ok) {
      console.error('Google OAuth token exchange failed', tokenData);
      return null;
    }

    return tokenData?.access_token || null;
  } catch (error) {
    console.error('Google Play access token generation failed:', error);
    return null;
  }
};
