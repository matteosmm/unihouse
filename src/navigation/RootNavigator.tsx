import React, { useEffect, useState } from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { useAuth } from '../context/AuthContext';
import { AuthStack } from './AuthStack';
import { StudentStack } from './StudentStack';
import { AdminStack } from './AdminStack';
import { AgentStack } from './AgentStack';
import { MinisterStack } from './MinisterStack';
import { TransportProviderStack } from './TransportProviderStack';
import { View, ActivityIndicator, StyleSheet, Text, TouchableOpacity, Alert, Linking } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../config/supabase';
import { ResetPasswordScreen } from '../screens/auth/ResetPasswordScreen';
import { getInitialLink, isRecoveryLink, parseRecoveryLink } from '../utils/authLinks';

const Stack = createStackNavigator();

type AgentVerificationStatus = 'pending' | 'approved' | 'rejected' | 'none';

export const RootNavigator = () => {
  const { user, loading } = useAuth();
  const { theme } = useTheme();
  const [agentVerificationStatus, setAgentVerificationStatus] = useState<AgentVerificationStatus | null>(null);
  const [checkingAgentVerification, setCheckingAgentVerification] = useState(false);
  const [recovering, setRecovering] = useState(false);

  /**
   * Password recovery arrives as a deep link, not as a screen the user can
   * navigate to.
   *
   * Supabase verifies the emailed token on its own domain and then redirects to
   * unihouse://reset-password. The current PKCE flow returns an authorization
   * code; older builds may return a session in the fragment. Exchanging either
   * proof signs the user in, which on its own would send them straight past the
   * reset form and into the app with a password they still do not know.
   * `recovering` pins them on the reset screen until the new password is saved.
   */
  useEffect(() => {
    let cancelled = false;
    const handledRecoveryUrls = new Set<string>();

    const handleUrl = async (url: string | null) => {
      if (!url || !isRecoveryLink(url)) return;
      if (handledRecoveryUrls.has(url)) return;
      handledRecoveryUrls.add(url);

      const { code, tokens, error } = parseRecoveryLink(url);

      if (error) {
        Alert.alert('Reset link problem', error);
        return;
      }
      if ((!code && !tokens) || cancelled) return;

      setRecovering(true);

      // This app's Supabase client uses PKCE, so current recovery emails return
      // an authorization code. Keep accepting implicit tokens as well so links
      // created by an older app build do not fail during rollout.
      try {
        const { error: sessionError } = code
          ? await supabase.auth.exchangeCodeForSession(code)
          : await supabase.auth.setSession(tokens!);

        if (sessionError) throw sessionError;
      } catch {
        if (cancelled) return;
        setRecovering(false);
        Alert.alert(
          'Reset link problem',
          'This link is no longer valid. Request a new reset email and try again.'
        );
      }
    };

    // Cold start: the link is what launched the app.
    void getInitialLink().then(handleUrl);

    // Already running: the link arrives as an event.
    const subscription = Linking.addEventListener('url', ({ url }) => void handleUrl(url));

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  const refreshAgentVerification = async () => {
    if (!user || user.role !== 'agent') {
      setAgentVerificationStatus(null);
      return;
    }

    try {
      setCheckingAgentVerification(true);

      const { data, error } = await supabase
        .from('agent_verification_requests')
        .select('status')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      // If no row exists, treat as not submitted yet
      if (error && (error as any).code !== 'PGRST116') {
        throw error;
      }

      if (!data) {
        setAgentVerificationStatus('none');
      } else {
        setAgentVerificationStatus(data.status as AgentVerificationStatus);
      }
    } catch (error) {
      console.error('Error checking agent verification status:', error);
      setAgentVerificationStatus('pending');
    } finally {
      setCheckingAgentVerification(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'agent') {
      void refreshAgentVerification();
    } else {
      setAgentVerificationStatus(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.role]);

  if (
    loading ||
    (user && user.role === 'agent' && checkingAgentVerification && agentVerificationStatus === null)
  ) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  // Takes precedence over the role switch below: a recovery session must not
  // be treated as a normal sign-in.
  if (recovering) {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="ResetPassword">
          {(props) => <ResetPasswordScreen {...props} onDone={() => setRecovering(false)} />}
        </Stack.Screen>
      </Stack.Navigator>
    );
  }

  return (
    <>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          <Stack.Screen name="Auth" component={AuthStack} />
        ) : user.role === 'admin' ? (
          <Stack.Screen name="AdminMain" component={AdminStack} />
        ) : user.role === 'minister' ? (
          <Stack.Screen name="MinisterMain" component={MinisterStack} />
        ) : user.role === 'agent' ? (
          <Stack.Screen name="AgentMain">
            {() =>
              agentVerificationStatus === 'approved' ? (
                <AgentStack />
              ) : (
                <AgentVerificationPendingScreen
                  status={agentVerificationStatus}
                  onRefresh={refreshAgentVerification}
                />
              )
            }
          </Stack.Screen>
        ) : user.role === 'transport_provider' ? (
          <Stack.Screen name="TransportProviderMain" component={TransportProviderStack} />
        ) : (
          <Stack.Screen name="StudentMain" component={StudentStack} />
        )}
      </Stack.Navigator>
    </>
  );
};
interface AgentVerificationPendingScreenProps {
  status: AgentVerificationStatus | null;
  onRefresh: () => void | Promise<void>;
}

const AgentVerificationPendingScreen: React.FC<AgentVerificationPendingScreenProps> = ({
  status,
  onRefresh,
}) => {
  const { user } = useAuth();
  const { theme } = useTheme();

  let title = 'BH Assistance Verification Pending';
  let description =
    'Your BH Assistance account is awaiting manual verification by UniHouse admins. To protect students from scams, you cannot access BH Assistance tools until your account is approved.';

  if (status === 'rejected') {
    title = 'BH Assistance Verification Rejected';
    description =
      'Your BH Assistance verification request was rejected. Please contact UniHouse support to resolve this or submit a new verification request.';
  } else if (status === 'none') {
    title = 'Verification Required';
    description =
      'We have not yet received your BH Assistance verification details. Please contact UniHouse support so they can help you complete verification.';
  }

  return (
    <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
      <View style={{ paddingHorizontal: 24, alignItems: 'center' }}>
        <Ionicons name="shield-checkmark" size={48} color={colors.primary} />
        <Text
          style={{
            fontSize: 22,
            fontWeight: '700',
            marginTop: 16,
            textAlign: 'center',
            color: theme.text,
          }}
        >
          {title}
        </Text>
        <Text
          style={{
            marginTop: 8,
            fontSize: 14,
            color: theme.textSecondary,
            textAlign: 'center',
          }}
        >
          {description}
        </Text>
        {user?.email ? (
          <Text
            style={{
              marginTop: 8,
              fontSize: 13,
              color: theme.textSecondary,
              textAlign: 'center',
            }}
          >
            Logged in as {user.email}
          </Text>
        ) : null}

        <View style={{ flexDirection: 'row', marginTop: 24, gap: 12 }}>
          <TouchableOpacity
            style={{
              paddingHorizontal: 20,
              paddingVertical: 10,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: colors.primary,
            }}
            onPress={onRefresh}
          >
            <Text style={{ color: colors.primary, fontWeight: '600' }}>Refresh Status</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={{
              paddingHorizontal: 20,
              paddingVertical: 10,
              borderRadius: 999,
              backgroundColor: colors.lightGray,
            }}
            onPress={() => supabase.auth.signOut()}
          >
            <Text style={{ color: colors.darkGray, fontWeight: '600' }}>Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
});
