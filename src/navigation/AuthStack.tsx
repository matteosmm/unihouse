import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import { LoadScreen } from '../screens/auth/LoadScreen';
import { IntroScreen } from '../screens/auth/IntroScreen';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { ForgotPasswordScreen } from '../screens/auth/ForgotPasswordScreen';
import { ResetPasswordScreen } from '../screens/auth/ResetPasswordScreen';
import { AgentVerificationFormScreen } from '../screens/auth/AgentVerificationFormScreen';
import { TermsConditionsScreen } from '../screens/TermsConditionsScreen';

const Stack = createStackNavigator();

export const AuthStack = () => {
  return (
    <Stack.Navigator
      initialRouteName="Load"
      screenOptions={{
        headerShown: false,
      }}
    >
      <Stack.Screen name="Load" component={LoadScreen} />
      <Stack.Screen name="Intro" component={IntroScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
      <Stack.Screen name="AgentVerification" component={AgentVerificationFormScreen} />
      <Stack.Screen name="TermsConditions" component={TermsConditionsScreen} />
    </Stack.Navigator>
  );
};
