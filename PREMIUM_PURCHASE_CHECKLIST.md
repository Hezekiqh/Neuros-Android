# Premium Purchase Testing Checklist

## Pre-Testing Setup

### App Store Connect Configuration
- [ ] **Paid Apps Agreement** - Signed in App Store Connect (Agreements, Tax, and Banking)
- [ ] **Product IDs Created** - Verify in App Store Connect → In-App Purchases:
  - [ ] `com.neurostcg.premium.month` (Monthly subscription - $7.99)
  - [ ] `com.neurostcg.premium` (Lifetime purchase - $24.99)
- [ ] **Product Status** - Both products are "Ready to Submit" or "Approved"
- [ ] **Subscription Group** - Monthly subscription is in a subscription group
- [ ] **Bundle ID Match** - App bundle ID `com.hezekiah.phoenix` matches App Store Connect

### Sandbox Testing Setup
- [ ] **Sandbox Account Created** - App Store Connect → Users and Access → Sandbox Testers
- [ ] **Signed into Sandbox** - On test device: Settings → App Store → Sandbox Account
- [ ] **Signed OUT of Production** - Not signed into regular App Store account during testing

---

## Code Flow Verification

### 1. IAP Initialization (`nativeIAP.js`)
- [ ] `initializeIAP()` logs `✅ [NativeIAP] Connection established`
- [ ] `fetchProductsInternal()` logs products with prices
- [ ] No `⚠️ No products returned from store!` warning

### 2. Products Loading
- [ ] PaywallScreen shows correct prices (not fallback $7.99/$24.99)
- [ ] `getMonthlyPrice()` returns actual App Store price
- [ ] `getLifetimePrice()` returns actual App Store price

### 3. Purchase Flow (`purchaseProduct()`)
- [ ] Logs `💸 [NativeIAP] Purchasing: {productId}`
- [ ] Logs `🔄 [NativeIAP] Purchase request: {...}`
- [ ] Apple payment sheet appears
- [ ] After payment: `✅ [NativeIAP] Purchase successful`
- [ ] `finishTransaction()` is called (critical!)

### 4. Database Update
- [ ] `updatePremiumStatus(true, premiumType)` is called
- [ ] Supabase `profiles` table updated with:
  - [ ] `is_premium = true`
  - [ ] `premium_type = 'monthly'` or `'lifetime'`
  - [ ] `premium_expires_at` set (for monthly)

### 5. UI Update
- [ ] Premium features unlock immediately
- [ ] Fire icon (daily card drop) behavior changes for premium users
- [ ] Redeals/Reshuffles show premium amounts (3/1)

---

## Test Scenarios

### Scenario 1: Fresh Purchase (Monthly)
1. [ ] Open PaywallScreen from flame icon
2. [ ] Select "Monthly" plan
3. [ ] Tap purchase button
4. [ ] Apple payment sheet appears
5. [ ] Confirm with Sandbox account
6. [ ] Success alert shown
7. [ ] Premium status reflected in app
8. [ ] Database shows `is_premium: true, premium_type: monthly`

### Scenario 2: Fresh Purchase (Lifetime)
1. [ ] Open PaywallScreen
2. [ ] Select "Lifetime" plan (should be pre-selected)
3. [ ] Tap "Get Lifetime Access"
4. [ ] Apple payment sheet appears
5. [ ] Confirm purchase
6. [ ] Success alert shown
7. [ ] Premium status active
8. [ ] Database shows `is_premium: true, premium_type: lifetime`

### Scenario 3: Restore Purchases
1. [ ] Delete and reinstall app (or sign out/in)
2. [ ] Open PaywallScreen
3. [ ] Tap "Restore Purchases"
4. [ ] Previous purchase detected
5. [ ] Premium status restored
6. [ ] Database updated

### Scenario 4: User Cancellation
1. [ ] Start purchase flow
2. [ ] Cancel on Apple payment sheet
3. [ ] No error shown to user
4. [ ] App returns to PaywallScreen gracefully
5. [ ] No database changes

### Scenario 5: Purchase from Onboarding
1. [ ] Go through onboarding to premium slide
2. [ ] Tap Monthly or Lifetime button
3. [ ] Purchase completes successfully
4. [ ] Onboarding continues/completes
5. [ ] User enters app with premium active

---

## Error Handling Verification

### Expected Error Logs to Check
```
❌ [NativeIAP] Error initializing: {error}
❌ [NativeIAP] Error fetching products: {error}
❌ [NativeIAP] Purchase error: {error}
❌ [NativeIAP] Error code: {code}
❌ [NativeIAP] Restore error: {error}
```

### Common Issues & Solutions

| Issue | Log Indicator | Solution |
|-------|---------------|----------|
| Products not loading | `⚠️ No products returned` | Check App Store Connect product status |
| Connection failed | `Error initializing` | Verify Paid Apps agreement signed |
| Purchase fails | `Purchase error: E_UNKNOWN` | Check Sandbox account setup |
| Transaction not finishing | No `finishTransaction` log | Ensure `finishTransaction()` is called |

---

## Console Commands for Testing

### View Logs on Device (Xcode)
```bash
# In Xcode: Window → Devices and Simulators → Open Console
# Filter by: [NativeIAP]
```

### View Logs via Terminal
```bash
# Stream device logs
xcrun devicectl device info
xcrun simctl spawn booted log stream --predicate 'processImagePath contains "Phoenix"' | grep -E "\[NativeIAP\]|purchase|Premium"
```

### Check Supabase Database
```sql
-- Check user's premium status
SELECT id, username, is_premium, premium_type, premium_expires_at 
FROM profiles 
WHERE id = 'USER_UUID';
```

---

## Files Involved in Purchase Flow

| File | Purpose |
|------|---------|
| `/utils/nativeIAP.js` | Core IAP logic (StoreKit2) |
| `/hooks/useNativeIAP.js` | React hook wrapper |
| `/components/Premium/PaywallScreen.js` | Main purchase UI |
| `/components/Screens/Auth/OnboardingScreen.js` | Onboarding purchase |
| `/components/UserContext.js` | `updatePremiumStatus()` |

---

## Final Pre-Submission Checklist

- [ ] All test scenarios pass in Sandbox
- [ ] No "Purchase Failed" errors during testing
- [ ] Restore purchases works correctly
- [ ] Database updates properly on purchase
- [ ] UI reflects premium status immediately
- [ ] Legal links (Privacy Policy, Terms of Use) work
- [ ] Subscription auto-renewal text displayed for monthly
- [ ] "One-time purchase" text displayed for lifetime

---

## Notes

**Product IDs:**
- Monthly: `com.neurostcg.premium.month`
- Lifetime: `com.neurostcg.premium`

**react-native-iap Version:** v14 (NitroIap/StoreKit2)

**Key Functions:**
- `initConnection()` - Establish StoreKit connection
- `getProducts()` / `getSubscriptions()` - Fetch product info
- `requestPurchase()` - Initiate purchase
- `finishTransaction()` - Complete transaction (CRITICAL)
- `getAvailablePurchases()` - Restore purchases
