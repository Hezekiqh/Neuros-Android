// constants/legal.js
// Centralized legal URLs for App Store compliance
// Update these URLs with your actual Privacy Policy and Terms of Use pages

export const LEGAL_URLS = {
  // Privacy Policy URL - Required for apps with subscriptions
  // Must be a functional URL that displays your privacy policy
  PRIVACY_POLICY: 'https://neuros-support-hub-df8c065d.base44.app/privacy',
  
  // Terms of Use / EULA URL - Required for apps with subscriptions
  // Must be a functional URL that displays your terms of service
  TERMS_OF_USE: 'https://neuros-support-hub-df8c065d.base44.app/terms',
  
  // End User License Agreement (EULA) URL
  EULA: 'https://neuros-support-hub-df8c065d.base44.app/EULA',
  
  // Support URL (optional but recommended)
  SUPPORT: 'https://neuros-support-hub-df8c065d.base44.app',
};

// App Store Review Requirements (3.1.2):
// - Privacy Policy must include how user data is collected, used, and shared
// - Terms of Use must include subscription terms, auto-renewal information, 
//   and cancellation policy
// - Both links must be accessible from within the app where subscriptions are offered
// - Both links must also be provided in App Store Connect metadata
