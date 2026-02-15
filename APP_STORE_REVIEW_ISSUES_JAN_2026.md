# App Store Review Issues - January 7, 2026

## Submission Details
- **Submission ID**: 8727d073-cf66-4e15-aaae-e90741198668
- **Review Date**: January 07, 2026
- **Review Device**: iPad Air 11-inch (M3)
- **OS Version**: iPadOS 26.2
- **Version Reviewed**: 1.0

---

## Issue #1: Guideline 3.1.2 - Subscriptions (Missing Required Information)

### Problem
The submission is missing required information for apps offering auto-renewable subscriptions.

### Missing from App Binary:
- [x] Functional link to **Terms of Use (EULA)** ✅ FIXED
- [x] Functional link to **Privacy Policy** ✅ FIXED

### Missing from App Metadata:
- [ ] Functional link to **Terms of Use (EULA)** in App Description OR custom EULA in App Store Connect

### Required Information for Auto-Renewable Subscriptions (in binary):
1. ✅ Title of auto-renewing subscription
2. ✅ Length of subscription
3. ✅ Price of subscription
4. ✅ Functional link to Privacy Policy - ADDED
5. ✅ Functional link to Terms of Use (EULA) - ADDED

### Action Items:
1. ✅ **Add Privacy Policy link in the app** - Added to PaywallScreen.js and OnboardingScreen.js
2. ✅ **Add Terms of Use (EULA) link in the app** - Added to PaywallScreen.js and OnboardingScreen.js
3. [ ] **Add Privacy Policy URL in App Store Connect** (Privacy Policy field)
4. [ ] **Add Terms of Use** - Either:
   - Add link in App Description, OR
   - Add custom EULA in App Store Connect EULA field

### Implementation Notes:
```
✅ COMPLETED - Links added in app:
- PaywallScreen.js - Premium subscription paywall
- OnboardingScreen.js - Premium slide during onboarding

URLs configured in constants/legal.js:
- Privacy Policy: https://neuros-support-hub-df8c065d.base44.app/privacy ✅ LIVE
- Terms of Use: https://neuros-support-hub-df8c065d.base44.app/terms ✅ LIVE
```

---

## Issue #2: Guideline 2.1 - In-App Purchase Bug

### Problem
An error occurs when attempting to access in-app purchases during review.

### Review Environment:
- **Device**: iPad Air 11-inch (M3)
- **OS**: iPadOS 26.2

### Resolution: Switched to Native StoreKit ✅
Replaced RevenueCat with Apple's native `react-native-iap` library for direct App Store communication.

### Changes Made:
1. ✅ Installed `react-native-iap` package
2. ✅ Created `utils/nativeIAP.js` - Native StoreKit implementation
3. ✅ Created `hooks/useNativeIAP.js` - React hook for IAP
4. ✅ Updated `PaywallScreen.js` - Uses native IAP
5. ✅ Updated `OnboardingScreen.js` - Uses native IAP
6. ✅ Updated `ScreenTimeScreen.js` - Uses native IAP
7. ✅ Updated `CommunityHub.js` - Uses native IAP
8. ✅ Updated `PremiumFeatureGate.js` - Uses native IAP
9. ✅ Updated `UserContext.js` - Uses native IAP for sync
10. ✅ Updated `App.js` - Initializes native IAP
11. ✅ Ran `pod install` for iOS

### Product IDs (verify in App Store Connect):
```javascript
PRODUCT_IDS = {
  MONTHLY: 'com.neurostcg.premium.month',  // Auto-renewable subscription
  LIFETIME: 'com.neurostcg.premium',       // Non-consumable (lifetime)
}
```

### Action Items:
1. [ ] Verify product IDs match App Store Connect exactly
2. [ ] Verify **Paid Apps Agreement** is signed
3. [ ] Test IAP on real device with sandbox account
4. [ ] Rebuild and test on iPad specifically

---

## Resources

### Apple Documentation:
- [Apple Developer Program License Agreement - Schedule 2](https://developer.apple.com/programs/terms/)
- [In-App Purchase Configuration](https://developer.apple.com/in-app-purchase/)
- [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)

### Support Options:
- Reply to the review message in App Store Connect
- [Apple Developer Forums](https://developer.apple.com/forums/)
- Contact Us module in App Store Connect

---

## Resolution Checklist

### Before Resubmission:
- [x] Privacy Policy link added to app binary
- [x] Terms of Use link added to app binary
- [ ] Privacy Policy URL added in App Store Connect
- [ ] Terms of Use added (App Description or EULA field)
- [ ] IAP tested successfully on iPad in sandbox
- [ ] Paid Apps Agreement verified/signed
- [ ] All IAP products configured correctly

### Testing Before Resubmission:
- [ ] Test full purchase flow on iPhone
- [ ] Test full purchase flow on iPad
- [ ] Verify links open correctly
- [ ] Test in sandbox environment
- [ ] Test restore purchases functionality

---

## Notes

*Add any additional notes, findings, or implementation details here*

---

**Last Updated**: January 7, 2026
**Status**: 🔴 Needs Resolution
