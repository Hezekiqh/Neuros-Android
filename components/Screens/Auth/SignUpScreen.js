// screens/Auth/SignUpScreen.js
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
  ActivityIndicator
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { supabase } from '../../Superbase/supabaseClient';
import { fonts } from '../../../utils/fonts';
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

export default function SignUpScreen({ navigation }) {
  const bgContext = useBackground();
  const currentBackground = bgContext?.currentBackground || { id: 'minimal', accentColor: '#00d9ff' };
  
  // Detect light themes for text color adjustments
  const isPastelTheme = currentBackground?.id === 'pastel';
  const isMinimalWhite = currentBackground?.id === 'minimalWhite';
  const isLightTheme = isPastelTheme || isMinimalWhite;
  
  // Dynamic text colors for light themes
  const textColor = isLightTheme ? '#000000' : '#FFFFFF';
  const secondaryTextColor = isLightTheme ? '#333333' : 'rgba(255,255,255,0.6)';
  const placeholderColor = isLightTheme ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.4)';
  const inputBgColor = isLightTheme ? 'rgba(255,255,255,0.9)' : '#1a1a1a';
  const inputBorderColor = isLightTheme ? 'rgba(0,0,0,0.2)' : '#444';
  const accentColor = currentBackground?.accentColor || '#00d9ff';

  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(null); // 'apple' | 'google' | null
  const [appleAuthAvailable, setAppleAuthAvailable] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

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

  // Handle Google Sign-In response
  useEffect(() => {
    if (response?.type === 'success') {
      handleGoogleSignIn(response.authentication?.idToken);
    }
  }, [response]);

  const handleGoogleSignIn = async (idToken) => {
    console.log('[GoogleSignUp] Attempting to sign in with ID token...');
    if (!idToken) {
      console.error('[GoogleSignUp] No ID token provided.');
      Alert.alert('Google Sign-In Error', 'Could not get authentication token from Google.');
      return;
    }
    
    setSocialLoading('google');
    try {
      await AsyncStorage.removeItem('onboardingCompleted');
      
      console.log('[GoogleSignUp] Calling Supabase signInWithIdToken...');
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
      });

      if (error) {
        console.error('[GoogleSignUp] Supabase error:', JSON.stringify(error, null, 2));
        throw error;
      }
      
      console.log('[GoogleSignUp] Supabase sign-in successful. User data:', JSON.stringify(data.user, null, 2));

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
      await AsyncStorage.removeItem('onboardingCompleted');
      
      console.log('[AppleSignUp] Starting Apple sign-in process...');
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      console.log('[AppleSignUp] Credential received:', JSON.stringify(credential, null, 2));

      if (credential.identityToken) {
        console.log('[AppleSignUp] Identity token found. Calling Supabase...');
        const { data, error } = await supabase.auth.signInWithIdToken({
          provider: 'apple',
          token: credential.identityToken,
        });

        if (error) {
          console.error('[AppleSignUp] Supabase error:', JSON.stringify(error, null, 2));
          throw error;
        }

        console.log('[AppleSignUp] Supabase sign-in successful. User data:', JSON.stringify(data.user, null, 2));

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
        console.error('[AppleSignUp] No identity token in credential.');
        Alert.alert('Apple Sign-In Error', 'Could not get authentication token from Apple.');
      }
    } catch (error) {
      if (error.code === 'ERR_REQUEST_CANCELED') {
        console.log('[AppleSignUp] User canceled the sign-in request.');
      } else {
        console.error('Apple sign in error (full):', JSON.stringify(error, null, 2));
        Alert.alert('Error', error.message || 'Apple sign in failed');
      }
    } finally {
      setSocialLoading(null);
    }
  };

  const handleSignUp = async () => {
    if (!username || !email || !password || !confirmPassword) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      await AsyncStorage.removeItem('onboardingCompleted');

      const { data, error } = await supabase.auth.signUp({
        email: email,
        password: password,
        options: {
          data: {
            username: username,
            display_name: username
          }
        }
      });

      if (error) {
        if (error.message.includes('already registered')) {
          Alert.alert('Account Exists', 'This email is already registered. Please sign in instead.');
          setLoading(false);
          return;
        }
        throw error;
      }

      if (data.user) {
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', data.user.id)
          .single();

        if (!existingProfile) {
          const { error: profileError } = await supabase
            .from('profiles')
            .insert({
              id: data.user.id,
              username: username.toLowerCase(),
              display_name: username,
              email: email.toLowerCase()
            });

          if (profileError && !profileError.message.includes('duplicate key')) {
            throw profileError;
          }
        }

        await Promise.all([
          AsyncStorage.removeItem('onboardingCompleted'),
          AsyncStorage.removeItem('hasSeenOnboarding')
        ]);
      }
    } catch (error) {
      console.error('Sign up error:', error);
      
      if (error.message.includes('duplicate key') || error.message.includes('unique constraint')) {
        Alert.alert(
          'Account Already Exists',
          'This account already exists. Please try signing in instead.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Go to Login', onPress: () => navigation.navigate('Login') }
          ]
        );
      } else {
        Alert.alert('Error', error.message);
      }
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
          <Text style={[styles.title, { color: textColor }]}>CREATE ACCOUNT</Text>

          {/* Social Sign-In Buttons */}
          <View style={styles.socialContainer}>
            {/* Apple Sign In */}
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

            {/* Google Sign In */}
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
            <Text style={[styles.dividerText, { color: secondaryTextColor }]}>or sign up with email</Text>
            <View style={[styles.dividerLine, { backgroundColor: isLightTheme ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.2)' }]} />
          </View>
          
          <TextInput
            style={[styles.input, { backgroundColor: inputBgColor, borderColor: inputBorderColor, color: textColor }]}
            placeholder="Username (Social Media Handle Recommend for Leaderboard)"
            placeholderTextColor={placeholderColor}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={14}
          />
          
          <TextInput
            style={[styles.input, { backgroundColor: inputBgColor, borderColor: inputBorderColor, color: textColor }]}
            placeholder="Email"
            placeholderTextColor={placeholderColor}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="emailAddress"
            autoComplete="email"
          />
          
          <View style={[styles.passwordContainer, { backgroundColor: inputBgColor, borderColor: inputBorderColor }]}>
            <TextInput
              style={[styles.passwordInput, { color: textColor }]}
              placeholder="Password"
              placeholderTextColor={placeholderColor}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              textContentType="oneTimeCode"
              autoComplete="off"
              autoCorrect={false}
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
          
          <View style={[styles.passwordContainer, { backgroundColor: inputBgColor, borderColor: inputBorderColor }]}>
            <TextInput
              style={[styles.passwordInput, { color: textColor }]}
              placeholder="Confirm Password"
              placeholderTextColor={placeholderColor}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showConfirmPassword}
              textContentType="oneTimeCode"
              autoComplete="off"
              autoCorrect={false}
            />
            <TouchableOpacity
              style={styles.eyeButton}
              onPress={() => setShowConfirmPassword(!showConfirmPassword)}
            >
              <FontAwesome5 
                name={showConfirmPassword ? 'eye-slash' : 'eye'} 
                size={18} 
                color={placeholderColor} 
              />
            </TouchableOpacity>
          </View>
          
          <TouchableOpacity 
            style={[styles.signUpButton, loading && styles.disabled, isLightTheme && { backgroundColor: '#333', borderColor: '#333' }]}
            onPress={handleSignUp}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={accentColor} />
            ) : (
              <Text style={styles.signUpButtonText}>SIGN UP</Text>
            )}
          </TouchableOpacity>

          {/* Login Link */}
          <View style={styles.loginContainer}>
            <Text style={[styles.loginPrompt, { color: secondaryTextColor }]}>Already have an account? </Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={[styles.loginLink, { color: accentColor }]}>Log In</Text>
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
    marginBottom: 20,
  },
  backText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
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
  signUpButton: {
    backgroundColor: '#333',
    borderColor: '#555',
    borderWidth: 1,
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginTop: 10,
  },
  signUpButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 1,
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
  loginContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  loginPrompt: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 14,
  },
  loginLink: {
    color: '#00d9ff',
    fontSize: 14,
    fontWeight: '600',
  },
});
