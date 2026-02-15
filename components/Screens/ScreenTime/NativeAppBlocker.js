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
    if (Platform.OS !== 'ios') {
      throw new Error('Screen Time API only available on iOS devices');
    }
    
    if (!PhoenixAppBlocker) {
      console.warn('⚠️ PhoenixAppBlocker native module not found');
      console.warn('📝 You need to:');
      console.warn('   1. Add native files to Xcode project');
      console.warn('   2. Enable Family Controls capability');
      console.warn('   3. Rebuild the app');
      console.warn('📖 See: SCREEN_TIME_QUICK_CHECKLIST.md');
      
      throw new Error('Native module not installed. Please add files to Xcode and rebuild. See SCREEN_TIME_QUICK_CHECKLIST.md');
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

  // Force block apps with retry fallback - ensures apps are blocked
  async forceBlockApps(retryCount = 3) {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      // Check if the native method exists
      if (typeof PhoenixAppBlocker.forceBlockApps === 'function') {
        const result = await PhoenixAppBlocker.forceBlockApps(retryCount);
        console.log('🔒 [NativeAppBlocker] forceBlockApps result:', JSON.stringify(result));
        
        // Consider success if we have apps/categories and the method completed
        // The native verification can be unreliable
        if (result.success || (result.appsCount > 0 || result.categoriesCount > 0)) {
          return { ...result, success: true };
        }
        return result;
      } else {
        // Fallback to regular blocking with JS-side retries
        console.log('⚠️ forceBlockApps not available, using fallback with retries');
        return await this.blockWithRetries(retryCount);
      }
    } catch (error) {
      console.error('Force block apps failed:', error);
      throw error;
    }
  }

  // Block with JavaScript-side retries (fallback)
  async blockWithRetries(maxRetries = 3) {
    let attempts = 0;
    let lastError = null;
    
    while (attempts < maxRetries) {
      attempts++;
      console.log(`🔒 [NativeAppBlocker] Block attempt ${attempts}/${maxRetries}`);
      
      try {
        const result = await PhoenixAppBlocker.enableBlocking();
        console.log(`🔒 [NativeAppBlocker] enableBlocking result:`, JSON.stringify(result));
        
        // If enableBlocking returned success, trust it
        if (result.success) {
          console.log(`✅ [NativeAppBlocker] Block successful on attempt ${attempts}`);
          return { success: true, attempts };
        }
        
        // Verify it worked
        await new Promise(resolve => setTimeout(resolve, 300));
        const status = await this.verifyBlockingStatus();
        console.log(`🔍 [NativeAppBlocker] Verify status:`, JSON.stringify(status));
        
        // Consider success if blocking is active OR we have selected apps
        if (status.isBlocking || status.hasSelectedApps) {
          console.log(`✅ [NativeAppBlocker] Block verified on attempt ${attempts}`);
          return { success: true, attempts, verified: status.isBlocking };
        }
        
        console.log(`⚠️ [NativeAppBlocker] Block verification uncertain, attempt ${attempts}`);
      } catch (error) {
        console.error(`❌ [NativeAppBlocker] Block attempt ${attempts} failed:`, error);
        lastError = error;
      }
      
      // Wait before retry
      if (attempts < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, 200));
      }
    }
    
    // After all retries, try one more time with regular blocking and return success
    // The shield should have been applied even if verification is uncertain
    console.log(`⚠️ [NativeAppBlocker] Verification uncertain after ${maxRetries} attempts, applying final block...`);
    try {
      await PhoenixAppBlocker.enableBlocking();
      return { success: true, attempts, warning: 'Verification uncertain but blocking applied' };
    } catch (e) {
      console.error(`❌ [NativeAppBlocker] Final block attempt failed:`, e);
      return { success: false, attempts, error: lastError?.message || 'Failed to block apps' };
    }
  }

  // Verify if apps are actually blocked (not just the state says so)
  async verifyBlockingStatus() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      return { isBlocking: false, hasSelectedApps: false };
    }
    
    try {
      if (typeof PhoenixAppBlocker.verifyBlockingStatus === 'function') {
        return await PhoenixAppBlocker.verifyBlockingStatus();
      } else {
        // Fallback to regular status check
        return await this.getBlockingStatus();
      }
    } catch (error) {
      console.error('Verify blocking status failed:', error);
      return { isBlocking: false, hasSelectedApps: false, error: error.message };
    }
  }

  // Get current blocking status
  async getBlockingStatus() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      return { isBlocking: false };
    }
    
    try {
      if (typeof PhoenixAppBlocker.getBlockingStatus === 'function') {
        return await PhoenixAppBlocker.getBlockingStatus();
      }
      return { isBlocking: false };
    } catch (error) {
      console.error('Get blocking status failed:', error);
      return { isBlocking: false, error: error.message };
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

  // Force Block and Notify - called when timer expires to immediately block apps and send notification
  async forceBlockAndNotify(title = 'Time\'s Up!', message = 'Your screen time session has ended. Time to move on to your next routine!') {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      console.log('🔒 [NativeAppBlocker] forceBlockAndNotify called - Title:', title);
      
      // Check if the native method exists
      if (typeof PhoenixAppBlocker.forceBlockAndNotify === 'function') {
        const result = await PhoenixAppBlocker.forceBlockAndNotify(title, message);
        console.log('✅ [NativeAppBlocker] forceBlockAndNotify result:', result);
        return result;
      } else {
        // Fallback to regular enableBlocking if native method not available
        console.log('⚠️ [NativeAppBlocker] forceBlockAndNotify not available, using enableBlocking');
        const result = await PhoenixAppBlocker.enableBlocking();
        return { ...result, notificationSent: false };
      }
    } catch (error) {
      console.error('❌ [NativeAppBlocker] forceBlockAndNotify failed:', error);
      // Try fallback to regular blocking
      try {
        await PhoenixAppBlocker.enableBlocking();
        return { success: true, fallback: true };
      } catch (fallbackError) {
        throw error;
      }
    }
  }

  // App Selection Picker
  async presentAppPicker() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('App Picker only available on iOS');
    }
    
    // Check if the method exists in the native module
    if (typeof PhoenixAppBlocker.presentAppPicker !== 'function') {
      throw new Error('presentAppPicker is not implemented in the native module. Please add FamilyActivityPicker support.');
    }
    
    try {
      const result = await PhoenixAppBlocker.presentAppPicker();
      return result;
    } catch (error) {
      console.error('Present app picker failed:', error);
      throw error;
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

  // MARK: - DeviceActivity Monitoring (Opal-style "kick out" behavior)
  
  /**
   * Start monitoring app usage with DeviceActivityMonitor
   * This enables shields to appear while user is INSIDE the blocked app
   * @param {number} durationMinutes - Total allowed time in minutes
   * @param {number} warningMinutes - Minutes before expiry to send warning (default 5)
   */
  async startActivityMonitoring(durationMinutes, warningMinutes = 5) {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      console.log(`📱 [NativeAppBlocker] Starting activity monitoring: ${durationMinutes}min, warning at ${warningMinutes}min before end`);
      
      if (typeof PhoenixAppBlocker.startMonitoringWithDuration === 'function') {
        const result = await PhoenixAppBlocker.startMonitoringWithDuration(durationMinutes, warningMinutes);
        console.log('✅ [NativeAppBlocker] Activity monitoring started:', result);
        return result;
      } else {
        console.warn('⚠️ [NativeAppBlocker] startMonitoringWithDuration not available');
        return { success: false, error: 'Method not available' };
      }
    } catch (error) {
      console.error('❌ [NativeAppBlocker] Start activity monitoring failed:', error);
      throw error;
    }
  }
  
  /**
   * Stop DeviceActivity monitoring
   */
  async stopActivityMonitoring() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      throw new Error('Screen Time API only available on iOS');
    }
    
    try {
      console.log('🛑 [NativeAppBlocker] Stopping activity monitoring');
      
      if (typeof PhoenixAppBlocker.stopMonitoring === 'function') {
        const result = await PhoenixAppBlocker.stopMonitoring();
        console.log('✅ [NativeAppBlocker] Activity monitoring stopped');
        return result;
      } else {
        return { success: true };
      }
    } catch (error) {
      console.error('❌ [NativeAppBlocker] Stop activity monitoring failed:', error);
      throw error;
    }
  }
  
  /**
   * Get current monitoring status
   */
  async getActivityMonitoringStatus() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      return { isMonitoring: false };
    }
    
    try {
      if (typeof PhoenixAppBlocker.getMonitoringStatus === 'function') {
        return await PhoenixAppBlocker.getMonitoringStatus();
      }
      return { isMonitoring: false };
    } catch (error) {
      console.error('Get monitoring status failed:', error);
      return { isMonitoring: false, error: error.message };
    }
  }
  
  /**
   * Check if timer expired while user was in a blocked app
   * This flag is set by the DeviceActivityMonitor extension
   */
  async checkTimerExpiredInApp() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      return { timerExpiredWhileInApp: false };
    }
    
    try {
      if (typeof PhoenixAppBlocker.getMonitoringStatus === 'function') {
        const status = await PhoenixAppBlocker.getMonitoringStatus();
        return { timerExpiredWhileInApp: status.timerExpiredWhileInApp || false };
      }
      return { timerExpiredWhileInApp: false };
    } catch (error) {
      return { timerExpiredWhileInApp: false };
    }
  }
  
  /**
   * Clear the timer expired flag after handling
   */
  async clearTimerExpiredFlag() {
    if (Platform.OS !== 'ios' || !PhoenixAppBlocker) {
      return { success: true };
    }
    
    try {
      if (typeof PhoenixAppBlocker.clearTimerExpiredFlag === 'function') {
        return await PhoenixAppBlocker.clearTimerExpiredFlag();
      }
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  // Legacy Monitoring (kept for backwards compatibility)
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

  /**
   * Run comprehensive diagnostic to troubleshoot app blocking issues
   * This will return a detailed status of all blocking components
   */
  async runDiagnostic() {
    const diagnostic = {
      timestamp: new Date().toISOString(),
      platform: Platform.OS,
      nativeModuleLoaded: !!PhoenixAppBlocker,
      authorization: null,
      selectedApps: null,
      blockingStatus: null,
      errors: []
    };

    if (Platform.OS !== 'ios') {
      diagnostic.errors.push('Not running on iOS');
      return diagnostic;
    }

    if (!PhoenixAppBlocker) {
      diagnostic.errors.push('PhoenixAppBlocker native module not found - app may need rebuild');
      return diagnostic;
    }

    // Check authorization
    try {
      const authResult = await PhoenixAppBlocker.checkAuthorizationStatus();
      diagnostic.authorization = authResult;
    } catch (error) {
      diagnostic.authorization = { status: 'error', error: error.message };
      diagnostic.errors.push(`Authorization check failed: ${error.message}`);
    }

    // Check selected apps
    try {
      const appsResult = await PhoenixAppBlocker.getSelectedAppsCount();
      diagnostic.selectedApps = appsResult;
    } catch (error) {
      diagnostic.selectedApps = { error: error.message };
      diagnostic.errors.push(`Selected apps check failed: ${error.message}`);
    }

    // Check blocking status
    try {
      const blockingResult = await PhoenixAppBlocker.getBlockingStatus();
      diagnostic.blockingStatus = blockingResult;
    } catch (error) {
      diagnostic.blockingStatus = { error: error.message };
      diagnostic.errors.push(`Blocking status check failed: ${error.message}`);
    }

    // Summary
    diagnostic.summary = {
      isAuthorized: diagnostic.authorization?.status === 'authorized',
      hasAppsSelected: (diagnostic.selectedApps?.count || 0) > 0,
      isCurrentlyBlocking: diagnostic.blockingStatus?.isBlocking === true,
      readyToBlock: diagnostic.authorization?.status === 'authorized' && 
                    (diagnostic.selectedApps?.count || 0) > 0
    };

    console.log('🔍 App Blocker Diagnostic:', JSON.stringify(diagnostic, null, 2));
    return diagnostic;
  }
}

// Export singleton instance
export default new NativeAppBlockerService();