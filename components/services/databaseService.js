// services/databaseService.js
import { supabase } from '../Superbase/supabaseClient';

export const DatabaseService = {
  // User Profile
  async getUserProfile(userId) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    
    return { data, error };
  },

  async updateProfile(userId, updates) {
    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userId);
    
    return { data, error };
  },

  // Attributes
  async getUserAttributes(userId) {
    const { data, error } = await supabase
      .from('user_attributes')
      .select('*')
      .eq('user_id', userId)
      .eq('is_active', true);
    
    return { data, error };
  },

  async saveAttribute(userId, attributeData) {
    const { data, error } = await supabase
      .from('user_attributes')
      .upsert({
        user_id: userId,
        ...attributeData
      });
    
    return { data, error };
  },

  // Logs
  async addLog(userId, logData) {
    const { data, error } = await supabase
      .from('logs')
      .insert({
        user_id: userId,
        ...logData
      });
    
    // Update XP if log was successful
    if (!error && logData.attribute_id && logData.xp_earned) {
      await this.updateAttributeXP(userId, logData.attribute_id, logData.xp_earned);
      await this.updateUserXP(userId, logData.xp_earned);
    }
    
    return { data, error };
  },

  async getUserLogs(userId, limit = 50) {
    const { data, error } = await supabase
      .from('logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);
    
    return { data, error };
  },

  // XP Management
  async updateAttributeXP(userId, attributeId, xpToAdd) {
    const { data, error } = await supabase.rpc('increment_attribute_xp', {
      p_user_id: userId,
      p_attribute_id: attributeId,
      p_xp: xpToAdd
    });
    
    return { data, error };
  },

  async updateUserXP(userId, xpToAdd) {
    const { data, error } = await supabase.rpc('increment_user_xp', {
      p_user_id: userId,
      p_xp: xpToAdd
    });
    
    return { data, error };
  },

  // Settings
  async getUserSettings(userId) {
    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', userId)
      .single();
    
    return { data, error };
  },

  async updateSettings(userId, settings) {
    const { data, error } = await supabase
      .from('user_settings')
      .update(settings)
      .eq('user_id', userId);
    
    return { data, error };
  },

  // Activity Types
  async deleteActivityTypes(typeIds) {
    const { data, error } = await supabase
      .from('activity_types')
      .delete()
      .in('id', typeIds);
    
    return { data, error };
  },

  // Streaks
  async updateStreak(userId, attributeId) {
    const { data, error } = await supabase.rpc('update_streak', {
      p_user_id: userId,
      p_attribute_id: attributeId
    });
    
    return { data, error };
  }
};