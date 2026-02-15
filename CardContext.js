import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { supabase } from './components/Superbase/supabaseClient';

const CardContext = createContext();

// Card service for database operations
export const cardService = {
  // Get all cards owned by a user
  getUserCards: async (userId) => {
    try {
      const { data, error } = await supabase
        .from('user_cards')
        .select(`
          id,
          card_id,
          copies,
          created_at,
          cards (
            id,
            card_name,
            description,
            rarity,
            base_value,
            pixel_art_url,
            card_type,
            is_tradeable
          )
        `)
        .eq('user_id', userId);

      if (error) throw error;
      
      // Flatten the nested cards data and map to expected field names
      return (data || []).map(userCard => ({
        id: userCard.cards?.id,
        user_card_id: userCard.id,
        card_id: userCard.card_id,
        name: userCard.cards?.card_name,
        description: userCard.cards?.description,
        rarity: userCard.cards?.rarity,
        points: userCard.cards?.base_value,
        image_url: userCard.cards?.pixel_art_url,
        card_type: userCard.cards?.card_type,
        copies: userCard.copies || 1,
        created_at: userCard.created_at,
      }));
    } catch (error) {
      console.error('Error fetching user cards:', error);
      return [];
    }
  },

  // Get all available cards in the game
  getAllCards: async () => {
    try {
      const { data, error } = await supabase
        .from('cards')
        .select('*')
        .order('rarity', { ascending: true });

      if (error) throw error;
      
      // Map database field names to expected field names
      return (data || []).map(card => ({
        id: card.id,
        name: card.card_name,
        description: card.description,
        rarity: card.rarity,
        points: card.base_value,
        image_url: card.pixel_art_url,
        card_type: card.card_type,
        is_tradeable: card.is_tradeable,
        created_at: card.created_at,
      }));
    } catch (error) {
      console.error('Error fetching all cards:', error);
      return [];
    }
  },

  // Add a card to user's collection
  addCardToUser: async (userId, cardId) => {
    try {
      // Check if user already has this card
      const { data: existingCard, error: checkError } = await supabase
        .from('user_cards')
        .select('id, copies')
        .eq('user_id', userId)
        .eq('card_id', cardId)
        .single();

      if (checkError && checkError.code !== 'PGRST116') {
        throw checkError;
      }

      if (existingCard) {
        // Update copies count
        const { data, error } = await supabase
          .from('user_cards')
          .update({ copies: existingCard.copies + 1 })
          .eq('id', existingCard.id)
          .select()
          .single();

        if (error) throw error;
        return { ...data, isNewCard: false };
      } else {
        // Insert new card
        const { data, error } = await supabase
          .from('user_cards')
          .insert({ user_id: userId, card_id: cardId, copies: 1 })
          .select()
          .single();

        if (error) throw error;
        return { ...data, isNewCard: true };
      }
    } catch (error) {
      console.error('Error adding card to user:', error);
      throw error;
    }
  },

  // Get cards by rarity
  getCardsByRarity: async (rarity) => {
    try {
      const { data, error } = await supabase
        .from('cards')
        .select('*')
        .eq('rarity', rarity);

      if (error) throw error;
      
      // Map database field names to expected field names
      return (data || []).map(card => ({
        id: card.id,
        name: card.card_name,
        description: card.description,
        rarity: card.rarity,
        points: card.base_value,
        image_url: card.pixel_art_url,
        card_type: card.card_type,
        is_tradeable: card.is_tradeable,
        created_at: card.created_at,
      }));
    } catch (error) {
      console.error('Error fetching cards by rarity:', error);
      return [];
    }
  },

  // Get a single card by ID
  getCardById: async (cardId) => {
    try {
      const { data, error } = await supabase
        .from('cards')
        .select('*')
        .eq('id', cardId)
        .single();

      if (error) throw error;
      
      // Map database field names to expected field names
      return data ? {
        id: data.id,
        name: data.card_name,
        description: data.description,
        rarity: data.rarity,
        points: data.base_value,
        image_url: data.pixel_art_url,
        card_type: data.card_type,
        is_tradeable: data.is_tradeable,
        created_at: data.created_at,
      } : null;
    } catch (error) {
      console.error('Error fetching card:', error);
      return null;
    }
  },
};

export const CardProvider = ({ children }) => {
  const [userCards, setUserCards] = useState([]);
  const [allCards, setAllCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);

  // Load all cards on mount - this ensures cards are available for random selection
  useEffect(() => {
    const initializeCards = async () => {
      try {
        console.log('🃏 [CardContext] Loading all cards on mount...');
        const cards = await cardService.getAllCards();
        setAllCards(cards);
        console.log(`🃏 [CardContext] Loaded ${cards.length} cards`);
      } catch (err) {
        console.error('🃏 [CardContext] Error loading cards on mount:', err);
        setError(err.message);
      }
    };
    
    initializeCards();
  }, []);

  // Load user's cards
  const loadUserCards = useCallback(async (userId) => {
    if (!userId) return;
    
    // Store the userId for later use
    setCurrentUserId(userId);
    
    try {
      setLoading(true);
      const cards = await cardService.getUserCards(userId);
      setUserCards(cards);
      setError(null);
    } catch (err) {
      console.error('Error loading user cards:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Load all available cards
  const loadAllCards = useCallback(async () => {
    try {
      const cards = await cardService.getAllCards();
      setAllCards(cards);
    } catch (err) {
      console.error('Error loading all cards:', err);
      setError(err.message);
    }
  }, []);

  // Add a card to user's collection
  // Can be called with just cardId (uses stored userId) or with both userId and cardId
  const addCard = useCallback(async (cardIdOrUserId, cardId) => {
    // Determine if called with one or two arguments
    let userId, actualCardId;
    if (cardId === undefined) {
      // Called with just cardId, use stored userId
      userId = currentUserId;
      actualCardId = cardIdOrUserId;
    } else {
      // Called with both userId and cardId
      userId = cardIdOrUserId;
      actualCardId = cardId;
    }
    
    if (!userId) {
      throw new Error('User ID is required to add a card');
    }
    
    try {
      const result = await cardService.addCardToUser(userId, actualCardId);
      
      // Refresh user cards after adding
      await loadUserCards(userId);
      
      return result;
    } catch (err) {
      console.error('Error adding card:', err);
      throw err;
    }
  }, [loadUserCards, currentUserId]);

  // Update card copies locally
  const updateCopies = useCallback((cardId, newCopies) => {
    setUserCards(prev => 
      prev.map(uc => 
        uc.card_id === cardId 
          ? { ...uc, copies: newCopies }
          : uc
      )
    );
  }, []);

  // Remove a card from local state
  const removeCard = useCallback((userCardId) => {
    setUserCards(prev => prev.filter(uc => uc.id !== userCardId));
  }, []);

  // Get filtered cards by type
  const getFilteredCards = useCallback((filterType) => {
    if (!filterType || filterType === 'all') {
      return userCards;
    }
    return userCards.filter(uc => uc.cards?.card_type === filterType);
  }, [userCards]);

  // Get guaranteed high rarity cards (for special rewards)
  const getGuaranteedHighRarityCards = useCallback((count = 1, minRarity = 4) => {
    const highRarityCards = allCards.filter(card => card.rarity >= minRarity);
    
    if (highRarityCards.length === 0) {
      return allCards.slice(0, count);
    }

    const selected = [];
    const availableCards = [...highRarityCards];

    for (let i = 0; i < count && availableCards.length > 0; i++) {
      const randomIndex = Math.floor(Math.random() * availableCards.length);
      selected.push(availableCards[randomIndex]);
      availableCards.splice(randomIndex, 1);
    }

    return selected;
  }, [allCards]);

  // Get random cards with weighted rarity distribution
  // isPremium = true uses better drop rates for premium users
  const getRandomCards = useCallback((count = 3, isPremium = false) => {
    console.log(`🃏 [getRandomCards] Requesting ${count} cards. allCards.length: ${allCards.length}`);
    
    if (allCards.length === 0) {
      console.warn('🃏 [getRandomCards] No cards available - allCards not loaded yet!');
      return [];
    }

    // Drop rate weights by rarity
    // Premium users get significantly better odds for rare cards
    const rarityWeights = isPremium
      ? { 1: 25, 2: 25, 3: 20, 4: 18, 5: 12 }  // Premium: Better rare/legendary rates
      : { 1: 50, 2: 25, 3: 15, 4: 7, 5: 3 };   // Free: Standard rates

    // Calculate total weight
    const totalWeight = Object.values(rarityWeights).reduce((a, b) => a + b, 0);

    // Group cards by rarity
    const cardsByRarity = {};
    allCards.forEach(card => {
      const rarity = card.rarity || 1;
      if (!cardsByRarity[rarity]) {
        cardsByRarity[rarity] = [];
      }
      cardsByRarity[rarity].push(card);
    });

    // Select random cards based on weighted rarity
    const selectedCards = [];
    const usedCardIds = new Set();

    for (let i = 0; i < count; i++) {
      // Roll for rarity
      let roll = Math.random() * totalWeight;
      let selectedRarity = 1;

      for (const [rarity, weight] of Object.entries(rarityWeights)) {
        roll -= weight;
        if (roll <= 0) {
          selectedRarity = parseInt(rarity);
          break;
        }
      }

      // Get cards of selected rarity
      let availableCards = cardsByRarity[selectedRarity] || [];
      
      // Filter out already selected cards
      availableCards = availableCards.filter(card => !usedCardIds.has(card.id));

      // If no cards available at this rarity, try adjacent rarities
      if (availableCards.length === 0) {
        for (let r = selectedRarity - 1; r >= 1; r--) {
          availableCards = (cardsByRarity[r] || []).filter(card => !usedCardIds.has(card.id));
          if (availableCards.length > 0) break;
        }
      }
      
      if (availableCards.length === 0) {
        for (let r = selectedRarity + 1; r <= 5; r++) {
          availableCards = (cardsByRarity[r] || []).filter(card => !usedCardIds.has(card.id));
          if (availableCards.length > 0) break;
        }
      }

      // If still no cards, use any available card
      if (availableCards.length === 0) {
        availableCards = allCards.filter(card => !usedCardIds.has(card.id));
      }

      // Select a random card from available
      if (availableCards.length > 0) {
        const randomIndex = Math.floor(Math.random() * availableCards.length);
        const selectedCard = availableCards[randomIndex];
        selectedCards.push(selectedCard);
        usedCardIds.add(selectedCard.id);
      }
    }

    return selectedCards;
  }, [allCards]);

  // Get random cards that the user does NOT own (for new card discovery)
  const getUnownedRandomCards = useCallback((count = 5) => {
    console.log(`🃏 [getUnownedRandomCards] Requesting ${count} unowned cards. allCards.length: ${allCards.length}`);
    
    if (allCards.length === 0) {
      console.warn('🃏 [getUnownedRandomCards] No cards available - allCards not loaded yet!');
      return [];
    }

    // Get IDs of all cards user owns
    const ownedCardIds = new Set(userCards.map(uc => uc.id || uc.card_id));
    
    // Filter to only unowned cards
    const unownedCards = allCards.filter(card => !ownedCardIds.has(card.id));
    
    console.log(`🃏 [getUnownedRandomCards] Found ${unownedCards.length} unowned cards out of ${allCards.length} total`);
    
    if (unownedCards.length === 0) {
      console.log('🃏 [getUnownedRandomCards] User owns all cards! Falling back to random cards.');
      return getRandomCards(count, false);
    }

    // Shuffle and pick random unowned cards
    const shuffled = [...unownedCards].sort(() => Math.random() - 0.5);
    const selected = shuffled.slice(0, Math.min(count, shuffled.length));
    
    console.log(`🃏 [getUnownedRandomCards] Selected ${selected.length} unowned cards:`, selected.map(c => c.name));
    
    return selected;
  }, [allCards, userCards, getRandomCards]);

  // Get random cards with weighted rarity, but GUARANTEE at least 1 new (unowned) card
  // This is used for daily card selection - follows same rules as level up but ensures discovery
  const getRandomCardsWithGuaranteedNew = useCallback((count = 5, isPremium = false) => {
    console.log(`🃏 [getRandomCardsWithGuaranteedNew] Requesting ${count} cards with guaranteed new. allCards.length: ${allCards.length}`);
    
    if (allCards.length === 0) {
      console.warn('🃏 [getRandomCardsWithGuaranteedNew] No cards available - allCards not loaded yet!');
      return [];
    }

    // Get IDs of all cards user owns
    const ownedCardIds = new Set(userCards.map(uc => uc.id || uc.card_id));
    
    // Separate cards into owned and unowned
    const unownedCards = allCards.filter(card => !ownedCardIds.has(card.id));
    const ownedCards = allCards.filter(card => ownedCardIds.has(card.id));
    
    console.log(`🃏 [getRandomCardsWithGuaranteedNew] ${unownedCards.length} unowned, ${ownedCards.length} owned cards`);

    // If user owns all cards, just use regular random cards
    if (unownedCards.length === 0) {
      console.log('🃏 [getRandomCardsWithGuaranteedNew] User owns all cards! Using regular random.');
      return getRandomCards(count, isPremium);
    }

    // Drop rate weights by rarity
    const rarityWeights = isPremium
      ? { 1: 25, 2: 25, 3: 20, 4: 18, 5: 12 }  // Premium: Better rare/legendary rates
      : { 1: 50, 2: 25, 3: 15, 4: 7, 5: 3 };   // Free: Standard rates

    const totalWeight = Object.values(rarityWeights).reduce((a, b) => a + b, 0);

    // Helper to select card from pool using weighted rarity
    const selectWeightedCard = (cardPool, usedIds) => {
      // Group pool by rarity
      const poolByRarity = {};
      cardPool.forEach(card => {
        const rarity = card.rarity || 1;
        if (!poolByRarity[rarity]) poolByRarity[rarity] = [];
        poolByRarity[rarity].push(card);
      });

      // Roll for rarity
      let roll = Math.random() * totalWeight;
      let selectedRarity = 1;

      for (const [rarity, weight] of Object.entries(rarityWeights)) {
        roll -= weight;
        if (roll <= 0) {
          selectedRarity = parseInt(rarity);
          break;
        }
      }

      // Get cards of selected rarity, excluding already used
      let available = (poolByRarity[selectedRarity] || []).filter(c => !usedIds.has(c.id));
      
      // Try adjacent rarities if none available
      if (available.length === 0) {
        for (let r = selectedRarity - 1; r >= 1; r--) {
          available = (poolByRarity[r] || []).filter(c => !usedIds.has(c.id));
          if (available.length > 0) break;
        }
      }
      if (available.length === 0) {
        for (let r = selectedRarity + 1; r <= 5; r++) {
          available = (poolByRarity[r] || []).filter(c => !usedIds.has(c.id));
          if (available.length > 0) break;
        }
      }
      
      // Fallback to any card in pool
      if (available.length === 0) {
        available = cardPool.filter(c => !usedIds.has(c.id));
      }

      if (available.length === 0) return null;
      
      const randomIndex = Math.floor(Math.random() * available.length);
      return available[randomIndex];
    };

    const selectedCards = [];
    const usedCardIds = new Set();

    // STEP 1: Guarantee at least 1 new (unowned) card first
    const guaranteedNew = selectWeightedCard(unownedCards, usedCardIds);
    if (guaranteedNew) {
      selectedCards.push(guaranteedNew);
      usedCardIds.add(guaranteedNew.id);
      console.log(`🃏 [getRandomCardsWithGuaranteedNew] Guaranteed new card: ${guaranteedNew.name}`);
    }

    // STEP 2: Fill remaining slots from ALL cards (owned + unowned) with weighted rarity
    while (selectedCards.length < count) {
      const card = selectWeightedCard(allCards, usedCardIds);
      if (!card) break; // No more cards available
      selectedCards.push(card);
      usedCardIds.add(card.id);
    }

    // Shuffle the results so guaranteed new isn't always first
    const shuffled = selectedCards.sort(() => Math.random() - 0.5);
    
    console.log(`🃏 [getRandomCardsWithGuaranteedNew] Final ${shuffled.length} cards:`, shuffled.map(c => `${c.name}${ownedCardIds.has(c.id) ? ' (owned)' : ' (NEW)'}`));
    
    return shuffled;
  }, [allCards, userCards, getRandomCards]);

  // Check if user has a specific card
  const hasCard = useCallback((cardId) => {
    return userCards.some(uc => uc.card_id === cardId);
  }, [userCards]);

  // Get count of a specific card
  const getCardCount = useCallback((cardId) => {
    const userCard = userCards.find(uc => uc.card_id === cardId);
    return userCard ? userCard.copies : 0;
  }, [userCards]);

  // Get total unique cards owned
  const getTotalUniqueCards = useCallback(() => {
    return userCards.length;
  }, [userCards]);

  // Get total cards including copies
  const getTotalCards = useCallback(() => {
    return userCards.reduce((total, uc) => total + (uc.copies || 1), 0);
  }, [userCards]);

  // Get completion percentage
  const getCompletionPercentage = useCallback(() => {
    if (allCards.length === 0) return 0;
    return Math.round((userCards.length / allCards.length) * 100);
  }, [userCards, allCards]);

  // Get cards grouped by rarity
  const getCardsByRarity = useCallback(() => {
    const grouped = { 1: [], 2: [], 3: [], 4: [], 5: [] };
    
    userCards.forEach(userCard => {
      const rarity = userCard.cards?.rarity || 1;
      if (grouped[rarity]) {
        grouped[rarity].push(userCard);
      }
    });
    
    return grouped;
  }, [userCards]);

  const value = {
    userCards,
    allCards,
    loading,
    error,
    loadUserCards,
    loadAllCards,
    addCard,
    updateCopies,
    removeCard,
    getFilteredCards,
    getRandomCards,
    getUnownedRandomCards,
    getRandomCardsWithGuaranteedNew,
    getGuaranteedHighRarityCards,
    hasCard,
    getCardCount,
    getTotalUniqueCards,
    getTotalCards,
    getCompletionPercentage,
    getCardsByRarity,
  };

  return (
    <CardContext.Provider value={value}>
      {children}
    </CardContext.Provider>
  );
};

export const useCards = () => {
  const context = useContext(CardContext);
  if (!context) {
    throw new Error('useCards must be used within a CardProvider');
  }
  return context;
};

export default CardContext;
