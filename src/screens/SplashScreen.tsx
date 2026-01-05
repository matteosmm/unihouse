import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Image, Dimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';

const { width } = Dimensions.get('window');
const LOGO_SIZE = width * 0.45;

// Logo background color - matches the light gray from the UniHouse logo
const LOGO_BG_COLOR = '#F8F8F8';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen = ({ onFinish }: SplashScreenProps) => {
  useEffect(() => {
    // Show splash for 4.2 seconds then proceed
    const timer = setTimeout(() => {
      onFinish();
    }, 4200);

    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      
      {/* Logo Container with curved edges and shadow */}
      <View style={styles.logoWrapper}>
        <View style={styles.logoContainer}>
          <Image
            source={require('../../assets/splash-icon.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>
      </View>

      {/* Bottom Text */}
      <View style={styles.bottomContainer}>
        <Text style={styles.fromText}>FROM</Text>
        <Text style={styles.companyText}>ZENEXA DIGITAL LABS</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F5F5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoContainer: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: 32,
    backgroundColor: LOGO_BG_COLOR,
    alignItems: 'center',
    justifyContent: 'center',
    // Shadow for iOS
    shadowColor: '#000000',
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    // Shadow for Android
    elevation: 10,
  },
  logo: {
    width: LOGO_SIZE * 0.8,
    height: LOGO_SIZE * 0.8,
  },
  bottomContainer: {
    paddingBottom: 60,
    alignItems: 'center',
  },
  fromText: {
    fontSize: 11,
    color: '#AAAAAA',
    letterSpacing: 3,
    marginBottom: 6,
    fontWeight: '400',
  },
  companyText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#333333',
    letterSpacing: 1.5,
  },
});

export default SplashScreen;
