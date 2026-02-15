// hooks/useNativeIAP.js
// React Hook for Native Apple StoreKit In-App Purchases
// Uses react-native-iap for direct App Store communication

import { useState, useEffect, useCallback } from 'react';
import {
  initializeIAP,
  isIAPReady,
  fetchProductsExport as fetchProducts,
  purchaseProduct,
  purchaseMonthly as purchaseMonthlyNative,
  purchaseLifetime as purchaseLifetimeNative,
  restorePurchases as restoreNative,
  checkPremiumStatus,
  getMonthlyPrice as getMonthlyPriceNative,
  getLifetimePrice as getLifetimePriceNative,
  setupPurchaseListeners,
  endIAPConnection,
  PRODUCT_IDS,
} from '../utils/nativeIAP';

/**
 * Custom hook for Native IAP management
 */
export const useNativeIAP = () => {
  const [isInitialized, setIsInitialized] = useState(isIAPReady());
  const [isPremium, setIsPremium] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);

  // Initialize and set up listeners
  useEffect(() => {
    const setup = async () => {
      try {
        setIsLoading(true);
        setError(null);

        console.log('🔄 [useNativeIAP] Setting up...');

        // Initialize IAP connection
        const initResult = await initializeIAP();
        if (!initResult.success) {
          throw new Error(initResult.error || 'Failed to initialize IAP');
        }

        setIsInitialized(true);

        // Fetch products
        const productsResult = await fetchProducts();
        if (productsResult.success) {
          setProducts(productsResult);
        }

        // Check premium status
        const statusResult = await checkPremiumStatus();
        if (statusResult.success) {
          setIsPremium(statusResult.isPremium);
        }

        // Set up listeners for purchase updates
        setupPurchaseListeners(
          // On successful purchase
          (purchase) => {
            console.log('✅ [useNativeIAP] Purchase successful:', purchase.productId);
            setIsPremium(true);
          },
          // On error
          (err) => {
            console.error('❌ [useNativeIAP] Purchase error:', err);
            setError(err.message);
          }
        );

        console.log('✅ [useNativeIAP] Setup complete');
      } catch (err) {
        console.error('❌ [useNativeIAP] Setup error:', err);
        setError(err.message);
      } finally {
        setIsLoading(false);
      }
    };

    setup();

    // Cleanup on unmount
    return () => {
      // Don't end connection on unmount - other components may need it
      // endIAPConnection();
    };
  }, []);

  // Refresh products
  const refreshProducts = useCallback(async () => {
    try {
      const result = await fetchProducts();
      if (result.success) {
        setProducts(result);
      }
      return result;
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    }
  }, []);

  // Refresh premium status
  const refreshPremiumStatus = useCallback(async () => {
    try {
      const result = await checkPremiumStatus();
      if (result.success) {
        setIsPremium(result.isPremium);
      }
      return result;
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    }
  }, []);

  // Purchase monthly subscription
  const purchaseMonthly = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await purchaseMonthlyNative();
      if (result.success) {
        setIsPremium(true);
      }
      return result;
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Purchase lifetime
  const purchaseLifetime = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await purchaseLifetimeNative();
      if (result.success) {
        setIsPremium(true);
      }
      return result;
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Restore purchases
  const restore = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await restoreNative();
      if (result.success) {
        setIsPremium(result.isPremium);
      }
      return result;
    } catch (err) {
      setError(err.message);
      return { success: false, error: err.message };
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Get price strings
  const getMonthlyPrice = useCallback(() => {
    return getMonthlyPriceNative();
  }, []);

  const getLifetimePrice = useCallback(() => {
    return getLifetimePriceNative();
  }, []);

  return {
    // State
    isInitialized,
    isPremium,
    isLoading,
    products,
    offerings: products, // Alias for compatibility
    error,

    // Actions
    purchaseMonthly,
    purchaseLifetime,
    restore,
    refreshProducts,
    refreshPremiumStatus,

    // Price getters
    getMonthlyPrice,
    getLifetimePrice,

    // Constants
    PRODUCT_IDS,
  };
};

export default useNativeIAP;
