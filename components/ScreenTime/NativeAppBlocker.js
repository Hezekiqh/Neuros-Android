// components/Screens/ScreenTime/NativeAppBlocker.js
import { NativeModules, NativeEventEmitter, Platform } from 'react-native';

const { PhoenixAppBlocker } = NativeModules;

class NativeAppBlockerService {
  constructor() {
    if (Platform.OS === 'ios' && PhoenixAppBlocker) {
      this.eventEmitter = new NativeEventEmitter(PhoenixAppBlocker);
      this.listeners = [];
    }
  }

  // Authorization Methods
  async requestAuthorization() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      const result = await PhoenixAppBlocker.requestAuthorization();
      return result;
    } catch (error) {
      console.error('Authorization request failed:', error);
      throw error;
    }
  }

  async checkAuthorizationStatus() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      return { status: 'unavailable', authorized: false };
    }
    
    try {
      const result = await PhoenixAppBlocker.checkAuthorizationStatus();
      return result;
    } catch (error) {
      console.error('Check authorization failed:', error);
      return { status: 'error', authorized: false };
    }
  }

  // Blocking Methods
  async blockAllApps() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      const result = await PhoenixAppBlocker.enableBlocking();
      return result;
    } catch (error) {
      console.error('Block all apps failed:', error);
      throw error;
    }
  }

  async blockSelectedApps() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      const result = await PhoenixAppBlocker.enableBlocking();
      return result;
    } catch (error) {
      console.error('Block selected apps failed:', error);
      throw error;
    }
  }

  async blockSpecificApps(appTokens) {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      // This method uses enableBlocking which blocks the selected apps
      const result = await PhoenixAppBlocker.enableBlocking();
      return result;
    } catch (error) {
      console.error('Block specific apps failed:', error);
      throw error;
    }
  }

  async unblockAllApps() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      const result = await PhoenixAppBlocker.disableBlocking();
      return result;
    } catch (error) {
      console.error('Unblock all apps failed:', error);
      throw error;
    }
  }

  async setBlockingEnabled(enabled) {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      const result = enabled
        ? await PhoenixAppBlocker.enableBlocking()
        : await PhoenixAppBlocker.disableBlocking();
      return result;
    } catch (error) {
      console.error('Set blocking enabled failed:', error);
      throw error;
    }
  }

  // Direct access to native methods (aliases for clarity)
  async lockApps() {
    return this.blockAllApps();
  }

  async unlockApps() {
    return this.unblockAllApps();
  }

  async unlockTemporarily(minutes) {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      const result = await PhoenixAppBlocker.unlockAppsTemporarily(minutes);
      return result;
    } catch (error) {
      console.error('Unlock temporarily failed:', error);
      throw error;
    }
  }

  async getStatus() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      return {
        isAuthorized: false,
        isBlocking: false,
        selectedApps: 0,
        selectedCategories: 0,
        selectedWebDomains: 0,
        authorizationStatus: 'unavailable'
      };
    }
    
    try {
      // Get authorization status and blocking status separately
      const authStatus = await PhoenixAppBlocker.checkAuthorizationStatus();
      const blockingStatus = await PhoenixAppBlocker.getBlockingStatus();
      const selectedCount = await PhoenixAppBlocker.getSelectedAppsCount();
      
      return {
        isAuthorized: authStatus === 'approved',
        isBlocking: blockingStatus?.isBlocking ?? false,
        selectedApps: selectedCount?.apps ?? 0,
        selectedCategories: selectedCount?.categories ?? 0,
        selectedWebDomains: 0,
        authorizationStatus: authStatus
      };
    } catch (error) {
      console.error('Get status failed:', error);
      throw error;
    }
  }

  async isAvailableAsync() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      return {
        available: false,
        platform: Platform.OS,
        requiresPhysicalDevice: true,
        minimumVersion: '16.0'
      };
    }
    
    try {
      // Check if module is available by checking authorization status
      const authStatus = await PhoenixAppBlocker.checkAuthorizationStatus();
      return {
        available: authStatus !== 'unsupported',
        platform: Platform.OS,
        requiresPhysicalDevice: true,
        minimumVersion: '16.0',
        authorizationStatus: authStatus
      };
    } catch (error) {
      console.error('Is available check failed:', error);
      return { available: false };
    }
  }

  // App Selection Picker
  async presentAppPicker() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('App Picker only available on iOS');
    }
    
    try {
      const result = await PhoenixAppBlocker.presentAppPicker();
      return result;
    } catch (error) {
      console.error('Present app picker failed:', error);
      throw error;
    }
  }

  // Get selected apps count
  async getSelectedAppsCount() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      return { selectedApps: 0, selectedCategories: 0, totalSelected: 0 };
    }
    
    try {
      const result = await PhoenixAppBlocker.getSelectedAppsCount();
      return result;
    } catch (error) {
      console.error('Get selected apps count failed:', error);
      return { selectedApps: 0, selectedCategories: 0, totalSelected: 0 };
    }
  }

  // Event Listeners
  addBlockingStatusListener(callback) {
    if (Platform.OS !== 'ios' || !this.eventEmitter) {
      return null;
    }
    
    const listener = this.eventEmitter.addListener(
      'onBlockingStatusChanged',
      callback
    );
    
    this.listeners.push(listener);
    return listener;
  }

  addAppBlockedListener(callback) {
    if (Platform.OS !== 'ios' || !this.eventEmitter) {
      return null;
    }
    
    const listener = this.eventEmitter.addListener(
      'onAppBlocked',
      callback
    );
    
    this.listeners.push(listener);
    return listener;
  }

  removeAllListeners() {
    this.listeners.forEach(listener => {
      if (listener && listener.remove) {
        listener.remove();
      }
    });
    this.listeners = [];
  }

  // Monitoring
  async startMonitoring() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      const result = await PhoenixAppBlocker.startMonitoring();
      return result;
    } catch (error) {
      console.error('Start monitoring failed:', error);
      throw error;
    }
  }

  async stopMonitoring() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      const result = await PhoenixAppBlocker.stopMonitoring();
      return result;
    } catch (error) {
      console.error('Stop monitoring failed:', error);
      throw error;
    }
  }

  // Helper Methods
  isAvailable() {
    return Platform.OS === 'ios' && !!PhoenixAppBlocker;
  }

  getPlatformInfo() {
    return {
      platform: Platform.OS,
      available: this.isAvailable(),
      blockerModule: !!PhoenixAppBlocker,
      pickerModule: !!PhoenixAppBlocker // presentAppPicker is part of PhoenixAppBlocker
    };
  }
}

// Export singleton instance
export default new NativeAppBlockerService();
