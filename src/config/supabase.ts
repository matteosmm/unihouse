import 'react-native-url-polyfill/auto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { secureSessionStorage } from './secureSessionStorage';

/**
 * Supabase Configuration
 * 
 * Security Notes:
 * - Uses the anon key which has Row Level Security (RLS) enforced
 * - All database operations are protected by RLS policies in Supabase
 * - Client-side input validation is performed in src/utils/security.ts
 * - Never expose the service_role key on the client
 */
const supabaseUrl = 'https://zyfingxkfudtltmdljgb.supabase.co';

/**
 * Exported so a bare storage path can be turned into a public URL without
 * reaching for the client during render. See RemoteImage.resolveUri.
 */
export const SUPABASE_URL = supabaseUrl;
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp5ZmluZ3hrZnVkdGx0bWRsamdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjIyMDU4MzksImV4cCI6MjA3Nzc4MTgzOX0.8IPVfNiNqibsqC5Ilsc6SIDE6jFrE19Rt_3OgiE-lfM';

/**
 * Supabase client with security configurations
 * 
 * - autoRefreshToken: Automatically refreshes JWT tokens
 * - persistSession: session is held in the Android Keystore / iOS keychain via
 *   secureSessionStorage, not in plaintext AsyncStorage. The refresh token is a
 *   bearer credential for the whole account, payments included.
 * - detectSessionInUrl: Disabled to prevent URL-based session hijacking
 */
export const supabase: SupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: secureSessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // Prevent auth state from being exposed in URL
    flowType: 'pkce',
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
  global: {
    headers: {
      // Add security headers
      'X-Content-Type-Options': 'nosniff',
    },
  },
});

/**
 * Helper to check if user is authenticated before operations
 * This adds an extra layer of protection against unauthorized access
 */
export const getAuthenticatedUser = async () => {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) {
    throw new Error('User not authenticated');
  }
  return user;
};

/**
 * Secure RPC call wrapper with error handling
 * Use this for sensitive database operations
 */
export const secureRpcCall = async <T>(
  functionName: string,
  params: Record<string, any>
): Promise<T | null> => {
  try {
    // Ensure user is authenticated
    await getAuthenticatedUser();
    
    const { data, error } = await supabase.rpc(functionName, params);
    
    if (error) {
      console.error(`RPC call ${functionName} failed:`, error);
      return null;
    }
    
    return data as T;
  } catch (error) {
    console.error(`Secure RPC call failed:`, error);
    return null;
  }
};
