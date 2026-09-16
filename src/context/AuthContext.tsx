import React, { createContext, useState, useContext, useEffect, useMemo, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../config/supabase';
// The auto-login copy of the session holds a refresh token, so it belongs in
// the Keystore alongside the one supabase-js manages - not in AsyncStorage.
// The chunking in this adapter is what removes the size limit that the copy
// was originally written to AsyncStorage to avoid.
import { secureSessionStorage } from '../config/secureSessionStorage';
import { User, UserRole } from '../types';
import { Session, RealtimeChannel, User as SupabaseAuthUser } from '@supabase/supabase-js';
import {
  registerForPushNotifications,
  unregisterPushNotifications,
  sendPushNotification,
  shouldAppSendPush,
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
import { replayMissedNotifications } from '../services/missedNotificationService';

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

const withTimeout = <T,>(promise: Promise<T>, timeoutMs: number, message: string): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(message)), timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timeout);
        resolve(value);
      },
      (error) => {
        clearTimeout(timeout);
        reject(error);
      }
    );
  });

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
    let isMounted = true;

    // Initialize auth state
    initializeAuth();

    // Supabase waits for auth subscribers before resolving signInWithPassword.
    // Keep this callback synchronous: awaiting storage or starting a Supabase
    // query here can deadlock the auth client and leave the login button stuck.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);

      setTimeout(() => {
        if (!isMounted) return;

        void (async () => {
          if (nextSession) {
            // Persistence is deliberately independent from profile hydration.
            // A slow Android Keystore write must not delay opening the app.
            void (async () => {
              try {
                await secureSessionStorage.setItem('user_session', JSON.stringify({
                  access_token: nextSession.access_token,
                  refresh_token: nextSession.refresh_token,
                }));
                await AsyncStorage.setItem('logged_in_user_id', nextSession.user.id);
              } catch (error) {
                console.warn('Failed to store session:', error);
              }
            })();

            await fetchUserProfile(nextSession.user.id);
            return;
          }

          setUser(null);
          setLoading(false);
          void secureSessionStorage.removeItem('user_session');
          void AsyncStorage.removeItem('logged_in_user_id');
        })();
      }, 0);
    });

    return () => {
      isMounted = false;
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
    // A timeout means the network was slow. It does NOT mean the stored
    // session is bad, so it must not trigger the cleanup below - see the catch.
    let timedOut = false;
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

    try {
      // Add a timeout to prevent hanging indefinitely
      const timeoutPromise = new Promise<void>((_, reject) => {
        timeoutHandle = setTimeout(() => {
          timedOut = true;
          reject(new Error('Auth initialization timeout'));
        }, 10000);
      });

      const authPromise = async () => {
        // Check remember_me preference first
        const rememberMe = await AsyncStorage.getItem('remember_me');
        
        // Check for stored session
        const storedSession = await secureSessionStorage.getItem('user_session');
        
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
              await secureSessionStorage.removeItem('user_session');
              await AsyncStorage.removeItem('remember_me');
              await AsyncStorage.removeItem('logged_in_user_id');
            }
          } catch (parseError) {
            console.warn('Failed to parse stored session:', parseError);
            await secureSessionStorage.removeItem('user_session');
            await AsyncStorage.removeItem('logged_in_user_id');
          }
        } else if (rememberMe === 'false') {
          // User chose not to remember, clear session data
          await secureSessionStorage.removeItem('user_session');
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

      // Only discard the stored session when it is genuinely unusable.
      // Clearing it on ANY error meant a slow connection - which trips the
      // 10s race above - silently signed the user out and sent them back to
      // the login screen with no explanation.
      if (!timedOut) {
        await secureSessionStorage.removeItem('user_session');
        await AsyncStorage.removeItem('logged_in_user_id');
      }

      setLoading(false);
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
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
      // Admins receive every registration. CBU Ministers are notified only
      // when the new account is a CBU BH Assistance within their remit.
      const { data: staff } = await supabase
        .from('users')
        .select('id, role, university')
        .in('role', ['admin', 'minister']);

      const normalizedUniversity = university.toLowerCase().replace(/[^a-z0-9]/g, '');
      const isCbuAssistance =
        role === 'agent' &&
        ['cbu', 'copperbeltuniversity', 'thecopperbeltuniversity'].includes(normalizedUniversity);
      const admins = (staff ?? []).filter(
        (recipient) =>
          recipient.role === 'admin' ||
          (isCbuAssistance &&
            recipient.role === 'minister' &&
            ['cbu', 'copperbeltuniversity', 'thecopperbeltuniversity'].includes(
              (recipient.university ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
            ))
      );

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

        if (await shouldAppSendPush()) {
          await sendPushNotification(
            admin.id,
            title,
            message,
            { type, user_id: newUserId, role, university }
          );
        }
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

  /**
   * Everything that should happen for a signed-in user but must NOT stand
   * between them and the app: push registration, realtime channels, the
   * incoming-call listener, the missed-notification catch-up.
   *
   * Each step is isolated. A failure in any of them is logged and the rest
   * still run - none of this is load-bearing for using the app, so none of it
   * is allowed to take the session down with it.
   */
  const bootstrapUserServices = async (profile: User) => {
    try {
      await subscribeToProfileChanges(profile.id);
    } catch (error) {
      console.warn('Profile realtime channel failed (non-fatal)', error);
    }

    try {
      const pushToken = await registerForPushNotifications(profile.id, profile.push_token ?? null);
      // Keep the stored token valid if FCM/APNs rotates it while signed in.
      startPushTokenRotationWatch(profile.id);

      if (pushToken && pushToken !== profile.push_token) {
        setUser((current) =>
          current && current.id === profile.id ? { ...current, push_token: pushToken } : current
        );
      }
    } catch (error) {
      console.warn('Push registration failed (non-fatal)', error);
    }

    const userChanged =
      initializedForUserRef.current && initializedForUserRef.current !== profile.id;

    if (userChanged) {
      try {
        await cleanupRealtimeSubscriptions();
      } catch (error) {
        console.warn('Could not clean up previous subscriptions', error);
      }
      notificationsInitializedRef.current = false;
    }

    if (!notificationsInitializedRef.current) {
      // Claim the slot BEFORE awaiting anything. initializeAuth calls this and
      // so does onAuthStateChange, which Supabase fires for INITIAL_SESSION,
      // SIGNED_IN and TOKEN_REFRESHED - so three calls can be in flight at
      // once. Setting the flag after the awaits let all three read `false` and
      // build their own realtime channels, each new set closing the previous
      // one (the repeated "channel status: CLOSED" at startup).
      notificationsInitializedRef.current = true;
      initializedForUserRef.current = profile.id;

      try {
        await initializeNotificationSystem(profile.id, {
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
        await initializeIncomingCallListener(profile.id);
      } catch (error) {
        // Release the claim so a later auth event can retry, rather than
        // leaving the app permanently unsubscribed.
        notificationsInitializedRef.current = false;
        initializedForUserRef.current = null;
        console.warn('Notification system init failed (non-fatal)', error);
      }
    } else {
      try {
        await processOfflineQueue();
      } catch (error) {
        console.warn('Offline queue processing failed', error);
      }
    }

    // Anything that arrived while this device was signed out never reached the
    // phone: the push token was deactivated on logout and the realtime
    // channels were torn down. Pop it now.
    try {
      await replayMissedNotifications(profile.id);
    } catch (error) {
      console.warn('Missed-notification catch-up failed', error);
    }
  };

  const fetchUserProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) throw error;
      if (!data) return;

      const profile = data as User;

      // Show the app the moment the profile is known.
      //
      // This used to await the realtime channel AND push registration before
      // calling setUser - and push registration alone can request OS
      // permission, fetch a token over the network and make several Supabase
      // round trips. Any one of them being slow left the user staring at the
      // loading screen; any one of them throwing aborted the whole function,
      // so the user was never set at all and sign-in appeared to hang.
      setUser(profile);
      setLoading(false);

      void bootstrapUserServices(profile);
    } catch (error) {
      console.error('Error fetching user profile:', error);
    } finally {
      setLoading(false);
    }
  };

  const signIn = async (email: string, password: string, rememberMe: boolean = true) => {
    const { data, error } = await withTimeout(
      supabase.auth.signInWithPassword({ email, password }),
      20000,
      'Login timed out. Check your internet connection and try again.'
    );
    
    if (error) throw error;

    // These tasks are important, but none of them should hold the login button
    // hostage after Supabase has already authenticated the user. The auth-state
    // listener hydrates the profile and routes into the app independently.
    void (async () => {
      if (data.user) {
        try {
          await ensureProfileAndAgentVerification(data.user);
          await fetchUserProfile(data.user.id);
        } catch (reconciliationError) {
          console.warn('Post-login profile reconciliation failed:', reconciliationError);
        }
      }

      if (data.session) {
        try {
          await AsyncStorage.setItem('remember_me', rememberMe ? 'true' : 'false');
        } catch (storageError) {
          console.warn('Failed to persist login preferences:', storageError);
        }
      }
    })();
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
    await secureSessionStorage.removeItem('user_session');
    await AsyncStorage.removeItem('remember_me');
    await AsyncStorage.removeItem('logged_in_user_id');
  };

  // Memoised on the state it actually exposes. An inline literal here was a
  // fresh context value on every provider render, and this provider wraps the
  // entire app - so anything that re-rendered it re-rendered every screen
  // reading useAuth, which is almost all of them.
  //
  // The functions are intentionally left out of the dependency list: they are
  // redeclared each render, so including them would defeat the memo entirely,
  // and callers only ever invoke them - none compares their identity.
  const value = useMemo(
    () => ({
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
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, session, loading, showWelcomeModal]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
