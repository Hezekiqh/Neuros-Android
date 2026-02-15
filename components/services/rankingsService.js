import { supabase } from '../Superbase/supabaseClient';

/**
 * Rankings Service for Power Rankings
 * Uses card_score from profiles table with daily snapshots
 */
export const rankingsService = {
  /**
   * Fetch top rankings directly from profiles using card_score
   * @param {number} limit - Number of rankings to fetch
   * @returns {Promise<Array>} Array of ranked profiles
   */
  async getTopRankings(limit = 50) {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, display_name, card_score, level, total_xp, rank_position, previous_rank, baseline_rank, baseline_captured_at')
        .order('card_score', { ascending: false })
        .gt('card_score', 0) // Only users with cards
        .limit(limit);
      
      if (error) throw error;
      
      // Get today's date for baseline validation
      const today = new Date().toISOString().split('T')[0];
      
      // Add rank position if not stored in DB (fallback)
      return data?.map((profile, index) => {
        // Only use previous_rank if baseline was captured today (meaning previous_rank is from yesterday)
        const hasValidBaseline = profile.baseline_captured_at === today;
        
        return {
          ...profile,
          user_id: profile.id,
          // Use stored rank_position if available, otherwise calculate
          rank_position: profile.rank_position || (index + 1),
          // Only include previous_rank if baseline is current
          previous_rank: hasValidBaseline ? profile.previous_rank : null,
          display_name: profile.display_name || profile.username || 'Anonymous',
        };
      }) || [];
    } catch (error) {
      console.error('Error fetching top rankings:', error);
      throw error;
    }
  },

  /**
   * Get current user's ranking
   * @param {string} userId - User ID to get ranking for
   * @returns {Promise<Object|null>} User's ranking info
   */
  async getUserRanking(userId) {
    if (!userId) return null;
    
    try {
      // First get the user's profile
      const { data: userProfile, error: profileError } = await supabase
        .from('profiles')
        .select('id, username, display_name, card_score, level, total_xp, rank_position, previous_rank, baseline_rank, baseline_captured_at')
        .eq('id', userId)
        .single();
      
      if (profileError) {
        if (profileError.code === 'PGRST116') return null; // No data found
        throw profileError;
      }
      if (!userProfile) return null;

      // Get today's date for baseline validation
      const today = new Date().toISOString().split('T')[0];
      const hasValidBaseline = userProfile.baseline_captured_at === today;

      // If rank_position is stored, use it
      if (userProfile.rank_position) {
        return {
          ...userProfile,
          user_id: userProfile.id,
          // Only include previous_rank if baseline is current
          previous_rank: hasValidBaseline ? userProfile.previous_rank : null,
          display_name: userProfile.display_name || userProfile.username || 'Anonymous',
        };
      }

      // Otherwise calculate rank on the fly
      const { count, error: countError } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .gt('card_score', userProfile.card_score || 0);
      
      if (countError) throw countError;

      return {
        ...userProfile,
        user_id: userProfile.id,
        rank_position: (count || 0) + 1,
        // Only include previous_rank if baseline is current
        previous_rank: hasValidBaseline ? userProfile.previous_rank : null,
        display_name: userProfile.display_name || userProfile.username || 'Anonymous',
      };
    } catch (error) {
      console.error('Error fetching user ranking:', error);
      throw error;
    }
  },

  /**
   * Get total number of ranked players
   * @returns {Promise<number>} Total player count with card_score > 0
   */
  async getTotalPlayers() {
    try {
      const { count, error } = await supabase
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .gt('card_score', 0);
      
      if (error) throw error;
      return count || 0;
    } catch (error) {
      console.error('Error getting total players:', error);
      return 0;
    }
  },

  /**
   * Get time until next refresh (midnight UTC)
   * @returns {number} Milliseconds until midnight UTC
   */
  getTimeUntilRefresh() {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setUTCHours(0, 0, 0, 0);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow - now;
  },

  /**
   * Format countdown time from milliseconds
   * @param {number} ms - Milliseconds
   * @returns {string} Formatted time "HH:MM:SS"
   */
  formatCountdown(ms) {
    if (ms < 0) return '00:00:00';
    const hours = Math.floor(ms / (1000 * 60 * 60));
    const minutes = Math.floor((ms % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((ms % (1000 * 60)) / 1000);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  },

  /**
   * Get rank change indicator
   * @param {number} current - Current rank position
   * @param {number} previous - Previous rank position
   * @returns {Object} { direction: 'up'|'down'|'same', change: number, color: string, icon: string }
   */
  getRankChange(current, previous) {
    if (!previous || previous === current) {
      return { direction: 'same', change: 0, color: '#888888', icon: 'minus' };
    }
    if (current < previous) {
      // Lower rank number = higher position = improved
      return { direction: 'up', change: previous - current, color: '#00ff88', icon: 'arrow-up' };
    }
    // Higher rank number = lower position = dropped
    return { direction: 'down', change: current - previous, color: '#ff4444', icon: 'arrow-down' };
  },

  /**
   * Get rank badge info for top 3
   * @param {number} position - Rank position
   * @returns {Object|null} { icon: string, color: string } or null
   */
  getRankBadge(position) {
    switch (position) {
      case 1:
        return { icon: 'crown', color: '#FFD700', label: '1st' }; // Gold
      case 2:
        return { icon: 'medal', color: '#C0C0C0', label: '2nd' }; // Silver
      case 3:
        return { icon: 'award', color: '#CD7F32', label: '3rd' }; // Bronze
      default:
        return null;
    }
  }
};

export default rankingsService;
