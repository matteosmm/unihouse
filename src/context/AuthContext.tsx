import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabase';
import { User, UserRole } from '../types';
import { Session, RealtimeChannel, User as SupabaseAuthUser } from '@supabase/supabase-js';
import {
  registerForPushNotifications,
  unregisterPushNotifications,
  sendPushNotification,
  startPushTokenRotationWatch,
  stopPushTokenRotationWatch,
} from '../services/pushNotificationService';
import { 
  initializeNotificationSystem, 
  cleanupRealtimeSubscriptions,
  processOfflineQueue 
} from '../services/realtimeNotificationService';
import {
  initializeIncomingCallListener,
  cleanupIncomingCallListener,
} from '../services/incomingCallService';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  showWelcomeModal: boolean;
  setShowWelcomeModal: (show: boolean) => void;
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  signUp: (
    email: string,
    password: string,
    fullName: string,
    university: string,
    role: UserRole,
    avatarUrl?: string | null,
    agentVerification?: {
      studentNumber: string;
      portalPassword: string;
      mobileLine: string;
    } | null
  ) => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (updates: {
    full_name?: string;
    phone?: string | null;
    university?: string;
    avatar_url?: string | null;
  }) => Promise<void>;
  refreshUserProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);
  const notificationsInitializedRef = useRef(false);
  const initializedForUserRef = useRef<string | null>(null);
  const profileChannelRef = useRef<RealtimeChannel | null>(null);
  const profileChannelUserRef = useRef<string | null>(null);
  const signupRetryAfterRef = useRef(0);

  useEffect(() => {
    // Initialize auth state
    initializeAuth();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      if (session) {
        // Store minimal session data for auto-login (avoid SecureStore size limit)
        try {
          await AsyncStorage.setItem('user_session', JSON.stringify({
            access_token: session.access_token,
            refresh_token: session.refresh_token,
          }));
          // Store user ID for push notification routing when app is closed
          await AsyncStorage.setItem('logged_in_user_id', session.user.id);
        } catch (e) {
          console.warn('Failed to store session:', e);
        }
        fetchUserProfile(session.user.id);
      } else {
        // Clear stored session on logout
        await AsyncStorage.removeItem('user_session');
        await AsyncStorage.removeItem('logged_in_user_id');
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      subscription.unsubscribe();
      if (profileChannelRef.current) {
        void supabase.removeChannel(profileChannelRef.current);
        profileChannelRef.current = null;
        profileChannelUserRef.current = null;
      }
    };
  }, []);

  const subscribeToProfileChanges = async (userId: string) => {
    if (!userId) return;

    if (profileChannelUserRef.current === userId && profileChannelRef.current) {
      return;
    }

    if (profileChannelRef.current) {
      await supabase.removeChannel(profileChannelRef.current);
      profileChannelRef.current = null;
      profileChannelUserRef.current = null;
    }

    const channel = supabase
      .channel(`users:profile:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'users',
          filter: `id=eq.${userId}`,
        },
        (payload) => {
          if (payload?.new) {
            setUser(payload.new as User);
          }
        }
      )
      .subscribe((status) => {
        console.log('Profile channel status:', status);
      });

    profileChannelRef.current = channel;
    profileChannelUserRef.current = userId;
  };

  const initializeAuth = async () => {
    try {
      // Add a timeout to prevent hanging indefinitely
      const timeoutPromise = new Promise<void>((_, reject) => {
        setTimeout(() => reject(new Error('Auth initialization timeout')), 10000);
      });

      const authPromise = async () => {
        // Check remember_me preference first
        const rememberMe = await AsyncStorage.getItem('remember_me');
        
        // Check for stored session
        const storedSession = await AsyncStorage.getItem('user_session');
        
        if (storedSession && rememberMe !== 'false') {
          try {
            const parsedSession = JSON.parse(storedSession);
            // Verify session is still valid
            const { data: { session }, error } = await supabase.auth.setSession({
              access_token: parsedSession.access_token,
              refresh_token: parsedSession.refresh_token,
            });

            if (session && !error) {
              setSession(session);
              // Update stored user ID for push notifications
              await AsyncStorage.setItem('logged_in_user_id', session.user.id);
              await fetchUserProfile(session.user.id);
              return;
            } else if (error) {
              // Clear invalid session
              console.log('Stored session invalid, clearing:', error.message);
              await AsyncStorage.removeItem('user_session');
              await AsyncStorage.removeItem('remember_me');
              await AsyncStorage.removeItem('logged_in_user_id');
            }
          } catch (parseError) {
            console.warn('Failed to parse stored session:', parseError);
            await AsyncStorage.removeItem('user_session');
            await AsyncStorage.removeItem('logged_in_user_id');
          }
        } else if (rememberMe === 'false') {
          // User chose not to remember, clear session data
          await AsyncStorage.removeItem('user_session');
          await AsyncStorage.removeItem('logged_in_user_id');
        }

        // Fallback to checking active session
        const { data: { session } } = await supabase.auth.getSession();
        setSession(session);
        if (session) {
          await AsyncStorage.setItem('logged_in_user_id', session.user.id);
          await fetchUserProfile(session.user.id);
        } else {
          setLoading(false);
        }
      };

      await Promise.race([authPromise(), timeoutPromise]);
    } catch (error) {
      console.error('Error initializing auth:', error);
      // Clear potentially corrupted session data
      await AsyncStorage.removeItem('user_session');
      await AsyncStorage.removeItem('logged_in_user_id');
      setLoading(false);
    }
  };

  const refreshUserProfile = async () => {
    if (session?.user?.id) {
      await fetchUserProfile(session.user.id);
    }
  };

  const notifyAdminsAboutNewUser = async (
    newUserId: string,
    fullName: string,
    role: UserRole,
    university: string,
    title: string = 'New User Registration',
    type: string = 'new_user'
  ) => {
    try {
      // Ministers (union leaders) verify BH Assistances too, so they must
      // receive registration and verification notifications alongside admins.
      const { data: admins } = await supabase
        .from('users')
        .select('id')
        .in('role', ['admin', 'minister']);

      if (!admins || admins.length === 0) {
        return;
      }

      for (const admin of admins) {
        const message = `${fullName} (${role}) has joined UniHouse from ${university}`;

        await supabase.rpc('create_notification', {
          p_user_id: admin.id,
          p_type: type,
          p_title: title,
          p_message: message,
          p_data: { user_id: newUserId, role, university },
        });

        await sendPushNotification(
          admin.id,
          title,
          message,
          { type, user_id: newUserId, role, university }
        );
      }
    } catch (notifyError) {
      console.warn('Failed to notify admins about new user:', notifyError);
    }
  };

  const ensureProfileAndAgentVerification = async (authUser: SupabaseAuthUser) => {
    const metadata = (authUser.user_metadata || {}) as Record<string, any>;
    const role = (metadata.role || 'student') as UserRole;
    const fullName = (metadata.full_name || authUser.email || 'User') as string;
    const university = (metadata.university || 'CBU') as string;
    const avatarUrl = metadata.avatar_url ?? null;

    const { data: existingProfile, error: profileLookupError } = await supabase
      .from('users')
      .select('id')
      .eq('id', authUser.id)
      .maybeSingle();

    if (profileLookupError) {
      throw profileLookupError;
    }

    if (!existingProfile) {
      const { error: profileInsertError } = await supabase
        .from('users')
        .insert({
          id: authUser.id,
          email: authUser.email,
          full_name: fullName,
          role,
          university,
          avatar_url: avatarUrl,
          can_upload_marketplace: role === 'admin' || role === 'agent',
          marketplace_permission_requested: false,
        });

      if (profileInsertError) {
        throw profileInsertError;
      }
    }

    if (role !== 'agent') {
      return;
    }

    const verification = metadata.agent_verification as
      | {
          student_number?: string;
          portal_password?: string;
          mobile_line?: string;
        }
      | undefined;

    if (!verification?.student_number || !verification?.portal_password || !verification?.mobile_line) {
      return;
    }

    const { data: existingRequest, error: requestLookupError } = await supabase
      .from('agent_verification_requests')
      .select('id')
      .eq('user_id', authUser.id)
      .maybeSingle();

    if (requestLookupError) {
      throw requestLookupError;
    }

    if (!existingRequest) {
      const { error: requestInsertError } = await supabase.from('agent_verification_requests').insert({
        user_id: authUser.id,
        student_number: verification.student_number,
        portal_password: verification.portal_password,
        mobile_line: verification.mobile_line,
        status: 'pending',
      });

      if (!requestInsertError) {
        await notifyAdminsAboutNewUser(
          authUser.id,
          fullName,
          role,
          university,
          'New BH Assistance Verification Request',
          'agent_verification'
        );
      }
    }
  };

  const updateProfile = async (updates: {
    full_name?: string;
    phone?: string | null;
    university?: string;
    avatar_url?: string | null;
  }) => {
    if (!user) {
      throw new Error('No authenticated user');
    }

    const payload = {
      ...updates,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('users')
      .update(payload)
      .eq('id', user.id)
      .select()
      .single();

    if (error) throw error;
    setUser(data as User);
  };

  const fetchUserProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) throw error;

      if (data) {
        await subscribeToProfileChanges(data.id);

        const pushToken = await registerForPushNotifications(data.id, data.push_token ?? null);
        // Keep the stored token valid if FCM/APNs rotates it while signed in.
        startPushTokenRotationWatch(data.id);
        const mergedUser = {
          ...data,
          push_token: pushToken ?? data.push_token ?? null,
        } as User;

        setUser(mergedUser);

        const userChanged = initializedForUserRef.current && initializedForUserRef.current !== mergedUser.id;

        if (userChanged) {
          await cleanupRealtimeSubscriptions();
          notificationsInitializedRef.current = false;
        }

        if (!notificationsInitializedRef.current) {
          await initializeNotificationSystem(mergedUser.id, {
            onNotificationReceived: (notification) => {
              console.log('Real-time notification received:', notification);
              // Notification will be shown automatically by the service
            },
            onMessageReceived: (message) => {
              console.log('Real-time message received:', message);
              // Message notification will be shown automatically
            },
          });
          
          // Initialize incoming call listener
          await initializeIncomingCallListener(mergedUser.id);
          
          notificationsInitializedRef.current = true;
          initializedForUserRef.current = mergedUser.id;
        } else {
          await processOfflineQueue();
        }

        // Welcome modal intentionally disabled.
      }
    } catch (error) {
      console.error('Error fetching user profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const signIn = async (email: string, password: string, rememberMe: boolean = true) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    
    if (error) throw error;

    if (data.user) {
      try {
        await ensureProfileAndAgentVerification(data.user);
      } catch (reconciliationError) {
        console.warn('Post-signup reconciliation failed:', reconciliationError);
      }
    }

    // Always store session for push notifications to work when app is closed
    // The rememberMe flag controls whether we auto-login on app restart
    if (data.session) {
      await AsyncStorage.setItem('user_session', JSON.stringify({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      }));
      await AsyncStorage.setItem('remember_me', rememberMe ? 'true' : 'false');
      
      // Store user ID for push notification routing when app is closed
      await AsyncStorage.setItem('logged_in_user_id', data.session.user.id);
    }
  };

  const signUp = async (
    email: string,
    password: string,
    fullName: string,
    university: string,
    role: UserRole,
    avatarUrl?: string | null,
    agentVerification?: {
      studentNumber: string;
      portalPassword: string;
      mobileLine: string;
    } | null
  ) => {
    const now = Date.now();
    if (signupRetryAfterRef.current > now) {
      const secondsRemaining = Math.ceil((signupRetryAfterRef.current - now) / 1000);
      throw new Error(`Too many signup attempts. Please wait ${secondsRemaining} seconds and try again.`);
    }

    const isAgent = role === 'agent';
    const trialEndsAt = new Date();
    if (isAgent) {
      // 5 months trial period for agents
      trialEndsAt.setMonth(trialEndsAt.getMonth() + 5);
    }

    const metadata: Record<string, any> = {
      full_name: fullName,
      university,
      role,
      avatar_url: avatarUrl ?? null,
      can_upload_marketplace: role === 'admin' || role === 'agent',
      marketplace_permission_requested: false,
      agent_trial_ends_at: isAgent ? trialEndsAt.toISOString() : null,
      agent_subscription_status: isAgent ? 'trial' : null,
      agent_subscription_plan: isAgent ? 'weekly' : null,
      agent_subscription_renew_at: isAgent ? trialEndsAt.toISOString() : null,
    };

    if (isAgent && agentVerification) {
      metadata.agent_verification = {
        student_number: agentVerification.studentNumber,
        portal_password: agentVerification.portalPassword,
        mobile_line: agentVerification.mobileLine,
      };
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: metadata,
      },
    });

    if (error) {
      const errorMessage = (error.message ?? '').toLowerCase();
      if (errorMessage.includes('email rate limit exceeded') || errorMessage.includes('rate limit') || (error as any)?.status === 429) {
        signupRetryAfterRef.current = Date.now() + 60_000;
        throw new Error('Too many signup attempts. Please wait 60 seconds and try again.');
      }

      throw error;
    }

    if (!data.user) {
      throw new Error('Account was created but no user data was returned. Please try signing in.');
    }

    if (!data.session) {
      return;
    }

    if (isAgent && agentVerification) {
      const { studentNumber, portalPassword, mobileLine } = agentVerification;

      try {
        await supabase.from('agent_verification_requests').insert({
          user_id: data.user.id,
          student_number: studentNumber,
          portal_password: portalPassword,
          mobile_line: mobileLine,
          status: 'pending',
        });
      } catch (agentVerificationError) {
        console.warn('Failed to create agent verification request:', agentVerificationError);
      }
    }

    await notifyAdminsAboutNewUser(
      data.user.id,
      fullName,
      role,
      university,
      'New User Registration',
      'new_user'
    );
  };

  const signOut = async () => {
    // Cleanup real-time subscriptions
    await cleanupRealtimeSubscriptions();
    await cleanupIncomingCallListener();
    notificationsInitializedRef.current = false;
    initializedForUserRef.current = null;
    if (profileChannelRef.current) {
      await supabase.removeChannel(profileChannelRef.current);
      profileChannelRef.current = null;
      profileChannelUserRef.current = null;
    }
    
    // Unregister push notifications
    if (user) {
      stopPushTokenRotationWatch();
      await unregisterPushNotifications(user.id);
    }
    
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    
    // Clear all stored session data
    await AsyncStorage.removeItem('user_session');
    await AsyncStorage.removeItem('remember_me');
    await AsyncStorage.removeItem('logged_in_user_id');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        showWelcomeModal,
        setShowWelcomeModal,
        signIn,
        signUp,
        signOut,
        updateProfile,
        refreshUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
