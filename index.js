console.log('📦 index.js starting...');

// Global error handler to catch the exact source
const originalError = console.error;
console.error = (...args) => {
  if (args[0]?.includes?.('theme') || JSON.stringify(args).includes('theme')) {
    console.log('🔴 THEME ERROR CAUGHT! Stack:', new Error().stack);
  }
  originalError.apply(console, args);
};

// Catch unhandled errors
ErrorUtils.setGlobalHandler((error, isFatal) => {
  console.log('🔴 GLOBAL ERROR:', error.message);
  console.log('🔴 STACK:', error.stack);
});

import { registerRootComponent } from 'expo';
import 'react-native-gesture-handler';

console.log('📦 index.js importing App...');
import App from './App';
console.log('📦 index.js App imported successfully');

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
