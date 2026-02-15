// utils/nativeIAP.js
// Native Apple StoreKit Integration using react-native-iap v14 (NitroIap)
// Direct communication with App Store - no third-party middleware
// Updated for react-native-iap v14+ which uses StoreKit2

import { Platform, Alert } from 'react-native';
import {
  initConnection,
  endConnection,
  fetchProducts,
  requestPurchase,
  finishTransaction,
  getAvailablePurchases,
  purchaseUpdatedListener,
  purchaseErrorListener,
  getPendingTransactionsIOS,
  clearTransactionIOS,
} from 'react-native-iap';

// ============================================================================
// CONFIGURATION - UPDATE THESE TO MATCH APP STORE CONNECT
// ============================================================================

// Product IDs - MUST match exactly with App Store Connect
// App Bundle ID: com.hezekiah.phoenix
export const PRODUCT_IDS = {
  MONTHLY: 'com.neurostcg.premium.month',      // Auto-renewable subscription
  LIFETIME: 'com.neurostcg.premium',           // Non-consumable (lifetime)
};

// All product IDs as array (for fetching)
const ALL_PRODUCT_IDS = [
  PRODUCT_IDS.MONTHLY,
  PRODUCT_IDS.LIFETIME,
];

// Subscription SKUs (for iOS subscription-specific methods)
const SUBSCRIPTION_SKUS = [PRODUCT_IDS.MONTHLY];
const NON_CONSUMABLE_SKUS = [PRODUCT_IDS.LIFETIME];

// ============================================================================
// STATE
// ============================================================================

let isInitialized = false;
let products = [];
let subscriptions = [];
let purchaseUpdateSubscription = null;
let purchaseErrorSubscription = null;

// When true, purchaseProduct() has its own temporary listeners active.
// The global setupPurchaseListeners should skip handling to avoid double-processing.
let purchaseInProgress = false;

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Get product ID from product object
 * react-native-iap v14 uses 'id' instead of 'productId'
 */
const getProductId = (product) => product?.productId || product?.id;

/**
 * Get product price display string
 * v14 may use different field names, and price may be a number not a string
 */
const getProductPrice = (product) => {
  if (!product) return 'N/A';
  // localizedPrice is a formatted string like "$7.99"
  if (product.localizedPrice && typeof product.localizedPrice === 'string') {
    return product.localizedPrice;
  }
  // price may be a raw number - format it as currency
  if (product.price != null) {
    const num = typeof product.price === 'string' ? parseFloat(product.price) : product.price;
    if (!isNaN(num)) {
      return `$${num.toFixed(2)}`;
    }
    return String(product.price);
  }
  return 'N/A';
};

// ============================================================================
// INITIALIZATION
// ============================================================================

/**
 * Initialize the IAP connection
 * Call this early in app lifecycle (e.g., App.js after auth)
 */
export const initializeIAP = async () => {
  console.log('🚀🚀🚀 [NativeIAP] ======== INITIALIZATION STARTED ========');
  console.log('🚀 [NativeIAP] Platform:', Platform.OS);
  console.log('🚀 [NativeIAP] isInitialized before:', isInitialized);
  
  try {
    if (isInitialized) {
      console.log('✅ [NativeIAP] Already initialized, skipping');
      return { success: true, alreadyInitialized: true };
    }

    console.log('🔄 [NativeIAP] Step 1: Calling initConnection()...');
    
    // v14 uses initConnection()
    const connectionResult = await initConnection();
    console.log('✅ [NativeIAP] Step 1 DONE - Connection result:', connectionResult);
    console.log('✅ [NativeIAP] Connection result type:', typeof connectionResult);

    isInitialized = true;
    console.log('🔄 [NativeIAP] Step 2: Calling fetchProductsInternal()...');

    // Fetch products
    const productsResult = await fetchProductsInternal();
    console.log('✅ [NativeIAP] Step 2 DONE - Products result:', JSON.stringify(productsResult, null, 2));

    console.log('🚀🚀🚀 [NativeIAP] ======== INITIALIZATION COMPLETE ========');
    console.log('🚀 [NativeIAP] Final state:');
    console.log('   - isInitialized:', isInitialized);
    console.log('   - subscriptions.length:', subscriptions.length);
    console.log('   - products.length:', products.length);
    
    return { 
      success: true, 
      productsLoaded: productsResult.all?.length || 0,
      subscriptions: subscriptions.length,
      products: products.length,
    };
  } catch (error) {
    console.log('❌❌❌ [NativeIAP] INITIALIZATION FAILED ❌❌❌');
    console.log('❌ [NativeIAP] Error name:', error.name);
    console.log('❌ [NativeIAP] Error message:', error.message);
    console.log('❌ [NativeIAP] Error code:', error.code);
    console.log('❌ [NativeIAP] Error stack:', error.stack);
    return { success: false, error: error.message };
  }
};

/**
 * Debug function - Call this to see IAP status on device via Alert
 */
export const debugIAPStatus = async () => {
  // Try to fetch fresh if not initialized
  if (!isInitialized || (subscriptions.length === 0 && products.length === 0)) {
    console.log('🔧 [NativeIAP] Debug - fetching fresh products...');
    try {
      const allFetched = await fetchProducts({ skus: ALL_PRODUCT_IDS });
      console.log('🔧 [NativeIAP] Debug fetch returned:', allFetched.length, 'products');
      allFetched.forEach((p, i) => {
        console.log(`  [${i}] id: "${getProductId(p)}"`);
      });
    } catch (e) {
      console.log('🔧 [NativeIAP] Debug fetch error:', e.message);
    }
  }

  const status = {
    initialized: isInitialized,
    subscriptionsCount: subscriptions.length,
    productsCount: products.length,
    subscriptionIds: subscriptions.map(s => getProductId(s)),
    productIds: products.map(p => getProductId(p)),
    expectedSubs: SUBSCRIPTION_SKUS,
    expectedProds: NON_CONSUMABLE_SKUS,
  };
  
  const message = `IAP Status:
• Initialized: ${status.initialized ? 'YES ✅' : 'NO ❌'}
• Subscriptions: ${status.subscriptionsCount}
• Products: ${status.productsCount}
${status.subscriptionIds.length > 0 ? '• Loaded Sub IDs:\n  ' + status.subscriptionIds.join('\n  ') : '• No subscriptions loaded'}
${status.productIds.length > 0 ? '• Loaded Prod IDs:\n  ' + status.productIds.join('\n  ') : '• No products loaded'}

Expected:
• Sub SKU: ${SUBSCRIPTION_SKUS.join(', ')}
• Prod SKU: ${NON_CONSUMABLE_SKUS.join(', ')}`;

  Alert.alert('🔧 IAP Debug', message);
  console.log('🔧 [NativeIAP] Debug status:', JSON.stringify(status, null, 2));
  
  return status;
};

/**
 * End IAP connection (call when app closes)
 */
export const endIAPConnection = async () => {
  try {
    if (purchaseUpdateSubscription) {
      purchaseUpdateSubscription.remove();
      purchaseUpdateSubscription = null;
    }
    if (purchaseErrorSubscription) {
      purchaseErrorSubscription.remove();
      purchaseErrorSubscription = null;
    }
    await endConnection();
    isInitialized = false;
    console.log('✅ [NativeIAP] Connection ended');
  } catch (error) {
    console.log('⚠️ [NativeIAP] Connection end note:', error.message);
  }
};

/**
 * Check if IAP is ready
 */
export const isIAPReady = () => isInitialized;

// ============================================================================
// PRODUCTS
// ============================================================================

/**
 * Fetch available products from App Store (internal)
 * v14 API: fetchProducts requires 'type' parameter:
 *   - type: 'subs' for subscriptions
 *   - type: 'in-app' for non-consumables (default)
 *   - type: 'all' for both
 */
const fetchProductsInternal = async () => {
  try {
    console.log('🔄 [NativeIAP] Fetching products...');
    console.log('🔄 [NativeIAP] Subscription SKUs:', SUBSCRIPTION_SKUS);
    console.log('🔄 [NativeIAP] Non-Consumable SKUs:', NON_CONSUMABLE_SKUS);

    // v14 API: Must fetch subscriptions and products separately OR use type: 'all'
    // Fetch BOTH types using type: 'all'
    console.log('🔄 [NativeIAP] Fetching with type: "all"...');
    const allFetchedProducts = await fetchProducts({ skus: ALL_PRODUCT_IDS, type: 'all' });
    
    console.log('✅ [NativeIAP] Products fetched (type=all):', allFetchedProducts.length);
    
    // If type: 'all' didn't work, try fetching separately
    if (allFetchedProducts.length < ALL_PRODUCT_IDS.length) {
      console.log('⚠️ [NativeIAP] Not all products returned, trying separate fetches...');
      
      // Fetch subscriptions separately
      try {
        console.log('🔄 [NativeIAP] Fetching subscriptions with type: "subs"...');
        const subProducts = await fetchProducts({ skus: SUBSCRIPTION_SKUS, type: 'subs' });
        console.log('✅ [NativeIAP] Subscription fetch returned:', subProducts.length);
        
        // Add any new products not already in allFetchedProducts
        subProducts.forEach(sp => {
          const spId = getProductId(sp);
          if (!allFetchedProducts.find(p => getProductId(p) === spId)) {
            allFetchedProducts.push(sp);
            console.log(`  ➕ Added subscription: ${spId}`);
          }
        });
      } catch (subError) {
        console.log('⚠️ [NativeIAP] Subscription fetch error:', subError.message);
      }
      
      // Fetch non-consumables separately if needed
      try {
        console.log('🔄 [NativeIAP] Fetching non-consumables with type: "in-app"...');
        const iapProducts = await fetchProducts({ skus: NON_CONSUMABLE_SKUS });
        console.log('✅ [NativeIAP] Non-consumable fetch returned:', iapProducts.length);
        
        iapProducts.forEach(ip => {
          const ipId = getProductId(ip);
          if (!allFetchedProducts.find(p => getProductId(p) === ipId)) {
            allFetchedProducts.push(ip);
            console.log(`  ➕ Added product: ${ipId}`);
          }
        });
      } catch (iapError) {
        console.log('⚠️ [NativeIAP] Non-consumable fetch error:', iapError.message);
      }
      
      console.log('✅ [NativeIAP] Total after separate fetches:', allFetchedProducts.length);
    }

    // 🔧 DEBUG: Log what was returned from App Store
    console.log('🔧 [NativeIAP] RAW PRODUCTS FROM APP STORE:');
    allFetchedProducts.forEach((p, i) => {
      const pid = getProductId(p);
      console.log(`  [${i}] id/productId: "${pid}"`);
      console.log(`      title: "${p.title}"`);
      console.log(`      price: ${getProductPrice(p)}`);
      console.log(`      type: ${p.type || p.typeIOS || 'unknown'}`);
    });

    // Filter using the correct field (id in v14)
    subscriptions = allFetchedProducts.filter(p => {
      const pid = getProductId(p);
      const isMatch = SUBSCRIPTION_SKUS.includes(pid);
      console.log(`  🔍 Checking "${pid}" against subscriptions: ${isMatch}`);
      return isMatch;
    });
    
    products = allFetchedProducts.filter(p => {
      const pid = getProductId(p);
      const isMatch = NON_CONSUMABLE_SKUS.includes(pid);
      console.log(`  🔍 Checking "${pid}" against products: ${isMatch}`);
      return isMatch;
    });

    console.log(`  📦 Matched Subscriptions: ${subscriptions.length}`);
    console.log(`  📦 Matched Products: ${products.length}`);
    
    // If filtering failed but we have products, store them anyway
    if (allFetchedProducts.length > 0 && subscriptions.length === 0 && products.length === 0) {
      console.log('⚠️ [NativeIAP] No products matched our SKUs! Storing all as available.');
      console.log('⚠️ [NativeIAP] Expected SKUs:', ALL_PRODUCT_IDS);
      console.log('⚠️ [NativeIAP] Actual SKUs:', allFetchedProducts.map(p => getProductId(p)));
      
      // Store all products so purchase can still work
      // Try to guess type based on product properties
      allFetchedProducts.forEach(p => {
        const ptype = p.type || p.typeIOS || '';
        if (p.subscriptionPeriodNumberIOS || ptype.includes('subs')) {
          subscriptions.push(p);
        } else {
          products.push(p);
        }
      });
      console.log(`  📦 Auto-categorized - Subscriptions: ${subscriptions.length}, Products: ${products.length}`);
    }
    
    if (allFetchedProducts.length === 0) {
      console.warn('⚠️ [NativeIAP] No products returned! Possible issues:');
      console.warn('   1. Product IDs don\'t match App Store Connect exactly');
      console.warn('   2. Products not in "Ready to Submit" or "Approved" status');
      console.warn('   3. Paid Applications Agreement not completed');
      console.warn('   4. App Bundle ID mismatch');
      console.warn('   5. Need to wait 15-30 mins after creating new products');
      console.warn('   6. Running on simulator without StoreKit configuration');
    }

    // Log details
    subscriptions.forEach(sub => {
      console.log(`    - Subscription: ${getProductId(sub)} - ${getProductPrice(sub)}`);
    });
    products.forEach(prod => {
      console.log(`    - Product: ${getProductId(prod)} - ${getProductPrice(prod)}`);
    });

    return {
      success: true,
      products,
      subscriptions,
      all: allFetchedProducts,
    };
  } catch (error) {
    console.log('⚠️ [NativeIAP] Products fetch error:', error.message || 'Store not available');
    return { success: false, error: error.message };
  }
};

/**
 * Fetch available products from App Store (public)
 */
export const fetchProductsExport = async () => {
  if (!isInitialized) {
    await initializeIAP();
  }
  return fetchProductsInternal();
};

/**
 * Get product by ID
 */
export const getProduct = (productId) => {
  const allProducts = [...products, ...subscriptions];
  return allProducts.find(p => getProductId(p) === productId);
};

/**
 * Get monthly subscription price string - ALWAYS returns a string
 */
export const getMonthlyPrice = () => {
  const monthly = subscriptions.find(s => getProductId(s) === PRODUCT_IDS.MONTHLY);
  if (!monthly) return '$7.99/month';
  const price = getProductPrice(monthly);
  // Ensure we return a string with /month suffix
  const priceStr = String(price);
  return priceStr.includes('/month') ? priceStr : `${priceStr}/month`;
};

/**
 * Get lifetime price string - ALWAYS returns a string
 */
export const getLifetimePrice = () => {
  const lifetime = products.find(p => getProductId(p) === PRODUCT_IDS.LIFETIME);
  if (!lifetime) return '$24.99';
  return String(getProductPrice(lifetime));
};

// ============================================================================
// PURCHASES
// ============================================================================

/**
 * Purchase a product by ID
 * 
 * v14 CRITICAL: requestPurchase() does NOT return the purchase object.
 * The native layer always returns an empty array. The real purchase result
 * arrives asynchronously via purchaseUpdatedListener / purchaseErrorListener.
 * 
 * This function sets up a one-time promise wrapper around those listeners
 * so callers can simply `await purchaseProduct(id)` and get back a result.
 * 
 * @param {string} productId - The product identifier
 * @returns {Object} Purchase result
 */
export const purchaseProduct = async (productId) => {
  console.log('💰💰💰 [NativeIAP] ======== PURCHASE STARTED ========');
  console.log('💰 [NativeIAP] Requested productId:', productId);
  console.log('💰 [NativeIAP] Current state:');
  console.log('   - isInitialized:', isInitialized);
  console.log('   - products.length:', products.length);
  console.log('   - subscriptions.length:', subscriptions.length);
  console.log('   - products IDs:', products.map(p => getProductId(p)));
  console.log('   - subscriptions IDs:', subscriptions.map(s => getProductId(s)));
  
  try {
    // Ensure IAP is initialized
    if (!isInitialized) {
      console.log('🔄 [NativeIAP] Not initialized, initializing now...');
      const initResult = await initializeIAP();
      console.log('🔄 [NativeIAP] Init result:', JSON.stringify(initResult));
      if (!initResult.success) {
        console.log('❌ [NativeIAP] Init failed, cannot purchase');
        return { 
          success: false, 
          error: 'Unable to connect to App Store. Please try again.',
        };
      }
    }

    console.log(`💸 [NativeIAP] Step 1: Looking for product: ${productId}`);

    // Make sure we have products loaded
    const allProducts = [...products, ...subscriptions];
    console.log(`💸 [NativeIAP] All products in cache: ${allProducts.length}`);
    allProducts.forEach((p, i) => {
      const pid = getProductId(p);
      console.log(`   [${i}] id: "${pid}" (match: ${pid === productId})`);
    });
    
    // Use getProductId helper for v14 compatibility (id vs productId)
    let product = allProducts.find(p => getProductId(p) === productId);
    
    if (!product) {
      console.log('⚠️ [NativeIAP] Product NOT in cache, refreshing...');
      await fetchProductsInternal();
      
      const refreshedProducts = [...products, ...subscriptions];
      console.log(`⚠️ [NativeIAP] After refresh: ${refreshedProducts.length} products`);
      refreshedProducts.forEach((p, i) => {
        const pid = getProductId(p);
        console.log(`   [${i}] id: "${pid}" (match: ${pid === productId})`);
      });
      
      product = refreshedProducts.find(p => getProductId(p) === productId);
      
      if (!product) {
        console.log(`❌ [NativeIAP] Product ${productId} STILL not available after refresh`);
        console.log(`❌ [NativeIAP] Expected: "${productId}"`);
        console.log(`❌ [NativeIAP] Available:`, refreshedProducts.map(p => `"${getProductId(p)}"`));
        return { 
          success: false, 
          error: 'Product not available. Please try again later.',
        };
      }
    }

    const foundId = getProductId(product);
    console.log(`✅ [NativeIAP] Step 1 DONE - Found product!`);
    console.log(`   - id: ${foundId}`);
    console.log(`   - title: ${product.title}`);
    console.log(`   - price: ${getProductPrice(product)}`);
    console.log(`   - type: ${product.type || product.typeIOS}`);

    // Determine if this is a subscription
    const isSubscription = SUBSCRIPTION_SKUS.includes(productId);
    console.log(`📦 [NativeIAP] Is subscription: ${isSubscription}`);

    // ========================================================================
    // v14 CRITICAL FIX: requestPurchase() returns an empty array on iOS.
    // The real result comes through purchaseUpdatedListener / purchaseErrorListener.
    // We wrap both listeners in a one-shot promise so callers can await the result.
    // ========================================================================

    console.log('💸 [NativeIAP] Step 2: Setting up purchase promise + calling requestPurchase...');

    const PURCHASE_TIMEOUT_MS = 120000; // 2 minutes for user to confirm in StoreKit

    // Mark purchase in progress so global listeners skip handling
    purchaseInProgress = true;

    const purchaseResult = await new Promise(async (resolve) => {
      let settled = false;
      let timeoutId = null;
      let updateSub = null;
      let errorSub = null;

      const cleanup = () => {
        purchaseInProgress = false;
        if (timeoutId) clearTimeout(timeoutId);
        if (updateSub) { updateSub.remove(); updateSub = null; }
        if (errorSub) { errorSub.remove(); errorSub = null; }
      };

      const settle = (result) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(result);
      };

      // Timeout — user never responded to StoreKit sheet
      timeoutId = setTimeout(() => {
        console.log('⏰ [NativeIAP] Purchase timed out after', PURCHASE_TIMEOUT_MS / 1000, 'seconds');
        settle({ success: false, cancelled: true, error: 'Purchase timed out.' });
      }, PURCHASE_TIMEOUT_MS);

      // Listen for successful purchase event
      updateSub = purchaseUpdatedListener(async (purchase) => {
        console.log('📱 [NativeIAP] purchaseUpdatedListener fired!');
        console.log('📱 [NativeIAP] purchase keys:', Object.keys(purchase || {}));
        console.log('� [NativeIAP] purchase:', JSON.stringify(purchase, null, 2));

        const txId = purchase?.transactionId || purchase?.id;
        const purchasePid = getProductId(purchase) || purchase?.productId || purchase?.id;
        console.log('📱 [NativeIAP] transactionId:', txId, '| productId:', purchasePid);

        if (!txId) {
          console.log('⚠️ [NativeIAP] Listener fired but no transactionId — ignoring');
          return; // Don't settle — might be a spurious event; wait for real one or timeout
        }

        // Finish the transaction (CRITICAL for iOS!)
        try {
          console.log('🔄 [NativeIAP] Finishing transaction...');
          await finishTransaction({ purchase, isConsumable: false });
          console.log('✅ [NativeIAP] Transaction finished successfully');
        } catch (finishError) {
          console.log('⚠️ [NativeIAP] Finish transaction note:', finishError.message);
        }

        console.log('✅✅✅ [NativeIAP] Purchase VERIFIED and completed!');
        settle({
          success: true,
          isPremium: true,
          purchase,
          productId,
          transactionId: txId,
          transactionReceipt: purchase?.transactionReceipt,
        });
      });

      // Listen for purchase error event
      errorSub = purchaseErrorListener((error) => {
        console.log('❌ [NativeIAP] purchaseErrorListener fired!');
        console.log('❌ [NativeIAP] Error:', JSON.stringify(error, null, 2));

        const code = error?.code || error?.responseCode;
        const msg = error?.message || error?.debugMessage || '';

        // User cancelled
        if (code === 'E_USER_CANCELLED' ||
            code === 'E_USER_ERROR' ||
            msg.toLowerCase().includes('cancel') ||
            msg.toLowerCase().includes('user cancelled')) {
          console.log('🚫 [NativeIAP] User cancelled — NO premium granted');
          settle({ success: false, cancelled: true });
          return;
        }

        // Already owned
        if (code === 'E_ALREADY_OWNED') {
          console.log('⚠️ [NativeIAP] Already owned — user should restore purchases');
          settle({
            success: false,
            alreadyOwned: true,
            error: 'You already own this product. Use "Restore Purchases" to reactivate.',
          });
          return;
        }

        // Deferred (Ask to Buy)
        if (code === 'E_DEFERRED') {
          settle({
            success: false,
            error: 'Purchase requires approval. Please check with your family organizer.',
            code,
          });
          return;
        }

        // Generic error
        let userMsg = 'Unable to complete purchase. Please try again.';
        if (code === 'E_NETWORK_ERROR' || msg.includes('network')) {
          userMsg = 'Network error. Please check your connection and try again.';
        } else if (code === 'E_SERVICE_ERROR') {
          userMsg = 'App Store is temporarily unavailable. Please try again later.';
        } else if (code === 'E_ITEM_UNAVAILABLE') {
          userMsg = 'This product is not available. Please try again later.';
        }

        settle({ success: false, error: userMsg, code });
      });

      // Now fire off requestPurchase — this opens Apple's StoreKit payment sheet
      try {
        if (Platform.OS === 'ios') {
          const purchaseRequest = {
            request: {
              apple: { sku: productId },
            },
            type: isSubscription ? 'subs' : 'in-app',
          };
          console.log('🍎 [NativeIAP] iOS purchase request:', JSON.stringify(purchaseRequest));
          
          const rawReturn = await requestPurchase(purchaseRequest);
          console.log('🍎 [NativeIAP] requestPurchase returned (v14 returns empty):', JSON.stringify(rawReturn));
          
          // v14: rawReturn is always [] on iOS.
          // The real result will come through the listeners above.
          // If the listeners haven't fired yet, we just wait (the promise is still pending).
        } else {
          settle({ success: false, error: 'Android purchases not supported yet' });
        }
      } catch (error) {
        console.log('⚠️ [NativeIAP] requestPurchase threw:', error.message, error.code);
        console.log('⚠️ [NativeIAP] Full error:', JSON.stringify(error, null, 2));

        const code = error?.code || '';
        const msg = error?.message || '';

        if (code === 'E_USER_CANCELLED' ||
            code === 'E_USER_ERROR' ||
            msg.toLowerCase().includes('cancel')) {
          settle({ success: false, cancelled: true });
        } else if (code === 'E_ALREADY_OWNED') {
          settle({
            success: false,
            alreadyOwned: true,
            error: 'You already own this product. Use "Restore Purchases" to reactivate.',
          });
        } else {
          settle({ success: false, error: msg || 'Purchase failed', code });
        }
      }
    });

    console.log('💰 [NativeIAP] ======== PURCHASE RESULT ========');
    console.log(JSON.stringify(purchaseResult, null, 2));
    return purchaseResult;

  } catch (error) {
    console.log('⚠️ [NativeIAP] Outer purchase error:', error.message);
    return { success: false, error: error.message };
  }
};

/**
 * Purchase monthly subscription
 */
export const purchaseMonthly = () => purchaseProduct(PRODUCT_IDS.MONTHLY);

/**
 * Purchase lifetime access
 */
export const purchaseLifetime = () => purchaseProduct(PRODUCT_IDS.LIFETIME);

/**
 * Get user-friendly product name
 */
export const getProductDisplayName = (productId) => {
  if (productId === PRODUCT_IDS.MONTHLY) return 'Premium Monthly';
  if (productId === PRODUCT_IDS.LIFETIME) return 'Premium Lifetime';
  return 'Premium';
};

/**
 * Get purchase error message for display
 */
export const getPurchaseErrorMessage = (error) => {
  if (!error) return 'An unknown error occurred. Please try again.';
  
  const errorCode = error.code || error;
  
  switch (errorCode) {
    case 'E_USER_CANCELLED':
      return null; // No message needed for cancellation
    case 'E_NETWORK_ERROR':
      return 'Network error. Please check your internet connection and try again.';
    case 'E_SERVICE_ERROR':
      return 'The App Store is temporarily unavailable. Please try again in a few minutes.';
    case 'E_DEVELOPER_ERROR':
      return 'There was a configuration error. Please contact support.';
    case 'E_ITEM_UNAVAILABLE':
      return 'This product is currently unavailable. Please try again later.';
    case 'E_ALREADY_OWNED':
      return 'You already own this product! Try restoring your purchases.';
    case 'E_DEFERRED':
      return 'Your purchase requires approval. Please check with your family organizer.';
    case 'E_PENDING':
      return 'Your purchase is pending. Please complete the payment process.';
    default:
      if (error.message?.includes('cancel')) return null;
      if (error.message?.includes('network')) return 'Network error. Please check your connection.';
      return 'Unable to complete purchase. Please try again later.';
  }
};

/**
 * Purchase states for UI feedback
 */
export const PURCHASE_STATES = {
  IDLE: 'idle',
  LOADING: 'loading',
  PROCESSING: 'processing',
  SUCCESS: 'success',
  ERROR: 'error',
  CANCELLED: 'cancelled',
};

// ============================================================================
// RESTORE PURCHASES
// ============================================================================

/**
 * Restore previous purchases
 * @returns {Object} Restore result with purchased products
 */
export const restorePurchases = async () => {
  try {
    if (!isInitialized) {
      await initializeIAP();
    }

    console.log('🔄 [NativeIAP] Restoring purchases...');

    // v14 API
    const purchases = await getAvailablePurchases();
    
    console.log('✅ [NativeIAP] Restored purchases:', purchases.length);
    purchases.forEach(p => {
      console.log(`  📦 ${getProductId(p)} (${p.transactionId})`);
    });

    // Check if user has premium (use getProductId for v14 compatibility)
    const hasPremium = purchases.some(p => {
      const pid = getProductId(p);
      return pid === PRODUCT_IDS.MONTHLY || pid === PRODUCT_IDS.LIFETIME;
    });

    const hasLifetime = purchases.some(p => getProductId(p) === PRODUCT_IDS.LIFETIME);
    const hasMonthly = purchases.some(p => getProductId(p) === PRODUCT_IDS.MONTHLY);

    return {
      success: true,
      purchases,
      isPremium: hasPremium,
      hasLifetime,
      hasMonthly,
      restoredProducts: purchases.map(p => getProductId(p)),
    };
  } catch (error) {
    console.error('❌ [NativeIAP] Restore error:', error);
    return { success: false, error: error.message };
  }
};

// ============================================================================
// PURCHASE STATUS
// ============================================================================

/**
 * Check if user has active premium (from available purchases)
 * @returns {Object} Premium status
 */
export const checkPremiumStatus = async () => {
  try {
    if (!isInitialized) {
      await initializeIAP();
    }

    // v14 API
    const purchases = await getAvailablePurchases();
    
    const hasLifetime = purchases.some(p => getProductId(p) === PRODUCT_IDS.LIFETIME);
    const hasMonthly = purchases.some(p => getProductId(p) === PRODUCT_IDS.MONTHLY);
    const isPremium = hasLifetime || hasMonthly;

    console.log('👑 [NativeIAP] Premium status:', { isPremium, hasLifetime, hasMonthly });

    return {
      success: true,
      isPremium,
      hasLifetime,
      hasMonthly,
      isLifetime: hasLifetime,
      purchases,
    };
  } catch (error) {
    console.error('❌ [NativeIAP] Error checking premium:', error);
    return { success: false, isPremium: false, error: error.message };
  }
};

// ============================================================================
// PURCHASE LISTENERS (for real-time updates)
// ============================================================================

/**
 * Set up purchase update listener
 * @param {Function} onPurchase - Callback when purchase succeeds
 * @param {Function} onError - Callback when purchase fails
 */
export const setupPurchaseListeners = (onPurchase, onError) => {
  // Remove existing listeners
  if (purchaseUpdateSubscription) {
    purchaseUpdateSubscription.remove();
  }
  if (purchaseErrorSubscription) {
    purchaseErrorSubscription.remove();
  }

  // Listen for successful purchases - v14 API
  purchaseUpdateSubscription = purchaseUpdatedListener(async (purchase) => {
    console.log('📱 [NativeIAP] Global listener - Purchase updated:', getProductId(purchase));
    
    // If purchaseProduct() is active, it has its own listeners — skip to avoid double-handling
    if (purchaseInProgress) {
      console.log('📱 [NativeIAP] Global listener - purchaseInProgress, skipping (handled by purchaseProduct)');
      return;
    }
    
    // Finish the transaction
    if (Platform.OS === 'ios') {
      await finishTransaction({ purchase, isConsumable: false });
    }

    if (onPurchase) {
      onPurchase(purchase);
    }
  });

  // Listen for purchase errors - v14 API
  purchaseErrorSubscription = purchaseErrorListener((error) => {
    console.error('❌ [NativeIAP] Global listener - Purchase error:', error);
    
    // If purchaseProduct() is active, it has its own listeners — skip
    if (purchaseInProgress) {
      console.log('❌ [NativeIAP] Global listener - purchaseInProgress, skipping (handled by purchaseProduct)');
      return;
    }
    
    if (onError) {
      onError(error);
    }
  });

  console.log('✅ [NativeIAP] Purchase listeners set up');
};

// ============================================================================
// UTILITY
// ============================================================================

/**
 * Get pending purchases (iOS) - v14 API
 */
export const getPendingPurchases = async () => {
  try {
    if (Platform.OS === 'ios') {
      const pending = await getPendingTransactionsIOS();
      return { success: true, pending };
    }
    return { success: false, error: 'Only available on iOS' };
  } catch (error) {
    console.log('⚠️ [NativeIAP] Error getting pending purchases:', error.message);
    return { success: false, error: error.message };
  }
};

/**
 * Get all products (alias for fetchProductsExport for compatibility)
 */
export const getProductsExport = fetchProductsExport;

export default {
  initializeIAP,
  endIAPConnection,
  isIAPReady,
  debugIAPStatus,
  fetchProducts: fetchProductsExport,
  getProducts: getProductsExport,
  getProduct,
  getMonthlyPrice,
  getLifetimePrice,
  getProductDisplayName,
  getPurchaseErrorMessage,
  purchaseProduct,
  purchaseMonthly,
  purchaseLifetime,
  restorePurchases,
  checkPremiumStatus,
  setupPurchaseListeners,
  getPendingPurchases,
  PRODUCT_IDS,
  PURCHASE_STATES,
};
