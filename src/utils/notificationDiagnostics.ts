import * as Notifications from 'expo-notifications';
import { supabase } from '../config/supabase';

/**
 * Comprehensive notification diagnostics
 * Run this to check if notifications are set up correctly
 */
export const diagnoseNotifications = async (userId: string) => {
  console.log('\n=== 🔔 NOTIFICATION DIAGNOSTICS ===\n');
  
  const results = {
    permissions: false,
    pushToken: false,
    supabaseConnection: false,
    realtimeEnabled: false,
    sqlFunctions: false,
    testNotification: false,
  };
  
  try {
    // 1. Check notification permissions
    console.log('1️⃣ Checking notification permissions...');
    const { status } = await Notifications.getPermissionsAsync();
    results.permissions = status === 'granted';
    console.log(`   ${results.permissions ? '✅' : '❌'} Permission status: ${status}`);
    
    if (!results.permissions) {
      console.log('   ⚠️  Request permissions with: Notifications.requestPermissionsAsync()');
    }
    
    // 2. Check if push token is saved
    console.log('\n2️⃣ Checking push token...');
    const { data: userData, error: userError } = await supabase
      .from('users')
      .select('push_token, email')
      .eq('id', userId)
      .single();
    
    if (userError) {
      console.log(`   ❌ Error fetching user: ${userError.message}`);
    } else {
      results.pushToken = !!userData?.push_token;
      console.log(`   ${results.pushToken ? '✅' : '❌'} Push token exists: ${results.pushToken}`);
      if (userData?.push_token) {
        console.log(`   📱 Token: ${userData.push_token.substring(0, 30)}...`);
      } else {
        console.log('   ⚠️  Register token with: registerForPushNotifications()');
      }
    }
    
    // 3. Check Supabase connection
    console.log('\n3️⃣ Checking Supabase connection...');
    const { error: connError } = await supabase
      .from('notifications')
      .select('count')
      .limit(1);
    
    results.supabaseConnection = !connError;
    console.log(`   ${results.supabaseConnection ? '✅' : '❌'} Supabase connected: ${results.supabaseConnection}`);
    
    if (connError) {
      console.log(`   ❌ Error: ${connError.message}`);
    }
    
    // 4. Check if SQL functions exist
    console.log('\n4️⃣ Checking SQL functions...');
    try {
      const { data: tokenData, error: funcError } = await supabase
        .rpc('get_user_push_token', { user_uuid: userId });
      
      results.sqlFunctions = !funcError;
      console.log(`   ${results.sqlFunctions ? '✅' : '❌'} SQL functions exist: ${results.sqlFunctions}`);
      
      if (funcError) {
        console.log(`   ❌ Error: ${funcError.message}`);
        console.log('   ⚠️  Run SQL file: supabase/SETUP_PUSH_AND_ADS.sql');
      }
    } catch (error: any) {
      console.log(`   ❌ SQL functions not found`);
      console.log('   ⚠️  Run SQL file: supabase/SETUP_PUSH_AND_ADS.sql');
    }
    
    // 5. Check unread notification count
    console.log('\n5️⃣ Checking notification count...');
    try {
      const { data: countData, error: countError } = await supabase
        .rpc('get_unread_notification_count', { user_uuid: userId });
      
      if (!countError) {
        console.log(`   ✅ Unread notifications: ${countData || 0}`);
      } else {
        console.log(`   ⚠️  Could not get count: ${countError.message}`);
      }
    } catch (error) {
      console.log('   ⚠️  Count function not available');
    }
    
    // 6. Test notification insert using secure RPC
    console.log('\n6️⃣ Sending test notification...');
    const { error: insertError } = await supabase.rpc('create_notification', {
      p_user_id: userId,
      p_type: 'system',
      p_title: '🔔 Diagnostic Test',
      p_message: 'If you see this notification, the system is working!',
      p_data: { test: true, timestamp: new Date().toISOString() },
    });
    
    results.testNotification = !insertError;
    console.log(`   ${results.testNotification ? '✅' : '❌'} Test notification sent: ${results.testNotification}`);
    
    if (insertError) {
      console.log(`   ❌ Error: ${insertError.message}`);
    } else {
      console.log('   📬 Check your device for the notification!');
    }
    
  } catch (error: any) {
    console.log(`\n❌ Diagnostic error: ${error.message}`);
  }
  
  // Summary
  console.log('\n=== 📊 SUMMARY ===\n');
  const passed = Object.values(results).filter(Boolean).length;
  const total = Object.keys(results).length;
  
  console.log(`✅ Passed: ${passed}/${total} checks`);
  console.log('\nResults:');
  console.log(`  ${results.permissions ? '✅' : '❌'} Permissions granted`);
  console.log(`  ${results.pushToken ? '✅' : '❌'} Push token saved`);
  console.log(`  ${results.supabaseConnection ? '✅' : '❌'} Supabase connected`);
  console.log(`  ${results.sqlFunctions ? '✅' : '❌'} SQL functions exist`);
  console.log(`  ${results.testNotification ? '✅' : '❌'} Test notification sent`);
  
  if (passed === total) {
    console.log('\n🎉 All checks passed! Notifications should work.');
  } else {
    console.log('\n⚠️  Some checks failed. See details above.');
  }
  
  console.log('\n=== END DIAGNOSTICS ===\n');
  
  return results;
};

/**
 * Quick check if notifications are set up
 */
export const quickNotificationCheck = async (userId: string): Promise<boolean> => {
  try {
    // Check permissions
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return false;
    
    // Check push token
    const { data } = await supabase
      .from('users')
      .select('push_token')
      .eq('id', userId)
      .single();
    
    return !!data?.push_token;
  } catch {
    return false;
  }
};

/**
 * Force re-register notifications
 */
export const forceReregisterNotifications = async (userId: string) => {
  console.log('🔄 Force re-registering notifications...');
  
  try {
    // Import services
    const { registerForPushNotifications } = require('../services/pushNotificationService');
    const { initializeNotificationSystem, cleanupRealtimeSubscriptions } = require('../services/realtimeNotificationService');
    
    // Clean up existing subscriptions
    await cleanupRealtimeSubscriptions();
    console.log('✅ Cleaned up old subscriptions');
    
    // Re-register push token
    const { data: tokenData } = await supabase
      .from('users')
      .select('push_token')
      .eq('id', userId)
      .single();

    const token = await registerForPushNotifications(userId, tokenData?.push_token ?? null);
    console.log(`✅ Push token registered: ${token ? 'Yes' : 'No'}${tokenData?.push_token ? ' (reused)' : ''}`);
    
    // Re-initialize realtime
    await initializeNotificationSystem(userId);
    console.log('✅ Realtime notifications initialized');
    
    console.log('🎉 Re-registration complete!');
    return true;
  } catch (error: any) {
    console.log(`❌ Re-registration failed: ${error.message}`);
    return false;
  }
};
