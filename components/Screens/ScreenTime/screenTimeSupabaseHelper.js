/**
 * ScreenTime Supabase Helper
 * 
 * Handles all Supabase operations for screen time tracking
 * Syncs blocked/unblocked time, sessions, and activity logs
 */

import { supabase } from '../../Superbase/supabaseClient';

/**
 * Save daily blocking stats to Supabase
 * Called before daily reset to preserve historical data
 * 
 * @param {string} userId - User's UUID
 * @param {string} dateString - Date string (e.g., "Fri Dec 20 2025")
 * @param {number} blockedSeconds - Total seconds blocked that day
 * @param {number} unblockedSeconds - Total seconds unblocked that day
 * @param {object} additionalStats - Additional stats like sessions, pickups, etc.
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const saveDailyBlockingStatsToSupabase = async (
  userId, 
  dateString, 
  blockedSeconds, 
  unblockedSeconds,
  additionalStats = {}
) => {
  if (!userId) {
    console.warn('⚠️ No userId provided to saveDailyBlockingStatsToSupabase');
    return { success: false, error: 'No user ID' };
  }

  try {
    // Convert date string to ISO format (YYYY-MM-DD)
    const date = new Date(dateString);
    const isoDate = date.toISOString().split('T')[0];

    // Calculate totals and percentages
    const totalSeconds = blockedSeconds + unblockedSeconds;
    const blockedPercentage = totalSeconds > 0 
      ? Math.round((blockedSeconds / totalSeconds) * 100) 
      : 0;

    // Upsert to daily_screen_time table
    const { data, error } = await supabase
      .from('daily_screen_time')
      .upsert({
        user_id: userId,
        date: isoDate,
        blocked_seconds: blockedSeconds,
        unblocked_seconds: unblockedSeconds,
        total_seconds: totalSeconds,
        blocked_percentage: blockedPercentage,
        sessions_completed: additionalStats.sessionsCompleted || 0,
        unblock_count: additionalStats.unblockCount || 0,
        blocker_shown_count: additionalStats.blockerShownCount || 0,
        phone_pickups: additionalStats.phonePickups || 0,
        minutes_earned: additionalStats.minutesEarned || 0,
        minutes_used: additionalStats.minutesUsed || 0,
        actions_completed: additionalStats.actionsCompleted || 0,
        routines_completed: additionalStats.routinesCompleted || 0,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id,date',
        ignoreDuplicates: false,
      })
      .select()
      .single();

    if (error) {
      console.error('❌ Error saving daily blocking stats:', error);
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (error) {
    console.error('❌ Error in saveDailyBlockingStatsToSupabase:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Sync daily screen time stats to Supabase
 * Updates or inserts today's blocked/unblocked time
 * 
 * @param {string} userId - User's UUID
 * @param {object} stats - Daily stats object
 * @param {number} stats.blockedSeconds - Total seconds blocked today
 * @param {number} stats.unblockedSeconds - Total seconds unblocked today
 * @param {number} stats.sessionsStarted - Number of sessions started today
 * @param {number} stats.sessionsCompleted - Number of sessions completed today
 * @param {number} stats.unblockCount - Number of times unblocked today
 * @param {number} stats.blockerShownCount - Number of times blocker modal shown
 * @param {boolean} replaceMode - If true, replaces values instead of adding to them
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const syncDailyScreenTime = async (userId, stats, replaceMode = true) => {
  if (!userId) {
    console.warn('⚠️ No userId provided to syncDailyScreenTime');
    return { success: false, error: 'No user ID' };
  }

  try {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format


    // STEP 1: Fetch existing data for today (if any)
    const { data: existingData, error: fetchError } = await supabase
      .from('daily_screen_time')
      .select('*')
      .eq('user_id', userId)
      .eq('date', today)
      .single();

    if (fetchError && fetchError.code !== 'PGRST116') {
      // PGRST116 = no rows found (this is OK)
      throw fetchError;
    }

    // STEP 2: Calculate new totals
    // In replaceMode, we replace values directly; otherwise, we add to existing data
    let newBlockedSeconds, newUnblockedSeconds, newUnblockCount, newBlockerShownCount;
    
    if (replaceMode) {
      // Replace mode: use the stats values directly as the new totals
      newBlockedSeconds = Math.floor(stats.blockedSeconds || 0);
      newUnblockedSeconds = Math.floor(stats.unblockedSeconds || 0);
      newUnblockCount = stats.unblockCount || 0;
      newBlockerShownCount = stats.blockerShownCount || 0;
      
    } else {
      // Add mode: add to existing data (legacy behavior)
      const existingBlocked = existingData?.blocked_seconds || 0;
      const existingUnblocked = existingData?.unblocked_seconds || 0;
      const existingUnblockCount = existingData?.unblock_count || 0;
      const existingBlockerShownCount = existingData?.blocker_shown_count || 0;

      newBlockedSeconds = existingBlocked + Math.floor(stats.blockedSeconds || 0);
      newUnblockedSeconds = existingUnblocked + Math.floor(stats.unblockedSeconds || 0);
      newUnblockCount = existingUnblockCount + (stats.unblockCount || 0);
      newBlockerShownCount = existingBlockerShownCount + (stats.blockerShownCount || 0);

    }

    // STEP 3: Upsert with the combined totals
    const { data, error } = await supabase
      .from('daily_screen_time')
      .upsert({
        user_id: userId,
        date: today,
        blocked_seconds: newBlockedSeconds,
        unblocked_seconds: newUnblockedSeconds,
        sessions_started: stats.sessionsStarted || 0,
        sessions_completed: stats.sessionsCompleted || 0,
        total_session_minutes: Math.floor(newUnblockedSeconds / 60),
        unblock_count: newUnblockCount,
        blocker_shown_count: newBlockerShownCount,
        last_updated: new Date().toISOString(),
      }, {
        onConflict: 'user_id,date',
        ignoreDuplicates: false,
      })
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (error) {
    console.error('❌ Error syncing screen time:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Start a new screen time session in Supabase
 * 
 * @param {string} userId - User's UUID
 * @param {number} plannedDurationMinutes - How many minutes user requested
 * @param {number} blockedSecondsBefore - How long apps were blocked before starting session
 * @returns {Promise<{success: boolean, sessionId?: string, error?: string}>}
 */
export const startScreenTimeSession = async (userId, plannedDurationMinutes, blockedSecondsBefore = 0) => {
  console.log('🚀 [startScreenTimeSession] Called with:', {
    userId: userId ? `${userId.substring(0, 8)}...` : 'null',
    plannedDurationMinutes,
    blockedSecondsBefore,
  });

  if (!userId) {
    console.log('❌ [startScreenTimeSession] No user ID provided, skipping');
    return { success: false, error: 'No user ID' };
  }

  try {
    const sessionData = {
      user_id: userId,
      started_at: new Date().toISOString(),
      planned_duration_minutes: plannedDurationMinutes,
      blocked_seconds_before: blockedSecondsBefore,
    };
    
    console.log('📤 [startScreenTimeSession] Inserting into screen_time_sessions:', sessionData);

    const { data, error } = await supabase
      .from('screen_time_sessions')
      .insert(sessionData)
      .select()
      .single();

    if (error) {
      console.error('❌ [startScreenTimeSession] Supabase error:', error);
      return { success: false, error: error.message };
    }

    console.log('✅ [startScreenTimeSession] Session created successfully:', {
      sessionId: data.id,
      blocked_seconds_before: data.blocked_seconds_before,
    });
    return { success: true, sessionId: data.id, data };

  } catch (error) {
    console.error('❌ [startScreenTimeSession] Exception:', error);
    return { success: false, error: error.message };
  }
};

/**
 * End a screen time session in Supabase
 * 
 * @param {string} sessionId - Session UUID from Supabase
 * @param {boolean} endedEarly - Whether session was ended before time expired
 * @param {number} actualDurationSeconds - Actual duration in seconds
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const endScreenTimeSession = async (sessionId, endedEarly = false, actualDurationSeconds = null) => {
  console.log('⏹️ [endScreenTimeSession] Called with:', {
    sessionId: sessionId ? `${sessionId.substring(0, 8)}...` : 'null',
    endedEarly,
    actualDurationSeconds,
  });

  if (!sessionId) {
    console.log('❌ [endScreenTimeSession] No session ID provided, skipping');
    return { success: false, error: 'No session ID' };
  }

  try {
    const updateData = {
      ended_at: new Date().toISOString(),
      ended_early: endedEarly,
      actual_duration_seconds: actualDurationSeconds,
    };
    
    console.log('📤 [endScreenTimeSession] Updating session:', updateData);

    const { data, error } = await supabase
      .from('screen_time_sessions')
      .update(updateData)
      .eq('id', sessionId)
      .select()
      .single();

    if (error) {
      console.error('❌ [endScreenTimeSession] Supabase error:', error);
      return { success: false, error: error.message };
    }

    console.log('✅ [endScreenTimeSession] Session ended successfully:', data.id);
    return { success: true, data };

  } catch (error) {
    console.error('❌ [endScreenTimeSession] Exception:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Log blocker activity (when blocker modal is shown)
 * 
 * @param {string} userId - User's UUID
 * @param {string} appName - Name of the app that triggered blocker
 * @param {boolean} dismissed - Whether user dismissed or started session
 * @param {string} sessionStartedId - If user started session, the session UUID
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const logBlockerActivity = async (userId, appName = null, dismissed = false, sessionStartedId = null) => {
  if (!userId) {
    return { success: false, error: 'No user ID' };
  }

  try {
    const { data, error } = await supabase
      .from('blocker_activity_log')
      .insert({
        user_id: userId,
        app_name: appName,
        dismissed: dismissed,
        session_started_id: sessionStartedId,
        shown_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      console.error('❌ Error logging blocker activity:', error);
      return { success: false, error: error.message };
    }

    return { success: true, data };

  } catch (error) {
    console.error('❌ Exception in logBlockerActivity:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Get today's screen time stats from Supabase
 * 
 * @param {string} userId - User's UUID
 * @returns {Promise<{success: boolean, stats?: object, error?: string}>}
 */
export const getTodayScreenTimeStats = async (userId) => {
  if (!userId) {
    return { success: false, error: 'No user ID' };
  }

  try {
    const today = new Date().toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('daily_screen_time')
      .select('*')
      .eq('user_id', userId)
      .eq('date', today)
      .single();

    if (error) {
      // No data for today is not an error, just return zeros
      if (error.code === 'PGRST116') {
        return {
          success: true,
          stats: {
            blockedSeconds: 0,
            unblockedSeconds: 0,
            sessionsStarted: 0,
            sessionsCompleted: 0,
            unblockCount: 0,
          }
        };
      }
      return { success: false, error: error.message };
    }

    return {
      success: true,
      stats: {
        blockedSeconds: data.blocked_seconds,
        unblockedSeconds: data.unblocked_seconds,
        sessionsStarted: data.sessions_started,
        sessionsCompleted: data.sessions_completed,
        unblockCount: data.unblock_count,
      }
    };

  } catch (error) {
    return { success: false, error: error.message };
  }
};

/**
 * Get weekly screen time trends from Supabase
 * 
 * @param {string} userId - User's UUID
 * @returns {Promise<{success: boolean, trends?: array, error?: string}>}
 */
export const getWeeklyScreenTimeTrends = async (userId) => {
  if (!userId) {
    return { success: false, error: 'No user ID' };
  }

  try {
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const startDate = sevenDaysAgo.toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('daily_screen_time')
      .select('*')
      .eq('user_id', userId)
      .gte('date', startDate)
      .order('date', { ascending: false });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, trends: data };

  } catch (error) {
    return { success: false, error: error.message };
  }
};

/**
 * Fetches today's screen time statistics from Supabase.
 * @param {string} userId The user's ID.
 * @returns {object | null} The stats for today or null if not found.
 */
export const getTodayStatsFromSupabase = async (userId) => {
  if (!userId) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayDateString = today.toISOString().split('T')[0];

  try {
    const { data, error } = await supabase
      .from('daily_screen_time') // Corrected table name
      .select('blocked_seconds, unblocked_seconds, unblock_count') // Fetch both blocked and unblocked seconds
      .eq('user_id', userId)
      .eq('date', todayDateString)
      .single();

    if (error && error.code !== 'PGRST116') { // PGRST116 = no rows found
      throw error;
    }

    if (data) {
      return {
        blockedSeconds: data.blocked_seconds || 0,
        unblockedSeconds: data.unblocked_seconds || 0,
        unblockCount: data.unblock_count || 0,
      };
    }
    return null;
  } catch (error) {
    return null;
  }
};

// =====================================================
// BLOCKER COUNTERS TABLE FUNCTIONS
// =====================================================
// These functions sync the block/unblock counter values
// displayed on the ScreenTime screen to the blocker_counters table

/**
 * Sync blocker counter values to Supabase
 * Updates or inserts today's block/unblock time counters
 * 
 * @param {string} userId - User's UUID
 * @param {object} counters - Counter values
 * @param {number} counters.blockTimeSeconds - Total seconds apps blocked today
 * @param {number} counters.unblockTimeSeconds - Total seconds apps unblocked today
 * @param {boolean} counters.isBlockingActive - Whether blocking is currently active
 * @param {boolean} counters.isSessionActive - Whether an unblock session is active
 * @param {string} counters.blockTimeStartTimestamp - When current block timer started (ISO string)
 * @param {string} counters.unblockTimeStartTimestamp - When current unblock session started (ISO string)
 * @param {number} counters.currentSessionDurationSeconds - Duration of active session
 * @param {number} counters.longestBlockStreakSeconds - Longest block streak today
 * @returns {Promise<{success: boolean, data?: object, error?: string}>}
 */
export const syncBlockerCounters = async (userId, counters) => {
  if (!userId) {
    console.warn('⚠️ [BLOCKER_COUNTERS] No userId provided to syncBlockerCounters');
    return { success: false, error: 'No user ID' };
  }

  try {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD format

    // 🔍 DEBUG: Log all inputs
    console.log('🔍 [BLOCKER_COUNTERS] ========== SYNC DEBUG ==========');
    console.log('🔍 [BLOCKER_COUNTERS] userId passed:', userId);
    console.log('🔍 [BLOCKER_COUNTERS] userId type:', typeof userId);

    // ✅ FIX: Get the actual authenticated user ID from auth
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    const authUserId = user?.id;
    
    console.log('🔍 [BLOCKER_COUNTERS] Auth user ID:', authUserId);
    console.log('🔍 [BLOCKER_COUNTERS] User IDs match:', authUserId === userId);
    
    if (authError) {
      console.error('❌ [BLOCKER_COUNTERS] Auth error:', authError);
      return { success: false, error: 'Authentication error' };
    }
    
    if (!authUserId) {
      console.error('❌ [BLOCKER_COUNTERS] No authenticated user found');
      return { success: false, error: 'Not authenticated' };
    }
    
    // ✅ ALWAYS use the authenticated user ID to match RLS policy
    const finalUserId = authUserId;
    console.log('🔍 [BLOCKER_COUNTERS] Using user ID:', finalUserId);
    console.log('🔍 [BLOCKER_COUNTERS] date:', today);
    console.log('🔍 [BLOCKER_COUNTERS] counters:', JSON.stringify(counters, null, 2));

    const upsertData = {
      user_id: finalUserId,
      date: today,
      block_time_seconds: Math.floor(counters.blockTimeSeconds || 0),
      unblock_time_seconds: Math.floor(counters.unblockTimeSeconds || 0),
      is_blocking_active: counters.isBlockingActive || false,
      // Note: is_session_active column removed - not in database schema
      block_time_start_timestamp: counters.blockTimeStartTimestamp || null,
      unblock_time_start_timestamp: counters.unblockTimeStartTimestamp || null,
      current_session_duration_seconds: Math.floor(counters.currentSessionDurationSeconds || 0),
      longest_block_streak_seconds: Math.floor(counters.longestBlockStreakSeconds || 0),
      last_updated: new Date().toISOString(),
    };

    console.log('🔍 [BLOCKER_COUNTERS] Upsert data:', JSON.stringify(upsertData, null, 2));

    // Upsert the counter values
    const { data, error } = await supabase
      .from('blocker_counters')
      .upsert(upsertData, {
        onConflict: 'user_id,date',
        ignoreDuplicates: false,
      })
      .select()
      .single();

    if (error) {
      console.error('❌ [BLOCKER_COUNTERS] Supabase error:', JSON.stringify(error, null, 2));
      console.error('❌ [BLOCKER_COUNTERS] Error code:', error.code);
      console.error('❌ [BLOCKER_COUNTERS] Error message:', error.message);
      console.error('❌ [BLOCKER_COUNTERS] Error details:', error.details);
      console.error('❌ [BLOCKER_COUNTERS] Error hint:', error.hint);
      console.log('🔍 [BLOCKER_COUNTERS] ========== END DEBUG ==========');
      return { success: false, error: error.message };
    }

    console.log('✅ [BLOCKER_COUNTERS] Sync successful:', data);
    console.log('🔍 [BLOCKER_COUNTERS] ========== END DEBUG ==========');
    return { success: true, data };

  } catch (error) {
    console.error('❌ [BLOCKER_COUNTERS] Exception:', error);
    console.error('❌ [BLOCKER_COUNTERS] Exception message:', error.message);
    console.error('❌ [BLOCKER_COUNTERS] Exception stack:', error.stack);
    return { success: false, error: error.message };
  }
};

/**
 * Get today's blocker counter values from Supabase
 * 
 * @param {string} userId - User's UUID (optional - will use authenticated user if not provided)
 * @returns {Promise<{success: boolean, counters?: object, error?: string}>}
 */
export const getBlockerCounters = async (userId) => {
  try {
    // ✅ FIX: If no userId provided or doesn't match auth, get authenticated user
    let finalUserId = userId;
    
    if (!finalUserId) {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user?.id) {
        console.warn('⚠️ [BLOCKER_COUNTERS] Could not get authenticated user');
        return { success: false, error: 'Not authenticated' };
      }
      finalUserId = user.id;
    } else {
      // Verify the provided userId matches authenticated user
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user?.id) {
        console.warn('⚠️ [BLOCKER_COUNTERS] Could not verify authenticated user');
        return { success: false, error: 'Not authenticated' };
      }
      // If userId doesn't match, use authenticated user instead
      if (user.id !== userId) {
        console.warn('⚠️ [BLOCKER_COUNTERS] Provided userId does not match authenticated user, using authenticated user');
        finalUserId = user.id;
      }
    }

    const today = new Date().toISOString().split('T')[0];

    const { data, error } = await supabase
      .from('blocker_counters')
      .select('*')
      .eq('user_id', finalUserId)
      .eq('date', today)
      .single();

    if (error) {
      // No data for today is not an error, just return zeros
      if (error.code === 'PGRST116') {
        return {
          success: true,
          counters: {
            blockTimeSeconds: 0,
            unblockTimeSeconds: 0,
            isBlockingActive: false,
            isSessionActive: false, // Kept for local state compatibility
            blockTimeStartTimestamp: null,
            unblockTimeStartTimestamp: null,
            currentSessionDurationSeconds: 0,
            longestBlockStreakSeconds: 0,
            totalSessionsToday: 0,
          }
        };
      }
      console.error('❌ Error fetching blocker counters:', error);
      return { success: false, error: error.message };
    }

    return {
      success: true,
      counters: {
        blockTimeSeconds: data.block_time_seconds || 0,
        unblockTimeSeconds: data.unblock_time_seconds || 0,
        isBlockingActive: data.is_blocking_active || false,
        isSessionActive: false, // Column not in database, default to false for local state
        blockTimeStartTimestamp: data.block_time_start_timestamp,
        unblockTimeStartTimestamp: data.unblock_time_start_timestamp,
        currentSessionDurationSeconds: data.current_session_duration_seconds || 0,
        longestBlockStreakSeconds: data.longest_block_streak_seconds || 0,
        totalSessionsToday: data.total_sessions_today || 0,
      }
    };

  } catch (error) {
    console.error('❌ Exception in getBlockerCounters:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Log a blocker counter event (block start/end, unblock start/end)
 * 
 * @param {string} userId - User's UUID (optional - will use authenticated user if not provided)
 * @param {string} eventType - 'block_start', 'block_end', 'unblock_start', 'unblock_end'
 * @param {number} durationSeconds - Duration in seconds (for end events)
 * @param {number} totalBlockSeconds - Total block seconds at time of event
 * @param {number} totalUnblockSeconds - Total unblock seconds at time of event
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const logBlockerCounterEvent = async (userId, eventType, durationSeconds = null, totalBlockSeconds = 0, totalUnblockSeconds = 0) => {
  try {
    // ✅ FIX: Get authenticated user to ensure RLS compliance
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user?.id) {
      return { success: false, error: 'Not authenticated' };
    }
    
    const finalUserId = user.id;

    const { data, error } = await supabase
      .from('blocker_counter_events')
      .insert({
        user_id: finalUserId,
        event_type: eventType,
        duration_seconds: durationSeconds,
        total_block_seconds: totalBlockSeconds,
        total_unblock_seconds: totalUnblockSeconds,
        event_timestamp: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      console.error('❌ Error logging blocker counter event:', error);
      return { success: false, error: error.message };
    }

    return { success: true, data };

  } catch (error) {
    console.error('❌ Exception in logBlockerCounterEvent:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Increment session count for today
 * Called when a new unblock session starts
 * 
 * @param {string} userId - User's UUID (optional - will use authenticated user if not provided)
 * @returns {Promise<{success: boolean, error?: string}>}
 */
export const incrementSessionCount = async (userId) => {
  try {
    // ✅ FIX: Get authenticated user to ensure RLS compliance
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user?.id) {
      return { success: false, error: 'Not authenticated' };
    }
    
    const finalUserId = user.id;
    const today = new Date().toISOString().split('T')[0];

    // First, get or create today's counter row
    const { data: existing, error: fetchError } = await supabase
      .from('blocker_counters')
      .select('total_sessions_today')
      .eq('user_id', finalUserId)
      .eq('date', today)
      .single();

    if (fetchError && fetchError.code !== 'PGRST116') {
      throw fetchError;
    }

    const currentCount = existing?.total_sessions_today || 0;

    // Upsert with incremented count
    const { data, error } = await supabase
      .from('blocker_counters')
      .upsert({
        user_id: finalUserId,
        date: today,
        total_sessions_today: currentCount + 1,
        last_updated: new Date().toISOString(),
      }, {
        onConflict: 'user_id,date',
        ignoreDuplicates: false,
      })
      .select()
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (error) {
    console.error('❌ Error incrementing session count:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Save a block window record when the app blocker is turned off
 * This records the duration of how long apps were blocked before turning off
 * Used to calculate average block windows and top 10 longest blocks
 * 
 * @param {string} userId - User's UUID
 * @param {number} blockedSeconds - How many seconds apps were blocked
 * @returns {Promise<{success: boolean, sessionId?: string, error?: string}>}
 */
export const saveBlockWindowOnToggleOff = async (userId, blockedSeconds) => {
  console.log('🛑 [saveBlockWindowOnToggleOff] Called with:', {
    userId: userId ? `${userId.substring(0, 8)}...` : 'null',
    blockedSeconds,
  });

  if (!userId) {
    console.log('❌ [saveBlockWindowOnToggleOff] No user ID provided, skipping');
    return { success: false, error: 'No user ID' };
  }

  // Only save if there was actual blocked time (at least 1 second)
  if (!blockedSeconds || blockedSeconds < 1) {
    console.log('⏭️ [saveBlockWindowOnToggleOff] No blocked seconds to save, skipping block window record');
    return { success: true, skipped: true };
  }

  try {
    const sessionData = {
      user_id: userId,
      started_at: new Date().toISOString(),
      ended_at: new Date().toISOString(),
      planned_duration_minutes: 0, // No actual session
      actual_duration_seconds: 0, // No actual session duration
      blocked_seconds_before: blockedSeconds, // The block window duration we're tracking
      ended_early: false,
    };

    console.log('📤 [saveBlockWindowOnToggleOff] Inserting block window into screen_time_sessions:', sessionData);

    // Insert a screen_time_session record to track this block window
    // We use a special "toggle_off" type session with no actual session (0 duration)
    const { data, error } = await supabase
      .from('screen_time_sessions')
      .insert(sessionData)
      .select()
      .single();

    if (error) {
      console.error('❌ [saveBlockWindowOnToggleOff] Supabase error:', error);
      return { success: false, error: error.message };
    }

    console.log('✅ [saveBlockWindowOnToggleOff] Block window saved successfully:', {
      sessionId: data.id,
      blocked_seconds_before: data.blocked_seconds_before,
    });
    return { success: true, sessionId: data.id, data };

  } catch (error) {
    console.error('❌ [saveBlockWindowOnToggleOff] Exception:', error);
    return { success: false, error: error.message };
  }
};
