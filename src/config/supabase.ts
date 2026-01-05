import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

const supabaseUrl = 'https://zyfingxkfudtltmdljgb.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp5ZmluZ3hrZnVkdGx0bWRsamdiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjIyMDU4MzksImV4cCI6MjA3Nzc4MTgzOX0.8IPVfNiNqibsqC5Ilsc6SIDE6jFrE19Rt_3OgiE-lfM';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  realtime: {
    params: {
      eventsPerSecond: 10,
    },
  },
});
