import 'react-native-url-polyfill/auto';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import { ThemeContext, ThemeProvider, useTheme } from './src/context/ThemeContext';
import { NotificationProvider } from './src/context/NotificationContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import * as SplashScreenNative from 'expo-splash-screen';
import { handleNotificationResponse } from './src/services/pushNotificationService';
import { markPresentedKeys } from './src/services/notificationPresenter';
import { handleIncomingCallNotification } from './src/services/incomingCallService';
import { navigationRef } from './src/navigation/navigationRef';
import { SplashScreen } from './src/screens/SplashScreen';
import { InAppNotificationToast } from './src/components/InAppNotificationToast';
import { UpdateBanner } from './src/components/UpdateBanner';
import { initializeGoogleMobileAds } from './src/services/admobService';
import { prepareInterstitialAds } from './src/services/interstitialAdService';
import { useFonts } from 'expo-font';
import { Ionicons } from '@expo/vector-icons';

// Keep splash screen visible while we load resources
SplashScreenNative.preventAutoHideAsync().catch(() => {
  // Ignore errors - splash screen may have already been hidden
});

class GlobalErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  static contextType = ThemeContext;

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error('Uncaught error in app', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      const themeContext = this.context as any;
      const theme = themeContext?.theme;
      const isDarkMode = themeContext?.isDarkMode;

      return (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            backgroundColor: theme?.background ?? '#ffffff',
          }}
        >
          <StatusBar style={isDarkMode ? 'light' : 'dark'} />
          <Text style={{ fontSize: 18, fontWeight: '600', marginBottom: 8, color: theme?.text ?? '#222222' }}>
            Something went wrong
          </Text>
          <Text style={{ fontSize: 14, textAlign: 'center', marginBottom: 16, color: theme?.textSecondary ?? '#767676' }}>
            An unexpected error occurred. Please try again.
          </Text>
          <TouchableOpacity
            onPress={this.handleReset}
            style={{
              paddingHorizontal: 20,
              paddingVertical: 10,
              borderRadius: 8,
              backgroundColor: '#007AFF',
            }}
          >
            <Text style={{ color: '#ffffff', fontWeight: '600' }}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return this.props.children;
  }
}

const AppContent = () => {
  const { isDarkMode, theme } = useTheme();
  const responseListener = useRef<any>(null);
  const [showSplash, setShowSplash] = useState(true);
  const [toastNotification, setToastNotification] = useState<any>(null);

  // Handle toast notification press
  const handleToastPress = useCallback((notification: any) => {
    if (navigationRef.isReady()) {
      const data = notification.data || {};
      const type = notification.type || data.type;
      
      if (type === 'incoming_call' || type === 'call') {
        handleIncomingCallNotification(data);
      } else if (type === 'message' || type === 'chat') {
        if (data.chat_id && navigationRef.current) {
          (navigationRef.current as any).navigate('Chat', { chatId: data.chat_id });
        }
      } else {
        if (navigationRef.current) {
          (navigationRef.current as any).navigate('Notifications');
        }
      }
    }
  }, []);

  useEffect(() => {
    const bootstrapAds = async () => {
      const initialized = await initializeGoogleMobileAds();
      if (initialized) {
        prepareInterstitialAds();
      }
    };

    bootstrapAds();
  }, []);

  useEffect(() => {
    // Set up Expo notification response listener (when user taps notification)
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      console.log('[APP] Notification tapped, response:', JSON.stringify(response?.notification?.request?.content?.data));
      
      if (navigationRef.isReady()) {
        const data = response?.notification?.request?.content?.data as any;
        
        // Check if this is an incoming call notification
        const notificationType = data?.type;
        console.log('[APP] Notification type:', notificationType);
        
        if (notificationType === 'incoming_call' || notificationType === 'call') {
          console.log('[APP] Routing to incoming call handler');
          handleIncomingCallNotification(data);
        } else {
          console.log('[APP] Routing to general notification handler');
          handleNotificationResponse(response, navigationRef);
        }
      } else {
        console.log('[APP] Navigation not ready when notification tapped');
      }
    });

    // Also listen for notifications received while app is in foreground
    // This shows an in-app toast popup
    const foregroundSubscription = Notifications.addNotificationReceivedListener((notification) => {
      const content = notification?.request?.content;
      const data = content?.data as any;
      console.log('[APP] Foreground notification received, type:', data?.type);

      // The OS has shown this one. Record it so neither the realtime listener
      // nor the next sign-in catch-up raises a duplicate for the same row.
      const deliveredKeys: string[] = [];
      if (data?.notification_id) deliveredKeys.push(`notif:${data.notification_id}`);
      if (data?.message_id) {
        deliveredKeys.push(data.chat_id ? `msg:${data.message_id}` : `support:${data.message_id}`);
      }
      if (deliveredKeys.length > 0) {
        void markPresentedKeys(deliveredKeys);
      }

      // Show in-app toast for all foreground notifications
      if (content?.title || content?.body) {
        setToastNotification({
          id: notification.request.identifier,
          title: content.title || 'Notification',
          body: content.body || '',
          type: data?.type,
          data: data,
        });
      }
      
      // Auto-navigate to incoming call screen for call notifications
      if ((data?.type === 'incoming_call' || data?.type === 'call') && navigationRef.isReady()) {
        console.log('[APP] Auto-navigating to incoming call from foreground notification');
        handleIncomingCallNotification(data);
      }
    });

    responseListener.current = subscription;

    // Set up Firebase message handlers asynchronously (if available)
    const setupFirebase = async () => {
      try {
        const firebaseModule = await import('./src/services/firebaseNotificationService');
        if (firebaseModule?.setupFirebaseMessageHandlers) {
          firebaseModule.setupFirebaseMessageHandlers(navigationRef);
        }
      } catch (error) {
        console.log('[APP] Firebase not available, using Expo notifications only');
      }
    };

    setupFirebase();

    return () => {
      subscription.remove();
      foregroundSubscription.remove();
    };
  }, []);

  if (showSplash) {
    return <SplashScreen onFinish={() => setShowSplash(false)} />;
  }

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: theme.background }}>
        <NavigationContainer ref={navigationRef}>
          <StatusBar style={isDarkMode ? "light" : "dark"} />
          <RootNavigator />
          {/* Update banner - checks for new versions */}
          <UpdateBanner />
          {/* In-app notification toast */}
          <InAppNotificationToast
            notification={toastNotification}
            onDismiss={() => setToastNotification(null)}
            onPress={handleToastPress}
          />
        </NavigationContainer>
      </View>
    </SafeAreaProvider>
  );
};

export default function App() {
  const [appIsReady, setAppIsReady] = useState(false);
  
  // Load Ionicons font
  const [fontsLoaded, fontError] = useFonts({
    ...Ionicons.font,
  });

  useEffect(() => {
    async function prepare() {
      try {
        // If fonts loaded (or errored), we're ready
        if (fontsLoaded || fontError) {
          setAppIsReady(true);
        }
      } catch (e) {
        console.warn('Error during app preparation:', e);
        setAppIsReady(true); // Continue anyway to prevent black screen
      }
    }
    prepare();
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    async function hideSplash() {
      if (appIsReady) {
        // Hide the native splash screen once app is ready
        await SplashScreenNative.hideAsync().catch(() => {
          // Ignore errors - splash may already be hidden
        });
      }
    }
    hideSplash();
  }, [appIsReady]);

  // Show loading while fonts are loading - but with a background color to prevent black screen
  if (!appIsReady) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F5F5F5' }}>
        <ActivityIndicator size="large" color="#1A3C34" />
      </View>
    );
  }

  return (
    <AuthProvider>
      <ThemeProvider>
        <NotificationProvider>
          <GlobalErrorBoundary>
            <AppContent />
          </GlobalErrorBoundary>
        </NotificationProvider>
      </ThemeProvider>
    </AuthProvider>
  );
}
