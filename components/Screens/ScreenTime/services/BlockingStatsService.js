import { supabase } from '../../../Superbase/supabaseClient';
import AsyncStorage from '@react-native-async-storage/async-storage';

const CACHE_KEY = 'blocking_stats_cache';

class BlockingStatsService {
  constructor() {
    this.userId = null;
    this.todayRecord = null;
    this.listeners = [];
  }

  // Initialize with user ID
  async init(userId) {
    console.log('🔧 [BlockingStatsService] init() called with userId:', userId);
    this.userId = userId;
    if (!userId) {
      console.warn('⚠️ [BlockingStatsService] init() called with null/undefined userId!');
      return;
    }
    await this.loadOrCreateTodayRecord();
    console.log('🔧 [BlockingStatsService] After init, todayRecord:', this.todayRecord ? 'EXISTS' : 'NULL');
  }

  // Get today's date string (YYYY-MM-DD) in LOCAL timezone
  getTodayDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Load or create today's blocking record
  async loadOrCreateTodayRecord() {
    if (!this.userId) {
      console.warn('⚠️ [BlockingStatsService] loadOrCreateTodayRecord: No userId set!');
      return null;
    }

    const today = this.getTodayDateString();
    console.log('🔍 [BlockingStatsService] Loading record for date:', today, 'user:', this.userId);

    try {
      // ✅ Verify authenticated user matches the userId we're using
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError) {
        console.error('❌ [BlockingStatsService] Auth error:', authError.message);
      }
      const authUserId = user?.id;
      console.log('🔍 [BlockingStatsService] Auth check - authUserId:', authUserId, 'this.userId:', this.userId);
      
      if (authUserId && authUserId !== this.userId) {
        console.warn('⚠️ [BlockingStatsService] userId mismatch! Using auth userId instead.');
        this.userId = authUserId;
      }

      // Try to fetch existing record
      let { data, error } = await supabase
        .from('blocking_sessions')
        .select('*')
        .eq('user_id', this.userId)
        .eq('session_date', today)
        .single();

      console.log('🔍 [BlockingStatsService] Query result - data:', data ? 'EXISTS' : 'NULL', 'error:', error?.code || 'none');

      if (error && error.code === 'PGRST116') {
        // No record exists for today - check yesterday's state to inherit blocking status
        console.log('[BlockingStatsService] No record for today, checking yesterday...');
        
        // Get yesterday's date
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
        
        // Check yesterday's record
        const { data: yesterdayData } = await supabase
          .from('blocking_sessions')
          .select('is_blocking_active')
          .eq('user_id', this.userId)
          .eq('session_date', yesterdayStr)
          .single();
        
        // ✅ FIX: For new sign-ins, default to NOT blocking (so all time since midnight = unblocked)
        // Only inherit blocking state if yesterday's record exists
        const inheritedBlockingActive = yesterdayData?.is_blocking_active ?? false;
        const now = new Date();
        const nowISO = now.toISOString();
        
        // ✅ CRITICAL: Get midnight timestamp for accurate "time since start of day" tracking
        const midnight = new Date(now);
        midnight.setHours(0, 0, 0, 0);
        const midnightISO = midnight.toISOString();
        
        console.log(`[BlockingStatsService] Creating today's record with inherited blocking: ${inheritedBlockingActive}`);
        console.log(`[BlockingStatsService] Midnight: ${midnightISO}, Now: ${nowISO}`);
        
        const { data: newData, error: insertError } = await supabase
          .from('blocking_sessions')
          .insert({
            user_id: this.userId,
            session_date: today,
            is_blocking_active: inheritedBlockingActive,
            // ✅ FIX: If blocking, start from NOW. If NOT blocking, start from MIDNIGHT
            // This ensures all time since midnight is counted as unblocked for new users
            blocking_started_at: inheritedBlockingActive ? nowISO : null,
            unblocking_started_at: inheritedBlockingActive ? null : midnightISO,
            total_blocked_seconds_today: 0,
            total_unblocked_seconds_today: 0,
          })
          .select()
          .single();

        if (insertError) {
          console.error('❌ [BlockingStatsService] Error creating record:', insertError.message, insertError.code);
          console.error('❌ [BlockingStatsService] Full error:', JSON.stringify(insertError));
          return await this.loadFromCache();
        }
        data = newData;
        console.log(`✅ [BlockingStatsService] Created today's record, blocking_started_at: ${data.blocking_started_at}`);
      } else if (error) {
        console.error('❌ [BlockingStatsService] Error loading record:', error.message, error.code);
        console.error('❌ [BlockingStatsService] Full error:', JSON.stringify(error));
        return await this.loadFromCache();
      }

      // ✅ FAILSAFE: Check if timestamps are from before today and fix them
      data = await this.validateAndFixTimestamps(data);

      this.todayRecord = data;
      console.log('✅ [BlockingStatsService] todayRecord set:', {
        blocking_started_at: data?.blocking_started_at,
        unblocking_started_at: data?.unblocking_started_at,
        is_blocking_active: data?.is_blocking_active,
        total_blocked_seconds: data?.total_blocked_seconds_today,
        total_unblocked_seconds: data?.total_unblocked_seconds_today,
      });
      await this.cacheLocally(data);
      return data;
    } catch (err) {
      console.error('[BlockingStatsService] Exception:', err);
      // Try to load from cache
      return await this.loadFromCache();
    }
  }

  // ✅ FAILSAFE: Validate timestamps and fix any that are before midnight today
  async validateAndFixTimestamps(record) {
    if (!record) return record;
    
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const midnightISO = midnight.toISOString();
    const midnightTimestamp = midnight.getTime();
    const nowISO = new Date().toISOString();
    const MAX_SECONDS_IN_DAY = 86400;
    
    let needsUpdate = false;
    const updates = {};
    
    // Check blocking_started_at
    if (record.blocking_started_at) {
      const blockStartTime = new Date(record.blocking_started_at).getTime();
      if (blockStartTime < midnightTimestamp) {
        console.warn(`⚠️ [BlockingStatsService] FIXING: blocking_started_at (${record.blocking_started_at}) is before midnight today!`);
        updates.blocking_started_at = midnightISO;
        needsUpdate = true;
      }
    }
    
    // Check unblocking_started_at
    if (record.unblocking_started_at) {
      const unblockStartTime = new Date(record.unblocking_started_at).getTime();
      if (unblockStartTime < midnightTimestamp) {
        console.warn(`⚠️ [BlockingStatsService] FIXING: unblocking_started_at (${record.unblocking_started_at}) is before midnight today!`);
        updates.unblocking_started_at = midnightISO;
        needsUpdate = true;
      }
    }
    
    // ✅ FAILSAFE: Check if total_blocked_seconds_today or total_unblocked_seconds_today exceed 24 hours
    if (record.total_blocked_seconds_today > MAX_SECONDS_IN_DAY) {
      console.warn(`⚠️ [BlockingStatsService] FIXING: total_blocked_seconds_today (${record.total_blocked_seconds_today}) exceeds 24h! Resetting to 0.`);
      updates.total_blocked_seconds_today = 0;
      needsUpdate = true;
    }
    
    if (record.total_unblocked_seconds_today > MAX_SECONDS_IN_DAY) {
      console.warn(`⚠️ [BlockingStatsService] FIXING: total_unblocked_seconds_today (${record.total_unblocked_seconds_today}) exceeds 24h! Resetting to 0.`);
      updates.total_unblocked_seconds_today = 0;
      needsUpdate = true;
    }
    
    // If we need to fix timestamps, update the database
    if (needsUpdate) {
      console.log('[BlockingStatsService] 🔧 Fixing corrupted data in database...', updates);
      
      try {
        const { data: fixedData, error } = await supabase
          .from('blocking_sessions')
          .update(updates)
          .eq('id', record.id)
          .select()
          .single();
        
        if (error) {
          console.error('[BlockingStatsService] Error fixing data:', error);
          // Apply fixes locally even if DB update fails
          return { ...record, ...updates };
        }
        
        console.log('[BlockingStatsService] ✅ Data fixed in database');
        return fixedData;
      } catch (err) {
        console.error('[BlockingStatsService] Exception fixing data:', err);
        return { ...record, ...updates };
      }
    }
    
    return record;
  }

  // Cache locally for offline support
  async cacheLocally(record) {
    try {
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({
        ...record,
        cachedAt: Date.now(),
      }));
    } catch (err) {
      console.error('[BlockingStatsService] Cache error:', err);
    }
  }

  // Load from local cache
  async loadFromCache() {
    try {
      const cached = await AsyncStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        // Only use cache if it's from today
        if (parsed.session_date === this.getTodayDateString()) {
          this.todayRecord = parsed;
          return parsed;
        }
      }
    } catch (err) {
      console.error('[BlockingStatsService] Load cache error:', err);
    }
    return null;
  }

  // START BLOCKING - Save timestamp
  async startBlocking() {
    if (!this.userId) return { success: false, error: 'No user' };

    const now = new Date();
    const nowISO = now.toISOString();
    const today = this.getTodayDateString();
    
    // ✅ FAILSAFE: Get midnight for clamping
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    const midnightTimestamp = midnight.getTime();
    const secondsSinceMidnight = this.getSecondsSinceMidnight();

    try {
      // First, finalize any unblocked time
      let unblockedSecondsToAdd = 0;
      if (this.todayRecord?.unblocking_started_at) {
        let unblockedStart = new Date(this.todayRecord.unblocking_started_at).getTime();
        
        // ✅ FAILSAFE: Clamp to midnight if timestamp is before today
        if (unblockedStart < midnightTimestamp) {
          console.warn(`⚠️ [BlockingStatsService] startBlocking: unblocking_started_at is before midnight, clamping`);
          unblockedStart = midnightTimestamp;
        }
        
        unblockedSecondsToAdd = Math.floor((Date.now() - unblockedStart) / 1000);
        
        // ✅ FAILSAFE: Cap to seconds since midnight
        unblockedSecondsToAdd = Math.min(unblockedSecondsToAdd, secondsSinceMidnight);
        unblockedSecondsToAdd = Math.max(0, unblockedSecondsToAdd);
      }

      // ✅ FAILSAFE: Cap total to 24 hours
      let newTotalUnblocked = (this.todayRecord?.total_unblocked_seconds_today || 0) + unblockedSecondsToAdd;
      newTotalUnblocked = Math.min(newTotalUnblocked, 86400);

      const { data, error } = await supabase
        .from('blocking_sessions')
        .upsert({
          user_id: this.userId,
          session_date: today,
          blocking_started_at: nowISO,
          unblocking_started_at: null, // Clear unblock timestamp
          is_blocking_active: true,
          total_unblocked_seconds_today: newTotalUnblocked,
          total_blocked_seconds_today: Math.min(this.todayRecord?.total_blocked_seconds_today || 0, 86400),
        }, {
          onConflict: 'user_id,session_date',
        })
        .select()
        .single();

      if (error) {
        console.error('[BlockingStatsService] startBlocking error:', error);
        // Still update local cache for offline support
        this.todayRecord = {
          ...this.todayRecord,
          blocking_started_at: nowISO,
          unblocking_started_at: null,
          is_blocking_active: true,
          total_unblocked_seconds_today: newTotalUnblocked,
        };
        await this.cacheLocally(this.todayRecord);
        this.notifyListeners();
        return { success: true, data: this.todayRecord, offline: true };
      }

      this.todayRecord = data;
      await this.cacheLocally(data);
      this.notifyListeners();

      console.log('[BlockingStatsService] ✅ Blocking started at:', nowISO, '- added', unblockedSecondsToAdd, 'unblocked seconds');
      return { success: true, data };
    } catch (err) {
      console.error('[BlockingStatsService] startBlocking exception:', err);
      return { success: false, error: err.message };
    }
  }

  // STOP BLOCKING - Calculate elapsed and save
  async stopBlocking() {
    if (!this.userId) return { success: false, error: 'No user' };

    const now = new Date();
    const nowISO = now.toISOString();
    const today = this.getTodayDateString();
    
    // ✅ FAILSAFE: Get midnight for clamping
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    const midnightTimestamp = midnight.getTime();
    const secondsSinceMidnight = this.getSecondsSinceMidnight();

    try {
      // Calculate blocked seconds from this session
      let blockedSecondsToAdd = 0;
      if (this.todayRecord?.blocking_started_at) {
        let blockStart = new Date(this.todayRecord.blocking_started_at).getTime();
        
        // ✅ FAILSAFE: Clamp to midnight if timestamp is before today
        if (blockStart < midnightTimestamp) {
          console.warn(`⚠️ [BlockingStatsService] stopBlocking: blocking_started_at is before midnight, clamping`);
          blockStart = midnightTimestamp;
        }
        
        blockedSecondsToAdd = Math.floor((Date.now() - blockStart) / 1000);
        
        // ✅ FAILSAFE: Cap to seconds since midnight
        blockedSecondsToAdd = Math.min(blockedSecondsToAdd, secondsSinceMidnight);
        blockedSecondsToAdd = Math.max(0, blockedSecondsToAdd);
      }

      // ✅ FAILSAFE: Cap total to 24 hours
      let newTotalBlocked = (this.todayRecord?.total_blocked_seconds_today || 0) + blockedSecondsToAdd;
      newTotalBlocked = Math.min(newTotalBlocked, 86400);

      const { data, error } = await supabase
        .from('blocking_sessions')
        .upsert({
          user_id: this.userId,
          session_date: today,
          blocking_started_at: null, // Clear block timestamp
          unblocking_started_at: nowISO, // Start tracking unblocked time
          is_blocking_active: false,
          total_blocked_seconds_today: newTotalBlocked,
          total_unblocked_seconds_today: Math.min(this.todayRecord?.total_unblocked_seconds_today || 0, 86400),
        }, {
          onConflict: 'user_id,session_date',
        })
        .select()
        .single();

      if (error) {
        console.error('[BlockingStatsService] stopBlocking error:', error);
        // Still update local cache for offline support
        this.todayRecord = {
          ...this.todayRecord,
          blocking_started_at: null,
          unblocking_started_at: nowISO,
          is_blocking_active: false,
          total_blocked_seconds_today: newTotalBlocked,
        };
        await this.cacheLocally(this.todayRecord);
        this.notifyListeners();
        return { success: true, data: this.todayRecord, blockedSecondsAdded: blockedSecondsToAdd, offline: true };
      }

      this.todayRecord = data;
      await this.cacheLocally(data);
      this.notifyListeners();

      console.log('[BlockingStatsService] ✅ Blocking stopped. Added', blockedSecondsToAdd, 'seconds');
      return { success: true, data, blockedSecondsAdded: blockedSecondsToAdd };
    } catch (err) {
      console.error('[BlockingStatsService] stopBlocking exception:', err);
      return { success: false, error: err.message };
    }
  }

  // Helper: Get seconds since midnight (how long today has been so far)
  getSecondsSinceMidnight() {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setHours(0, 0, 0, 0);
    return Math.floor((now.getTime() - midnight.getTime()) / 1000);
  }

  // GET CURRENT STATS - Calculate live totals (always adds up to time since midnight)
  getCurrentStats() {
    if (!this.todayRecord) {
      // Only log this occasionally to avoid console spam (log every 10 seconds)
      if (!this._lastNoRecordLog || Date.now() - this._lastNoRecordLog > 10000) {
        console.warn('⚠️ [BlockingStatsService] getCurrentStats: todayRecord is null!');
        this._lastNoRecordLog = Date.now();
      }
      return {
        blockedSeconds: 0,
        unblockedSeconds: 0,
        totalSeconds: 0,
        blockedPercentage: 0,
        unblockedPercentage: 0,
        isBlocking: false,
        secondsSinceMidnight: this.getSecondsSinceMidnight(),
      };
    }

    let blockedSeconds = this.todayRecord.total_blocked_seconds_today || 0;
    let unblockedSeconds = this.todayRecord.total_unblocked_seconds_today || 0;

    // Add current session time - ONLY ONE should tick at a time!
    const now = Date.now();
    const isBlocking = this.todayRecord.is_blocking_active;
    
    // ✅ FAILSAFE: Get midnight timestamp to ensure we never count time from before today
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const midnightTimestamp = midnight.getTime();
    const secondsSinceMidnight = this.getSecondsSinceMidnight();

    // ✅ FIX: Use mutually exclusive conditions - only add live time to ONE timer
    if (isBlocking && this.todayRecord.blocking_started_at) {
      let blockStart = new Date(this.todayRecord.blocking_started_at).getTime();
      
      // ✅ FAILSAFE: If blocking_started_at is before midnight today, clamp to midnight
      // This prevents showing 23+ hours of blocked time when the timestamp is from yesterday
      if (blockStart < midnightTimestamp) {
        console.warn('⚠️ [BlockingStatsService] blocking_started_at is before midnight! Clamping to midnight.');
        blockStart = midnightTimestamp;
      }
      
      let liveBlockedSeconds = Math.max(0, Math.floor((now - blockStart) / 1000));
      
      // ✅ FAILSAFE: Live blocked seconds can NEVER exceed time since midnight
      liveBlockedSeconds = Math.min(liveBlockedSeconds, secondsSinceMidnight);
      
      blockedSeconds += liveBlockedSeconds;
      // DO NOT add any live time to unblockedSeconds when blocking is active
    } else if (!isBlocking && this.todayRecord.unblocking_started_at) {
      let unblockStart = new Date(this.todayRecord.unblocking_started_at).getTime();
      
      // ✅ FAILSAFE: If unblocking_started_at is before midnight today, clamp to midnight
      if (unblockStart < midnightTimestamp) {
        console.warn('⚠️ [BlockingStatsService] unblocking_started_at is before midnight! Clamping to midnight.');
        unblockStart = midnightTimestamp;
      }
      
      let liveUnblockedSeconds = Math.max(0, Math.floor((now - unblockStart) / 1000));
      
      // ✅ FAILSAFE: Live unblocked seconds can NEVER exceed time since midnight
      liveUnblockedSeconds = Math.min(liveUnblockedSeconds, secondsSinceMidnight);
      
      unblockedSeconds += liveUnblockedSeconds;
      // DO NOT add any live time to blockedSeconds when unblocking is active
    }
    
    // ✅ CRITICAL FAILSAFE: Total can NEVER exceed seconds since midnight
    // This is the ultimate sanity check - blocked + unblocked <= time that has passed today
    const maxPossibleSeconds = secondsSinceMidnight;
    
    if (blockedSeconds > maxPossibleSeconds) {
      console.warn(`⚠️ [BlockingStatsService] blockedSeconds (${blockedSeconds}) exceeds time since midnight (${maxPossibleSeconds})! Capping.`);
      blockedSeconds = maxPossibleSeconds;
    }
    
    if (unblockedSeconds > maxPossibleSeconds) {
      console.warn(`⚠️ [BlockingStatsService] unblockedSeconds (${unblockedSeconds}) exceeds time since midnight (${maxPossibleSeconds})! Capping.`);
      unblockedSeconds = maxPossibleSeconds;
    }
    
    // ✅ FAILSAFE: If blocked + unblocked somehow exceeds time since midnight, scale them down
    const totalRaw = blockedSeconds + unblockedSeconds;
    if (totalRaw > maxPossibleSeconds) {
      console.warn(`⚠️ [BlockingStatsService] Total (${totalRaw}) exceeds time since midnight (${maxPossibleSeconds})! Scaling down.`);
      const scale = maxPossibleSeconds / totalRaw;
      blockedSeconds = Math.floor(blockedSeconds * scale);
      unblockedSeconds = maxPossibleSeconds - blockedSeconds; // Ensure they add up exactly
    }

    // ✅ NORMALIZE: Ensure blocked + unblocked = seconds since midnight
    // This accounts for any gaps (app not running, etc.)
    const rawTotalAfterCap = blockedSeconds + unblockedSeconds;
    
    // If there's a gap (time unaccounted for), distribute it PROPORTIONALLY
    // This prevents the bug where toggling the blocker causes all time to flip
    if (rawTotalAfterCap < secondsSinceMidnight && rawTotalAfterCap > 0) {
      const gap = secondsSinceMidnight - rawTotalAfterCap;
      // Distribute gap proportionally based on existing ratio
      const blockedRatio = blockedSeconds / rawTotalAfterCap;
      const unblockedRatio = unblockedSeconds / rawTotalAfterCap;
      blockedSeconds += Math.round(gap * blockedRatio);
      unblockedSeconds += Math.round(gap * unblockedRatio);
      
      // Ensure they still add up to exactly secondsSinceMidnight
      const newTotal = blockedSeconds + unblockedSeconds;
      if (newTotal !== secondsSinceMidnight) {
        // Adjust whichever is larger to fix rounding
        if (blockedSeconds >= unblockedSeconds) {
          blockedSeconds = secondsSinceMidnight - unblockedSeconds;
        } else {
          unblockedSeconds = secondsSinceMidnight - blockedSeconds;
        }
      }
    } else if (rawTotalAfterCap === 0 && secondsSinceMidnight > 0) {
      // If no data at all, assign based on current state (this only happens at the very start)
      if (this.todayRecord.is_blocking_active) {
        blockedSeconds = secondsSinceMidnight;
      } else {
        unblockedSeconds = secondsSinceMidnight;
      }
    }
    
    // For end of day (24 hours = 86400 seconds), cap at 24h
    const totalSeconds = Math.min(blockedSeconds + unblockedSeconds, 86400);
    
    // Recalculate to ensure they don't exceed totalSeconds
    if (blockedSeconds + unblockedSeconds > totalSeconds) {
      const ratio = totalSeconds / (blockedSeconds + unblockedSeconds);
      blockedSeconds = Math.floor(blockedSeconds * ratio);
      unblockedSeconds = totalSeconds - blockedSeconds;
    }
    
    // Calculate percentages based on time since midnight (or 24h max)
    const baseForPercentage = Math.min(secondsSinceMidnight, 86400);
    let blockedPercentage = 0;
    let unblockedPercentage = 0;
    
    if (baseForPercentage > 0) {
      blockedPercentage = Math.round((blockedSeconds / baseForPercentage) * 100);
      unblockedPercentage = Math.round((unblockedSeconds / baseForPercentage) * 100);
      
      // ✅ FIX: Ensure minimum 1% if there's any blocked/unblocked time
      // This prevents showing 0% when you have actual time recorded
      if (blockedSeconds > 0 && blockedPercentage === 0) {
        blockedPercentage = 1;
        // Adjust unblocked to compensate
        unblockedPercentage = 99;
      } else if (unblockedSeconds > 0 && unblockedPercentage === 0) {
        unblockedPercentage = 1;
        // Adjust blocked to compensate
        blockedPercentage = 99;
      } else {
        // Ensure percentages add up to 100% (only if we didn't already adjust)
        if (blockedPercentage + unblockedPercentage !== 100) {
          // Adjust the larger one to make them sum to 100
          if (blockedPercentage >= unblockedPercentage) {
            blockedPercentage = 100 - unblockedPercentage;
          } else {
            unblockedPercentage = 100 - blockedPercentage;
          }
        }
      }
    } else if (this.todayRecord.is_blocking_active) {
      // New user with blocking enabled - they're 100% blocked (no unblock time yet)
      blockedPercentage = 100;
      unblockedPercentage = 0;
    }

    return {
      blockedSeconds,
      unblockedSeconds,
      totalSeconds,
      blockedPercentage,
      unblockedPercentage,
      isBlocking: this.todayRecord.is_blocking_active,
      secondsSinceMidnight, // ✅ Expose this for debugging
    };
  }

  // SYNC ON APP OPEN - Reconcile timestamps
  async syncOnAppOpen(localBlockingActive = null) {
    if (!this.userId) return;

    console.log('[BlockingStatsService] 🔄 Syncing on app open...');
    await this.loadOrCreateTodayRecord();

    // ✅ FIX: If local state says blocking is active but DB doesn't have a timestamp,
    // start tracking now! This handles scenarios where the DB state got out of sync.
    if (localBlockingActive === true && this.todayRecord && !this.todayRecord.blocking_started_at) {
      console.log('[BlockingStatsService] ⚠️ Local blocking active but no DB timestamp - fixing...');
      await this.startBlocking();
    } else if (localBlockingActive === false && this.todayRecord?.is_blocking_active) {
      console.log('[BlockingStatsService] ⚠️ Local blocking inactive but DB says active - fixing...');
      await this.stopBlocking();
    }

    // If blocking was active when app closed, time has been accumulating via timestamp!
    // No action needed - getCurrentStats() calculates it from blocking_started_at

    this.notifyListeners();
  }

  // ✅ SAVE DAILY HISTORY - Archive the day's results before midnight reset
  // At end of day, times are normalized to add up to exactly 24 hours (86400 seconds)
  async saveDailyHistory(dateString = null) {
    if (!this.userId) return { success: false, error: 'No user' };

    const targetDate = dateString || this.getTodayDateString();
    const SECONDS_IN_DAY = 86400; // 24 hours
    
    try {
      // Get the final stats for the day
      const stats = this.getCurrentStats();
      
      // ✅ NORMALIZE TO 24 HOURS: Ensure blocked + unblocked = 86400 seconds
      let finalBlockedSeconds = stats.blockedSeconds;
      let finalUnblockedSeconds = stats.unblockedSeconds;
      const rawTotal = finalBlockedSeconds + finalUnblockedSeconds;
      
      if (rawTotal > 0 && rawTotal !== SECONDS_IN_DAY) {
        // Scale proportionally to 24 hours
        const scaleFactor = SECONDS_IN_DAY / rawTotal;
        finalBlockedSeconds = Math.round(finalBlockedSeconds * scaleFactor);
        finalUnblockedSeconds = SECONDS_IN_DAY - finalBlockedSeconds; // Ensure exact 24h
      } else if (rawTotal === 0) {
        // No data - assign all to current state
        if (this.todayRecord?.is_blocking_active) {
          finalBlockedSeconds = SECONDS_IN_DAY;
          finalUnblockedSeconds = 0;
        } else {
          finalBlockedSeconds = 0;
          finalUnblockedSeconds = SECONDS_IN_DAY;
        }
      }
      
      // Calculate final percentages (will always add to 100%)
      const finalBlockedPercentage = Math.round((finalBlockedSeconds / SECONDS_IN_DAY) * 100);
      const finalUnblockedPercentage = 100 - finalBlockedPercentage;
      
      console.log(`[BlockingStatsService] 📊 Saving daily history for ${targetDate}:`, {
        rawBlocked: stats.blockedSeconds,
        rawUnblocked: stats.unblockedSeconds,
        normalizedBlocked: finalBlockedSeconds,
        normalizedUnblocked: finalUnblockedSeconds,
        total: finalBlockedSeconds + finalUnblockedSeconds,
      });

      // Upsert to daily_blocking_history table
      const { data, error } = await supabase
        .from('daily_blocking_history')
        .upsert({
          user_id: this.userId,
          date: targetDate,
          total_blocked_seconds: finalBlockedSeconds,
          total_unblocked_seconds: finalUnblockedSeconds,
          total_tracked_seconds: SECONDS_IN_DAY, // Always 24 hours
          blocked_percentage: finalBlockedPercentage,
          unblocked_percentage: finalUnblockedPercentage,
          final_state: this.todayRecord?.is_blocking_active ? 'blocking' : 'unblocked',
          saved_at: new Date().toISOString(),
        }, {
          onConflict: 'user_id,date',
        })
        .select()
        .single();

      if (error) {
        console.error('[BlockingStatsService] saveDailyHistory error:', error);
        // If table doesn't exist, try to create it
        if (error.code === '42P01') {
          console.log('[BlockingStatsService] Table does not exist, skipping...');
          return { success: false, error: 'Table not created yet' };
        }
        return { success: false, error: error.message };
      }

      console.log(`[BlockingStatsService] ✅ Daily history saved for ${targetDate}`);
      return { success: true, data };
    } catch (err) {
      console.error('[BlockingStatsService] saveDailyHistory exception:', err);
      return { success: false, error: err.message };
    }
  }

  // ✅ GET HISTORICAL STATS - Retrieve past daily records
  async getHistoricalStats(days = 30) {
    if (!this.userId) return [];

    try {
      const { data, error } = await supabase
        .from('daily_blocking_history')
        .select('*')
        .eq('user_id', this.userId)
        .order('date', { ascending: false })
        .limit(days);

      if (error) {
        console.error('[BlockingStatsService] getHistoricalStats error:', error);
        return [];
      }

      return data || [];
    } catch (err) {
      console.error('[BlockingStatsService] getHistoricalStats exception:', err);
      return [];
    }
  }

  // ✅ SYNC CURRENT TIMERS TO SUPABASE - Update live values in DB
  async syncCurrentTimersToSupabase() {
    if (!this.userId || !this.todayRecord) return { success: false, error: 'No data' };

    const stats = this.getCurrentStats();
    const today = this.getTodayDateString();

    try {
      const { data, error } = await supabase
        .from('blocking_sessions')
        .update({
          total_blocked_seconds_today: stats.blockedSeconds,
          total_unblocked_seconds_today: stats.unblockedSeconds,
          last_synced_at: new Date().toISOString(),
        })
        .eq('user_id', this.userId)
        .eq('session_date', today)
        .select()
        .single();

      if (error) {
        console.error('[BlockingStatsService] syncCurrentTimersToSupabase error:', error);
        return { success: false, error: error.message };
      }

      // ✅ FIX: DON'T reset timestamps locally - just update the totals
      // Resetting timestamps causes bugs where blocking time is lost on toggle
      this.todayRecord = {
        ...this.todayRecord,
        total_blocked_seconds_today: stats.blockedSeconds,
        total_unblocked_seconds_today: stats.unblockedSeconds,
        // Keep existing timestamps - they will be managed by start/stopBlocking
      };

      await this.cacheLocally(this.todayRecord);
      
      console.log('[BlockingStatsService] ✅ Synced timers to Supabase:', {
        blocked: stats.blockedSeconds,
        unblocked: stats.unblockedSeconds,
      });

      return { success: true, data };
    } catch (err) {
      console.error('[BlockingStatsService] syncCurrentTimersToSupabase exception:', err);
      return { success: false, error: err.message };
    }
  }

  // ✅ MIDNIGHT TRANSITION - Save history and reset for new day
  async handleMidnightTransition(yesterdayDateString) {
    console.log(`[BlockingStatsService] 🌙 Handling midnight transition from ${yesterdayDateString}...`);
    
    // First, save the previous day's history
    await this.saveDailyHistory(yesterdayDateString);
    
    // Then load/create today's record (this will inherit blocking state)
    await this.loadOrCreateTodayRecord();
    
    this.notifyListeners();
    
    return { success: true };
  }

  // Subscribe to changes
  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  notifyListeners() {
    const stats = this.getCurrentStats();
    this.listeners.forEach(listener => listener(stats));
  }

  // Get blocking state (for restoring on app open)
  isCurrentlyBlocking() {
    return this.todayRecord?.is_blocking_active || false;
  }

  // ✅ RESET TIMERS TO ZERO - Reset blocked/unblocked time counters for today
  // When reset, all time since midnight goes to "Unblocked" (user chose to start fresh)
  async resetTimersToZero() {
    if (!this.userId) {
      console.error('[BlockingStatsService] Cannot reset: no user ID');
      return { success: false, error: 'No user ID' };
    }

    const today = this.getTodayDateString();
    const now = new Date().toISOString();
    const isCurrentlyBlocking = this.todayRecord?.is_blocking_active ?? true;
    
    // Calculate time since midnight - this will become "unblocked" time
    const secondsSinceMidnight = this.getSecondsSinceMidnight();

    console.log(`[BlockingStatsService] 🔄 Resetting timers - ${secondsSinceMidnight}s since midnight goes to Unblocked...`);

    try {
      // Reset the counters: all time since midnight goes to Unblocked
      const { data, error } = await supabase
        .from('blocking_sessions')
        .upsert({
          user_id: this.userId,
          session_date: today,
          total_blocked_seconds_today: 0, // Blocked starts at 0
          total_unblocked_seconds_today: secondsSinceMidnight, // All time since midnight is "unblocked"
          is_blocking_active: isCurrentlyBlocking,
          // Start fresh from NOW: if blocking is active, start counting blocked time now
          blocking_started_at: isCurrentlyBlocking ? now : null,
          unblocking_started_at: isCurrentlyBlocking ? null : now,
        }, {
          onConflict: 'user_id,session_date',
        })
        .select()
        .single();

      if (error) {
        console.error('[BlockingStatsService] Reset error:', error);
        return { success: false, error: error.message };
      }

      // Update local record
      this.todayRecord = data;
      await this.cacheLocally(data);
      
      // Notify listeners of the change
      this.notifyListeners();

      console.log('[BlockingStatsService] ✅ Timers reset successfully - Blocked: 0, Unblocked:', secondsSinceMidnight);
      return { success: true, data };
    } catch (err) {
      console.error('[BlockingStatsService] Reset exception:', err);
      return { success: false, error: err.message };
    }
  }
}

// Export singleton instance
export default new BlockingStatsService();
