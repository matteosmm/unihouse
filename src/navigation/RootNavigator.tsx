import React, { useEffect, useState } from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { useAuth } from '../context/AuthContext';
import { AuthStack } from './AuthStack';
import { StudentStack } from './StudentStack';
import { AdminStack } from './AdminStack';
import { AgentStack } from './AgentStack';
import { WelcomeModal } from '../components/WelcomeModal';
import { View, ActivityIndicator, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../config/supabase';

const Stack = createStackNavigator();

type AgentVerificationStatus = 'pending' | 'approved' | 'rejected' | 'none';

export const RootNavigator = () => {
  const { user, loading, showWelcomeModal, setShowWelcomeModal } = useAuth();
  const { theme } = useTheme();
  const [agentVerificationStatus, setAgentVerificationStatus] = useState<AgentVerificationStatus | null>(null);
  const [checkingAgentVerification, setCheckingAgentVerification] = useState(false);

  const handleWelcomeClose = async () => {
    setShowWelcomeModal(false);
    
    // Mark user as having seen welcome modal
    if (user?.id) {
      await supabase
        .from('users')
        .update({ has_seen_welcome: true })
        .eq('id', user.id);
    }
  };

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

  return (
    <>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          <Stack.Screen name="Auth" component={AuthStack} />
        ) : user.role === 'admin' ? (
          <Stack.Screen name="AdminMain" component={AdminStack} />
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
        ) : (
          <Stack.Screen name="StudentMain" component={StudentStack} />
        )}
      </Stack.Navigator>

      {/* Welcome Modal for first-time users */}
      {user && showWelcomeModal && (
        <WelcomeModal
          visible={showWelcomeModal}
          userName={user.full_name || 'Student'}
          onClose={handleWelcomeClose}
        />
      )}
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

  let title = 'Agent Verification Pending';
  let description =
    'Your agent account is awaiting manual verification by UniHouse admins. To protect students from scams, you cannot access agent tools until your account is approved.';

  if (status === 'rejected') {
    title = 'Agent Verification Rejected';
    description =
      'Your agent verification request was rejected. Please contact UniHouse support to resolve this or submit a new verification request.';
  } else if (status === 'none') {
    title = 'Verification Required';
    description =
      'We have not yet received your agent verification details. Please contact UniHouse support so they can help you complete verification.';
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
