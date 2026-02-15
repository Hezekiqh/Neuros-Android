// hooks/useCompletionTracker.js
import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../Superbase/supabaseClient';

// Base routines that are always considered part of the daily schedule
const BASE_ROUTINES = ['Morning', 'Afternoon', 'Evening', 'Night'];

export const useCompletionTracker = (userId, routines, selectedDate) => {
  const [completionData, setCompletionData] = useState({
    today: { completed: 0, total: 0, percentage: 100 },
    selected: { completed: 0, total: 0, percentage: 100 },
  });

  const getScheduledRoutinesForDate = useCallback((date) => {
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    
    // Get active routines for the given day
    const activeRoutines = routines.filter(r => 
      r.active && r.repeat_days && r.repeat_days.includes(dayName)
    );

    // Add base routines, ensuring no duplicates by name
    const scheduledRoutines = [...activeRoutines];
    const routineNames = new Set(activeRoutines.map(r => r.name.toLowerCase()));

    BASE_ROUTINES.forEach(baseName => {
      if (!routineNames.has(baseName.toLowerCase())) {
        // Find the actual routine object for the base routine to get its real ID
        const baseRoutine = routines.find(r => r.name.toLowerCase() === baseName.toLowerCase());
        if (baseRoutine) {
          scheduledRoutines.push(baseRoutine);
        }
      }
    });

    return scheduledRoutines;
  }, [routines]);

  const calculateCompletionForDate = useCallback(async (date, scheduledRoutines) => {
    if (!userId || scheduledRoutines.length === 0) {
      return { completed: 0, total: scheduledRoutines.length, percentage: 100 };
    }

    try {
      const dateStr = date.toISOString().split('T')[0];
      
      const { data, error } = await supabase
        .from('routine_instances')
        .select('routine_id, status')
        .eq('user_id', userId)
        .eq('date', dateStr);

      if (error) throw error;

      const completedRoutineIds = new Set(data.filter(i => i.status === 'completed').map(i => i.routine_id));
      
      // Count completed routines from the scheduled list
      const completedCount = scheduledRoutines.filter(r => completedRoutineIds.has(r.id)).length;
      const totalCount = scheduledRoutines.length;
      const percentage = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 100;

      return { completed: completedCount, total: totalCount, percentage };
    } catch (error) {
      console.error(`Error calculating completion for ${date.toISOString().split('T')[0]}:`, error);
      return { completed: 0, total: scheduledRoutines.length, percentage: 0 };
    }
  }, [userId]);

  useEffect(() => {
    const updateCompletionData = async () => {
      const today = new Date();
      
      // Calculate for Today
      const todaysScheduled = getScheduledRoutinesForDate(today);
      const todayData = await calculateCompletionForDate(today, todaysScheduled);

      // Calculate for Selected Date
      const selectedScheduled = getScheduledRoutinesForDate(selectedDate);
      const selectedData = await calculateCompletionForDate(selectedDate, selectedScheduled);
      
      setCompletionData({
        today: todayData,
        selected: selectedData,
      });
    };

    if (userId && routines) {
      updateCompletionData();
    }
  }, [userId, routines, selectedDate, getScheduledRoutinesForDate, calculateCompletionForDate]);

  return completionData;
};
