# App Store Resubmission Checklist - January 2026

## Rejection Summary
- **Submission ID**: 8727d073-cf66-4e15-aaae-e90741198668
- **Review Date**: January 7, 2026
- **Review Device**: iPad Air 11-inch (M3), iPadOS 26.2
- **Version**: 1.0.0 (55)

---

## 📋 CHECKLIST

### Guideline 3.1.2 - Subscriptions (Required Information)

#### ✅ IN-APP (Code) - DONE
| Requirement | Status | Location |
|-------------|--------|----------|
| Privacy Policy link | ✅ DONE | `PaywallScreen.js`, `OnboardingScreen.js` |
| Terms of Use link | ✅ DONE | `PaywallScreen.js`, `OnboardingScreen.js` |
| Subscription title | ✅ DONE | PaywallScreen.js |
| Subscription length | ✅ DONE | PaywallScreen.js |
| Subscription price | ✅ DONE | PaywallScreen.js |
| Auto-renewal disclosure | ✅ DONE | PaywallScreen.js (legal text) |

**URLs configured in `constants/legal.js`:**
- Privacy Policy: `https://neuros-support-hub-df8c065d.base44.app/privacy`
- Terms of Use: `https://neuros-support-hub-df8c065d.base44.app/terms`

#### ⏳ APP STORE CONNECT (Metadata) - NEEDS ACTION
| Requirement | Status | Action |
|-------------|--------|--------|
| Privacy Policy URL | ⏳ TODO | Add URL in App Store Connect → App Information → Privacy Policy |
| Terms of Use / EULA | ⏳ TODO | Either add link in App Description OR add custom EULA |

---

### Guideline 2.1 - In-App Purchase Bug

#### ✅ CODE CHANGES - DONE
| Task | Status | Notes |
|------|--------|-------|
| Updated to `react-native-iap` v14 API | ✅ DONE | Uses NitroIap/StoreKit2 |
| Updated `utils/nativeIAP.js` | ✅ DONE | New v14 imports and methods |
| Fixed `requestSubscription` error | ✅ DONE | Was causing iPad crash |

#### ✅ XCODE BUILD FIXES - DONE
| Task | Status | Notes |
|------|--------|-------|
| Fixed CocoaPods module maps | ✅ DONE | `rm -rf ios/Pods ios/Podfile.lock && pod install --repo-update` |
| Cleared DerivedData | ✅ DONE | `rm -rf ~/Library/Developer/Xcode/DerivedData/Neuros-*` |
| Fixed missing schemes | ✅ DONE | Manage Schemes → Autocreate Schemes |
| Open .xcworkspace | ✅ DONE | Not .xcodeproj |

#### ✅ SANDBOX TESTING SETUP - DONE
| Task | Status | Notes |
|------|--------|-------|
| Sandbox test account created | ✅ DONE | App Store Connect → Users and Access → Sandbox |
| Signed into sandbox on device | ✅ DONE | Settings → Developer → Sandbox Apple Account |

#### ✅ APP STORE CONNECT - SUBSCRIPTION CONFIGURED
| Task | Status | Notes |
|------|--------|-------|
| Product ID configured | ✅ DONE | `com.neurostcg.premium.month` |
| Subscription localization added | ✅ DONE | "Premium Monthly" - $7.99/month |
| Pricing configured | ✅ DONE | $7.99/month |
| Subscription group localization fixed | ✅ DONE | Was showing "Rejected" |
| Submitted for review | ⏳ WAITING | Status: "Waiting for Review" |

**Product IDs in code (`utils/nativeIAP.js`):**
```javascript
PRODUCT_IDS = {
  MONTHLY: 'com.neurostcg.premium.month',  // Auto-renewable subscription
  LIFETIME: 'com.neurostcg.premium',       // Non-consumable
}
```

---

## 🔑 KEY INFO FOR TESTING

### Subscription Should Work in Sandbox
- ✅ Subscriptions can be tested in sandbox **even while "Waiting for Review"**
- ✅ App is building and running on physical device
- ✅ Sandbox account is configured

### If Purchases Fail with "Subscription not found"
- The app needs to **refresh products** before purchasing
- Call `fetchProducts()` before attempting purchase
- Check console logs for `[NativeIAP]` messages

---

## 🚀 REMAINING ACTION STEPS

### Step 1: App Store Connect - Privacy Policy (5 min)
1. Go to [App Store Connect](https://appstoreconnect.apple.com)
2. My Apps → **NeurosTCG** → App Information
3. Scroll to **Privacy Policy URL** field
4. Enter: `https://neuros-support-hub-df8c065d.base44.app/privacy`
5. Save

### Step 2: App Store Connect - Terms of Use (5 min)
Add to App Description:
```
Terms of Use: https://neuros-support-hub-df8c065d.base44.app/terms
Privacy Policy: https://neuros-support-hub-df8c065d.base44.app/privacy
```

### Step 3: Test IAP on Device
1. Run app on physical iPhone/iPad with sandbox account
2. Navigate to paywall
3. Attempt purchase of `com.neurostcg.premium.month`
4. Verify purchase completes without errors

### Step 4: Rebuild & Resubmit
1. Increment build number in `app.json`
2. Build: `eas build --platform ios`
3. Submit: `eas submit --platform ios`

---

## ✅ COMPLETION CHECKLIST

Before resubmitting, confirm ALL items are checked:

- [ ] Privacy Policy URL added in App Store Connect metadata
- [ ] Terms of Use link in App Description
- [x] Xcode build issues fixed
- [x] Sandbox testing configured
- [x] Subscription metadata complete
- [x] react-native-iap v14 API updated
- [ ] Tested IAP on physical device without errors
- [ ] New build uploaded with incremented build number

---

## 📝 Build Notes

**To rebuild after changes:**
```bash
# Clean and reinstall pods
cd /Users/hezekiahhopkins/Phoenix/ios
rm -rf Pods Podfile.lock
pod install --repo-update
cd ..

# Run on device
npx expo run:ios --device
```

**Clear DerivedData if needed:**
```bash
rm -rf ~/Library/Developer/Xcode/DerivedData/Neuros-*
```

---

*Last updated: January 18, 2026*
