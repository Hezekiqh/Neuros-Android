// supabase/supabaseClient.js
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Supabase credentials
const supabaseUrl = 'https://lefashqemgxgnksrrcuv.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxlZmFzaHFlbWd4Z25rc3JyY3V2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjAxNjI3NzgsImV4cCI6MjA3NTczODc3OH0.PTFHIGjSITnNnvd5tgb-AiMnGphI0m-HMdIp1Wu6pSQ';

// Create Supabase client with correct variable names
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // Add better error handling
    flowType: 'implicit',
    debug: false, // Disables verbose auth logging
  },
});

// Add auth state change listener
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'TOKEN_REFRESHED') {
  }
  if (event === 'SIGNED_OUT' || event === 'USER_DELETED') {
    // Clear all stored data on sign out
    AsyncStorage.multiRemove([
      'supabase.auth.token',
      'userProfile',
      'userCards',
      'userRoutines',
      'screenTimeData'
    ]).catch(console.error);
  }
  if (event === 'SIGNED_IN') {
    // User signed in successfully
  }
});

// Helper to get current user ID
export const getCurrentUserId = async () => {
  try {
    const { data: { user }, error } = await supabase.auth.getUser();
    
    // Handle refresh token errors specifically
    if (error?.code === 'refresh_token_not_found' || error?.status === 400) {
      // Clear any stale auth data
      await AsyncStorage.multiRemove([
        'supabase.auth.token',
        'userProfile'
      ]);
      return null;
    }
    
    if (error) throw error;
    return user?.id || null;
  } catch (error) {
    console.error('Error getting current user ID:', error);
    return null;
  }
};

// Helper to check if user is authenticated
export const isAuthenticated = async () => {
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    
    // Handle refresh token errors
    if (error?.code === 'refresh_token_not_found' || error?.status === 400) {
      // Clear stale auth data
      await AsyncStorage.multiRemove([
        'supabase.auth.token',
        'userProfile'
      ]);
      return false;
    }
    
    if (error) throw error;
    return !!session;
  } catch (error) {
    console.error('Error checking authentication:', error);
    return false;
  }
};

// Helper for error handling
export const handleSupabaseError = (error, fallbackMessage = 'An error occurred') => {
  console.error('Supabase Error:', error);
  return {
    success: false,
    error: error?.message || fallbackMessage
  };
};

// Helper to sign out
export const signOut = async () => {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error('Error signing out:', error);
    return { success: false, error: error.message };
  }
};

// Helper to refresh session
export const refreshSession = async () => {
  try {
    const { data: { session }, error } = await supabase.auth.refreshSession();
    
    if (error?.code === 'refresh_token_not_found') {
      return { success: false, needsLogin: true };
    }
    
    if (error) throw error;
    
    if (session) {
      return { success: true, session };
    }
    
    return { success: false, needsLogin: true };
  } catch (error) {
    console.error('Error refreshing session:', error);
    return { success: false, error: error.message };
  }
};

// Helper function to ensure card images point to the correct bucket
export const getCardImageUrl = (pixelArtUrl) => {
  if (!pixelArtUrl) return null;
  
  // If it's already a full URL pointing to card-images-prod, return as-is
  if (pixelArtUrl.includes('card-images-prod')) {
    return pixelArtUrl;
  }
  
  // If it points to the old 'cards' bucket, update it
  if (pixelArtUrl.includes('/cards/')) {
    return pixelArtUrl.replace('/cards/', '/card-images-prod/');
  }
  
  // If it's just a filename, build the full URL
  if (!pixelArtUrl.startsWith('http')) {
    return `${supabaseUrl}/storage/v1/object/public/card-images-prod/${pixelArtUrl}`;
  }
  
  return pixelArtUrl;
};

// ============================================
// CARD SERVICE - USER-SPECIFIC CARD OPERATIONS
// ============================================
export const cardService = {
  // Fetch all available cards (global card pool)
  async getAllCards() {
    try {
      const { data, error } = await supabase
        .from('cards')
        .select('*')
        .order('rarity', { ascending: false });
      
      if (error) throw error;
      
      // Transform to match expected field names in the app
      // Database columns: card_name, card_type, pixel_art_url, base_value
      // App expects: name, type, image_url, circulation/points
      const normalizedCards = (data || []).map(card => ({
        id: card.id,
        name: card.card_name,         // Map card_name to name
        type: card.card_type,         // Map card_type to type
        rarity: card.rarity,
        image_url: getCardImageUrl(card.pixel_art_url),  // Map pixel_art_url to image_url
        circulation: card.base_value,  // Map base_value to circulation
        points: card.base_value,       // Map base_value to points
        description: card.description,
        unlock_condition: card.unlock_condition,
        is_tradeable: card.is_tradeable,
        created_at: card.created_at
      }));
      
      return normalizedCards;
    } catch (error) {
      console.error('Error fetching all cards:', error);
      return [];
    }
  },

  // Fetch THIS USER's card collection
  async getUserCards(userId) {
    try {
      if (!userId) {
        throw new Error('User ID is required');
      }

      const { data, error } = await supabase
        .from('user_cards')
        .select(`
          id,
          copies,
          obtained_at,
          cards:card_id (
            id,
            card_name,
            card_type,
            rarity,
            pixel_art_url,
            base_value,
            description
          )
        `)
        .eq('user_id', userId)
        .order('obtained_at', { ascending: false });
      
      if (error) throw error;
      
      // Transform data to flatten the structure and map column names
      return (data || []).map(item => ({
        id: item.cards.id,
        name: item.cards.card_name,      // Map card_name to name
        type: item.cards.card_type,      // Map card_type to type
        rarity: item.cards.rarity,
        circulation: item.cards.base_value,  // Map base_value to circulation
        image_url: getCardImageUrl(item.cards.pixel_art_url),  // Map pixel_art_url to image_url
        points: item.cards.base_value,   // Map base_value to points
        description: item.cards.description,
        copies: item.copies,              // Use the copies column directly
        obtained_at: item.obtained_at,
        user_card_id: item.id
      }));
    } catch (error) {
      console.error('Error fetching user cards:', error);
      return [];
    }
  },

  // Add a card to THIS USER's collection
  async addCardToUser(userId, cardId, copies = 1) {
    try {
      if (!userId) {
        throw new Error('User ID is required');
      }

      // Check if user already has this card
      const { data: existing, error: checkError } = await supabase
        .from('user_cards')
        .select('*')
        .eq('user_id', userId)
        .eq('card_id', cardId)
        .maybeSingle(); // Use maybeSingle instead of single to avoid error on no rows

      if (checkError) {
        throw checkError;
      }

      if (existing) {
        // User already has this card, increment copies
        const { data, error } = await supabase
          .from('user_cards')
          .update({ copies: existing.copies + copies })
          .eq('user_id', userId)
          .eq('card_id', cardId)
          .select();
        
        if (error) throw error;
        return data;
      } else {
        // New card for this user
        const { data, error } = await supabase
          .from('user_cards')
          .insert({ 
            user_id: userId, 
            card_id: cardId, 
            copies 
          })
          .select();
        
        if (error) throw error;
        return data;
      }
    } catch (error) {
      console.error('Error adding card to user:', error);
      throw error;
    }
  },

  // Update card copies for THIS USER
  async updateCardCopies(userId, cardId, copies) {
    try {
      if (!userId) {
        throw new Error('User ID is required');
      }

      if (copies <= 0) {
        // If copies is 0 or negative, remove the card
        return await this.removeCardFromUser(userId, cardId);
      }

      const { data, error } = await supabase
        .from('user_cards')
        .update({ copies })
        .eq('user_id', userId)
        .eq('card_id', cardId)
        .select();
      
      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error updating card copies:', error);
      throw error;
    }
  },

  // Remove a card from THIS USER's collection
  async removeCardFromUser(userId, cardId) {
    try {
      if (!userId) {
        throw new Error('User ID is required');
      }

      const { data, error } = await supabase
        .from('user_cards')
        .delete()
        .eq('user_id', userId)
        .eq('card_id', cardId);
      
      if (error) throw error;
      return { success: true };
    } catch (error) {
      console.error('Error removing card from user:', error);
      throw error;
    }
  },

  // Get card statistics for THIS USER
  async getCardStats(userId) {
    try {
      if (!userId) {
        throw new Error('User ID is required');
      }

      const { data, error } = await supabase
        .from('user_cards')
        .select('copies, cards:card_id(card_type)')
        .eq('user_id', userId);
      
      if (error) throw error;
      
      const totalCards = (data || []).length;
      const totalCopies = (data || []).reduce((sum, item) => sum + item.copies, 0);
      const uniqueTypes = [...new Set((data || []).map(item => item.cards?.card_type).filter(Boolean))].length;
      
      return { totalCards, totalCopies, uniqueTypes };
    } catch (error) {
      console.error('Error getting card stats:', error);
      return { totalCards: 0, totalCopies: 0, uniqueTypes: 0 };
    }
  },

  // Check if THIS USER owns a specific card
  async userOwnsCard(userId, cardId) {
    try {
      if (!userId) {
        return false;
      }

      const { data, error } = await supabase
        .from('user_cards')
        .select('*')
        .eq('user_id', userId)
        .eq('card_id', cardId)
        .maybeSingle();
      
      if (error) throw error;
      return !!data;
    } catch (error) {
      console.error('Error checking card ownership:', error);
      return false;
    }
  },

  // Get THIS USER's cards by rarity
  async getUserCardsByRarity(userId, rarity) {
    try {
      if (!userId) {
        throw new Error('User ID is required');
      }

      const { data, error } = await supabase
        .from('user_cards')
        .select(`
          id,
          copies,
          obtained_at,
          cards:card_id (
            id,
            card_name,
            card_type,
            rarity,
            pixel_art_url,
            base_value,
            description
          )
        `)
        .eq('user_id', userId)
        .eq('cards.rarity', rarity)
        .order('obtained_at', { ascending: false });
      
      if (error) throw error;
      
      return (data || []).map(item => ({
        id: item.cards.id,
        name: item.cards.card_name,      // Map card_name to name
        type: item.cards.card_type,      // Map card_type to type
        rarity: item.cards.rarity,
        circulation: item.cards.base_value,  // Map base_value to circulation
        image_url: getCardImageUrl(item.cards.pixel_art_url),  // Map pixel_art_url to image_url
        points: item.cards.base_value,   // Map base_value to points
        description: item.cards.description,
        copies: item.copies,
        obtained_at: item.obtained_at,
        user_card_id: item.id
      }));
    } catch (error) {
      console.error('Error fetching cards by rarity:', error);
      return [];
    }
  }
};