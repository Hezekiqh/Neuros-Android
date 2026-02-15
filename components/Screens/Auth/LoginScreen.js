// screens/Auth/LoginScreen.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Linking
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { supabase } from '../../Superbase/supabaseClient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { useBackground } from '../../BackgroundContext';

// Optional imports for development builds
let AppleAuthentication = null;
let WebBrowser = null;

try {
  AppleAuthentication = require('expo-apple-authentication');
  WebBrowser = require('expo-web-browser');
  WebBrowser.maybeCompleteAuthSession();
} catch (e) {
  console.log('Social auth modules not available (Expo Go)');
}

export default function LoginScreen({ navigation }) {
  const bgContext = useBackground();
  const currentBackground = bgContext?.currentBackground || { id: 'minimal', accentColor: '#00d9ff' };
  
  // Detect light themes for text color adjustments
  const isPastelTheme = currentBackground?.id === 'pastel';
  const isMinimalWhite = currentBackground?.id === 'minimalWhite';
  const isLightTheme = isPastelTheme || isMinimalWhite;
  
  // Dynamic text colors for light themes
  const textColor = isLightTheme ? '#000000' : '#FFFFFF';
  const secondaryTextColor = isLightTheme ? '#333333' : 'rgba(255,255,255,0.6)';
  const placeholderColor = isLightTheme ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.6)';
  const inputBgColor = isLightTheme ? 'rgba(255,255,255,0.9)' : '#1a1a1a';
  const inputBorderColor = isLightTheme ? 'rgba(0,0,0,0.2)' : '#444';
  const accentColor = currentBackground?.accentColor || '#00d9ff';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(null);
  const [appleAuthAvailable, setAppleAuthAvailable] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Check if Apple Auth is available
  useEffect(() => {
    const checkAppleAuth = async () => {
      if (AppleAuthentication) {
        const isAvailable = await AppleAuthentication.isAvailableAsync();
        setAppleAuthAvailable(isAvailable);
      }
    };
    checkAppleAuth();
  }, []);

  // Google Auth - only if available
  /*
  const googleAuth = Google ? Google.useAuthRequest({
    iosClientId: 'YOUR_IOS_CLIENT_ID.apps.googleusercontent.com',
    webClientId: 'YOUR_WEB_CLIENT_ID.apps.googleusercontent.com',
  }) : [null, null, () => Alert.alert('Not Available', 'Google sign-in requires a development build')];
  
  const [request, response, promptAsync] = googleAuth;

  useEffect(() => {
    console.log('[GoogleSignIn] Auth response received:', JSON.stringify(response, null, 2));
    if (response?.type === 'success') {
      console.log('[GoogleSignIn] Auth response is success. Extracting ID token.');
      handleGoogleSignIn(response.authentication?.idToken);
    } else if (response?.type === 'error') {
      console.error('[GoogleSignIn] Auth response error:', response.error);
    }
  }, [response]);

  const handleGoogleSignIn = async (idToken) => {
    console.log('[GoogleSignIn] Attempting to sign in with ID token...');
    if (!idToken) {
      console.error('[GoogleSignIn] No ID token provided.');
      Alert.alert('Google Sign-In Error', 'Could not get authentication token from Google.');
      return;
    }
    
    setSocialLoading('google');
    try {
      console.log('[GoogleSignIn] Calling Supabase signInWithIdToken...');
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
      });

      if (error) {
        console.error('[GoogleSignIn] Supabase error:', JSON.stringify(error, null, 2));
        throw error;
      }
      
      console.log('[GoogleSignIn] Supabase sign-in successful. User data:', JSON.stringify(data.user, null, 2));
      
      if (data.user) {
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', data.user.id)
          .single();

        if (!existingProfile) {
          const googleUsername = data.user.email?.split('@')[0] || 'user';
          await supabase.from('profiles').insert({
            id: data.user.id,
            username: googleUsername.toLowerCase().substring(0, 14),
            display_name: data.user.user_metadata?.full_name || googleUsername,
            email: data.user.email?.toLowerCase()
          });
        }
      }
    } catch (error) {
      console.error('Google sign in error:', error);
      Alert.alert('Error', error.message || 'Google sign in failed');
    } finally {
      setSocialLoading(null);
    }
  };
  */

  const handleAppleSignIn = async () => {
    if (!AppleAuthentication) {
      Alert.alert('Not Available', 'Apple sign-in requires a development build');
      return;
    }
    setSocialLoading('apple');
    try {
      console.log('[AppleSignIn] Starting Apple sign-in process...');
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      console.log('[AppleSignIn] Credential received:', JSON.stringify(credential, null, 2));

      if (credential.identityToken) {
        console.log('[AppleSignIn] Identity token found. Calling Supabase...');
        const { data, error } = await supabase.auth.signInWithIdToken({
          provider: 'apple',
          token: credential.identityToken,
        });

        if (error) {
          console.error('[AppleSignIn] Supabase error:', JSON.stringify(error, null, 2));
          throw error;
        }

        console.log('[AppleSignIn] Supabase sign-in successful. User data:', JSON.stringify(data.user, null, 2));

        if (data.user) {
          const { data: existingProfile } = await supabase
            .from('profiles')
            .select('id')
            .eq('id', data.user.id)
            .single();

          if (!existingProfile) {
            const appleUsername = credential.fullName?.givenName || 
                                  data.user.email?.split('@')[0] || 
                                  'user';
            await supabase.from('profiles').insert({
              id: data.user.id,
              username: appleUsername.toLowerCase().substring(0, 14),
              display_name: credential.fullName?.givenName 
                ? `${credential.fullName.givenName} ${credential.fullName.familyName || ''}`.trim()
                : appleUsername,
              email: data.user.email?.toLowerCase()
            });
          }
        }
      } else {
        console.error('[AppleSignIn] No identity token in credential.');
        Alert.alert('Apple Sign-In Error', 'Could not get authentication token from Apple.');
      }
    } catch (error) {
      if (error.code === 'ERR_REQUEST_CANCELED') {
        console.log('[AppleSignIn] User canceled the sign-in request.');
      } else {
        console.error('Apple sign in error (full):', JSON.stringify(error, null, 2));
        Alert.alert('Error', error.message || 'Apple sign in failed');
      }
    } finally {
      setSocialLoading(null);
    }
  };

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    setLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.toLowerCase(),
        password,
      });

      if (error) throw error;
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <DynamicBackgroundWrapper>
      <KeyboardAvoidingView 
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <TouchableOpacity 
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Text style={[styles.backText, { color: textColor }]}>← BACK</Text>
        </TouchableOpacity>

        <View style={styles.formContainer}>
          <Text style={[styles.title, { color: textColor }]}>WELCOME BACK</Text>

          {/* Social Sign-In Buttons */}
          <View style={styles.socialContainer}>
            {appleAuthAvailable && (
              <TouchableOpacity
                style={[styles.socialButton, isLightTheme && { backgroundColor: '#000', borderColor: '#000' }]}
                onPress={handleAppleSignIn}
                disabled={socialLoading !== null}
              >
                {socialLoading === 'apple' ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <FontAwesome5 name="apple" size={20} color="#fff" />
                    <Text style={styles.socialButtonText}>Continue with Apple</Text>
                  </>
                )}
              </TouchableOpacity>
            )}

            {/*
            <TouchableOpacity
              style={[styles.socialButton, styles.googleButton]}
              onPress={() => promptAsync()}
              disabled={!request || socialLoading !== null}
            >
              {socialLoading === 'google' ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <>
                  <FontAwesome5 name="google" size={18} color="#fff" />
                  <Text style={styles.socialButtonText}>Continue with Google</Text>
                </>
              )}
            </TouchableOpacity>
            */}
          </View>

          {/* Divider */}
          <View style={styles.dividerContainer}>
            <View style={[styles.dividerLine, { backgroundColor: isLightTheme ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.2)' }]} />
            <Text style={[styles.dividerText, { color: secondaryTextColor }]}>or log in with email</Text>
            <View style={[styles.dividerLine, { backgroundColor: isLightTheme ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.2)' }]} />
          </View>
          
          <TextInput
            style={[styles.input, { backgroundColor: inputBgColor, borderColor: inputBorderColor, color: textColor }]}
            placeholder="Email"
            placeholderTextColor={placeholderColor}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
          
          <View style={[styles.passwordContainer, { backgroundColor: inputBgColor, borderColor: inputBorderColor }]}>
            <TextInput
              style={[styles.passwordInput, { color: textColor }]}
              placeholder="Password"
              placeholderTextColor={placeholderColor}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity
              style={styles.eyeButton}
              onPress={() => setShowPassword(!showPassword)}
            >
              <FontAwesome5 
                name={showPassword ? 'eye-slash' : 'eye'} 
                size={18} 
                color={placeholderColor} 
              />
            </TouchableOpacity>
          </View>
          
          <TouchableOpacity 
            style={[styles.loginButton, loading && styles.disabled, isLightTheme && { backgroundColor: '#333', borderColor: '#333' }]}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={accentColor} />
            ) : (
              <Text style={[styles.buttonText, { color: '#FFFFFF' }]}>LOG IN</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.forgotButton}
            onPress={() => {
              Alert.alert(
                'Password Reset',
                'Please DM @NeurosTCG on Instagram for password reset support.',
                [
                  { text: 'Open Instagram', onPress: () => Linking.openURL('https://instagram.com/neurostcg') },
                  { text: 'OK', style: 'cancel' }
                ]
              );
            }}
          >
            <Text style={[styles.forgotText, { color: secondaryTextColor }]}>Forgot Password?</Text>
          </TouchableOpacity>

          <View style={styles.signupContainer}>
            <Text style={[styles.signupPrompt, { color: secondaryTextColor }]}>Don't have an account? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('SignUp')}>
              <Text style={[styles.signupLink, { color: accentColor }]}>Sign Up</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
  },
  backButton: {
    marginTop: 50,
    marginBottom: 30,
  },
  backText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 217, 255, 0.6)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 8,
  },
  formContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 30,
    textShadowColor: 'rgba(0, 217, 255, 0.8)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 15,
  },
  socialContainer: {
    marginBottom: 20,
    gap: 12,
  },
  socialButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: '#333',
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  googleButton: {
    backgroundColor: '#1a1a1a',
    borderColor: '#444',
  },
  socialButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  dividerText: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 12,
    marginHorizontal: 12,
  },
  input: {
    backgroundColor: '#1a1a1a',
    borderWidth: 2,
    borderColor: '#444',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    color: '#FFFFFF',
    fontSize: 16,
  },
  passwordContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    borderWidth: 2,
    borderColor: '#444',
    borderRadius: 12,
    marginBottom: 16,
  },
  passwordInput: {
    flex: 1,
    padding: 16,
    color: '#FFFFFF',
    fontSize: 16,
  },
  eyeButton: {
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  loginButton: {
    backgroundColor: '#333',
    borderColor: '#555',
    borderWidth: 1,
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginTop: 10,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  disabled: {
    opacity: 0.5,
  },
  forgotButton: {
    alignItems: 'center',
    marginTop: 20,
  },
  forgotText: {
    color: '#aaa',
    fontSize: 14,
    fontFamily: 'Orbitron_700Bold',
  },
  signupContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 30,
  },
  signupPrompt: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 14,
  },
  signupLink: {
    color: '#00d9ff',
    fontSize: 14,
    fontWeight: '700',
  },
});
