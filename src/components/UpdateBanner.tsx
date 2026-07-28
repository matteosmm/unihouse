import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Updates from 'expo-updates';
import { colors, typography, spacing } from '../theme';
import { useTheme } from '../context/ThemeContext';

export const UpdateBanner = () => {
  const { isDarkMode } = useTheme();
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [autoUpdating, setAutoUpdating] = useState(false);
  const slideAnim = useState(new Animated.Value(-100))[0];

  useEffect(() => {
    checkForUpdates();
    
    // Set up interval to check for updates every 30 minutes while app is open
    const updateCheckInterval = setInterval(() => {
      checkForUpdates();
    }, 30 * 60 * 1000); // 30 minutes

    return () => clearInterval(updateCheckInterval);
  }, []);

  useEffect(() => {
    if (updateAvailable && !dismissed) {
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 50,
        friction: 8,
      }).start();
    }
  }, [updateAvailable, dismissed]);

  const checkForUpdates = async () => {
    try {
      // Don't check in development
      if (__DEV__) {
        console.log('[UPDATE] Skipping update check in development');
        return;
      }

      const update = await Updates.checkForUpdateAsync();
      if (update.isAvailable) {
        console.log('[UPDATE] New update available!');
        setUpdateAvailable(true);
        
        // Auto-fetch and reload silently in background if desired
        // Uncomment below to enable silent auto-update
        // autoDownloadAndReload();
      } else {
        console.log('[UPDATE] App is up to date');
      }
    } catch (error) {
      console.error('[UPDATE] Error checking for updates:', error);
    }
  };

  const autoDownloadAndReload = async () => {
    try {
      console.log('[UPDATE] Auto-downloading update...');
      setAutoUpdating(true);
      await Updates.fetchUpdateAsync();
      console.log('[UPDATE] Update downloaded, reloading app...');
      await Updates.reloadAsync();
    } catch (error) {
      console.error('[UPDATE] Error auto-updating:', error);
      setAutoUpdating(false);
      setUpdateAvailable(true); // Show banner so user can manually update
    }
  };

  const handleUpdate = async () => {
    try {
      setIsUpdating(true);
      console.log('[UPDATE] User requested update, downloading...');
      await Updates.fetchUpdateAsync();
      console.log('[UPDATE] Update downloaded, reloading app...');
      await Updates.reloadAsync();
    } catch (error) {
      console.error('[UPDATE] Error updating:', error);
      setIsUpdating(false);
    }
  };

  const handleDismiss = () => {
    Animated.timing(slideAnim, {
      toValue: -100,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      setDismissed(true);
    });
  };

  if (!updateAvailable || dismissed || autoUpdating) {
    return null;
  }

  return (
    <Animated.View
      style={[
        styles.container,
        { transform: [{ translateY: slideAnim }] },
      ]}
    >
      <View style={styles.content}>
        <View style={styles.iconContainer}>
          <Ionicons name="download" size={20} color={colors.white} />
        </View>
        <View style={styles.textContainer}>
          <Text style={styles.title}>✨ Update Available</Text>
          <Text style={styles.subtitle}>Get new features and improvements</Text>
        </View>
        {isUpdating ? (
          <ActivityIndicator color={colors.white} size="small" />
        ) : (
          <>
            <TouchableOpacity 
              style={[styles.updateButton, { opacity: isUpdating ? 0.6 : 1 }]} 
              onPress={handleUpdate}
              disabled={isUpdating}
            >
              <Text style={styles.updateButtonText}>Update Now</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={styles.dismissButton} 
              onPress={handleDismiss}
              disabled={isUpdating}
            >
              <Ionicons name="close" size={20} color={colors.white} />
            </TouchableOpacity>
          </>
        )}
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1000,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 12,
    padding: spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  textContainer: {
    flex: 1,
  },
  title: {
    fontSize: typography.base,
    fontWeight: '600',
    color: colors.white,
  },
  subtitle: {
    fontSize: typography.sm,
    color: 'rgba(255,255,255,0.8)',
    marginTop: 2,
  },
  updateButton: {
    backgroundColor: colors.white,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 8,
    marginRight: spacing.sm,
  },
  updateButtonText: {
    fontSize: typography.sm,
    fontWeight: '600',
    color: colors.primary,
  },
  dismissButton: {
    padding: spacing.xs,
  },
});

export default UpdateBanner;
