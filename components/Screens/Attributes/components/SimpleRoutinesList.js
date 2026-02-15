// SimpleRoutinesList.js - Minimal Clean Routines Component
// Created: December 3, 2025
// Purpose: Rebuild after complexity debugging - ONE component, direct Supabase calls
// Styled to match RoutineCard.js design

import React, { useState, useEffect, useCallback } from 'react';
import { 
  View, 
  Text, 
  TouchableOpacity, 
  Alert, 
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { supabase } from '../../../Superbase/supabaseClient';

const LOCATION_ICONS = {
  home: 'home',
  work: 'briefcase',
  school: 'graduation-cap',
  out: 'walking',
  gym: 'dumbbell',
  other: 'map-marker-alt',
};

export default function SimpleRoutinesList({ 
  userId, 
  currentBackground,
  onXPEarned,
}) {
  // Get theme from currentBackground prop
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(26, 26, 26, 0.85)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };
  
  const [routines, setRoutines] = useState([]);
  const [completedIds, setCompletedIds] = useState([]);
  const [completionCounts, setCompletionCounts] = useState({}); // Track counts for repeatable
  const [selectedRoutine, setSelectedRoutine] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [loading, setLoading] = useState(true);

  // Colors
  const accentColor = currentBackground?.accentColor || '#00fff7';
  const completeColor = '#00ff88';

  // Format time for display in 12-hour format
  const formatTime = (timeStr) => {
    if (!timeStr) return '';
    let [hours, minutes] = timeStr.split(':');
    let hour = parseInt(hours, 10);
    let ampm = hour >= 12 ? 'PM' : 'AM';
    let displayHour = hour % 12;
    if (displayHour === 0) displayHour = 12;
    
    if (minutes === '00') {
      return `${displayHour} ${ampm}`;
    }
    return `${displayHour}:${minutes} ${ampm}`;
  };

  // Load data on mount and when userId changes
  useEffect(() => {
    if (userId) {
      loadData();
    }
  }, [userId]);

  const loadData = useCallback(async () => {
    if (!userId) return;
    
    try {
      const dayOfWeek = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
      const today = new Date().toISOString().split('T')[0];
      
      
      // Load ALL active routines first, then filter by day in JS
      const { data: routineData, error: routineError } = await supabase
        .from('routines')
        .select('*')
        .eq('user_id', userId)
        .eq('is_active', true)
        .neq('type', 'distraction')
        .order('start_time', { ascending: true });
      
      if (routineError) {
        console.error('❌ [SimpleRoutinesList] Error loading routines:', routineError);
      }
      
      // Filter routines by today's day (client-side)
      const todaysRoutines = (routineData || []).filter(routine => {
        const days = routine.active_days || [];
        return Array.isArray(days) && days.includes(dayOfWeek);
      });
      
      
      // Load completed routine instances for today (including counts for repeatable)
      const { data: completedData, error: completedError } = await supabase
        .from('routine_instances')
        .select('routine_id')
        .eq('user_id', userId)
        .eq('date', today)
        .eq('status', 'completed');
      
      if (completedError) {
        console.error('❌ [SimpleRoutinesList] Error loading completed routines:', completedError);
      }
      
      // Calculate completion counts for repeatable routines
      const counts = {};
      (completedData || []).forEach(c => {
        counts[c.routine_id] = (counts[c.routine_id] || 0) + 1;
      });
      
      // Get unique completed IDs
      const uniqueCompletedIds = [...new Set((completedData || []).map(c => c.routine_id))];
      
      setRoutines(todaysRoutines);
      setCompletedIds(uniqueCompletedIds);
      setCompletionCounts(counts);
    } catch (error) {
      console.error('❌ [SimpleRoutinesList] Error in loadData:', error);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const handleComplete = async (routine) => {
    const isCompleted = completedIds.includes(routine.id);
    const currentCount = completionCounts[routine.id] || 0;
    
    // For non-repeatable, do nothing if already completed
    if (isCompleted && !routine.is_repeatable) {
      // Open modal on long press, not on tap
      return;
    }
    
    // For repeatable, check if max (5) reached
    if (routine.is_repeatable && currentCount >= 5) {
      Alert.alert('Max Completions', 'You\'ve completed this routine 5 times today!');
      return;
    }
    
    try {
      const today = new Date().toISOString().split('T')[0];
      const now = new Date().toISOString();
      
      // Insert into routine_instances
      const { error: instanceError } = await supabase
        .from('routine_instances')
        .insert({
          user_id: userId,
          routine_id: routine.id,
          date: today,
          status: 'completed',
          completed_at: now,
        });
      
      if (instanceError) {
        console.error('❌ Error completing routine:', instanceError);
        Alert.alert('Error', 'Failed to complete routine. Please try again.');
        return;
      }
      
      // Log to activity_log for XP tracking
      const xpEarned = routine.xp_reward || 100;
      await supabase.from('activity_log').insert({
        user_id: userId,
        activity_type_id: 'routine',
        reference_id: routine.id,
        title: routine.name,
        xp_earned: xpEarned,
        completed_at: now,
        completion_date: today,
        location: routine.location || 'home',
      });
      
      // Callback for XP animation/update
      if (onXPEarned) {
        onXPEarned(xpEarned, routine.name);
      }
      
      // Refresh data
      loadData();
      
      // Close modal after completion
      setShowModal(false);
      setSelectedRoutine(null);
      
    } catch (error) {
      console.error('❌ Error in handleComplete:', error);
      Alert.alert('Error', 'Something went wrong. Please try again.');
    }
  };

  const handleReset = async () => {
    if (!selectedRoutine) return;
    
    try {
      const today = new Date().toISOString().split('T')[0];
      
      await supabase
        .from('routine_instances')
        .delete()
        .eq('user_id', userId)
        .eq('routine_id', selectedRoutine.id)
        .eq('date', today);
      
      setShowModal(false);
      setSelectedRoutine(null);
      loadData();
      Alert.alert('Reset', 'Routine reset. XP preserved!');
    } catch (error) {
      console.error('❌ Error in handleReset:', error);
      Alert.alert('Error', 'Something went wrong.');
    }
  };

  const handleFullUndo = async () => {
    if (!selectedRoutine) return;
    
    try {
      const today = new Date().toISOString().split('T')[0];
      
      await supabase
        .from('routine_instances')
        .delete()
        .eq('user_id', userId)
        .eq('routine_id', selectedRoutine.id)
        .eq('date', today);
      
      await supabase
        .from('activity_log')
        .delete()
        .eq('user_id', userId)
        .eq('reference_id', selectedRoutine.id)
        .eq('completion_date', today)
        .eq('activity_type_id', 'routine');
      
      setShowModal(false);
      setSelectedRoutine(null);
      loadData();
      Alert.alert('Undone', 'Routine undone and XP removed.');
    } catch (error) {
      console.error('❌ Error in handleFullUndo:', error);
      Alert.alert('Error', 'Something went wrong.');
    }
  };

  // Render a single routine card (EXACT COPY from RoutineCard.js)
  const RoutineCard = ({ item }) => {
    const isCompleted = completedIds.includes(item.id);
    const completionCount = completionCounts[item.id] || 0;
    
    // Get category info
    const category = { 
      icon: item.type === 'protocol' ? 'shield-check' : 'clipboard',
      color: currentBackground?.accentColor || accentColor,
      name: item.type?.toUpperCase() || 'ROUTINE'
    };
    
    // Card colors from theme
    const cardBorderColor = theme?.cardBorder || '#333';
    const cardBackgroundColor = theme?.cardBg || '#1a1a1a';
    const cardGlowStyle = {
      shadowColor: theme?.cardShadow || '#000',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.15,
      shadowRadius: 12,
      elevation: 4,
    };
    
    return (
      <View style={[
        styles.card,
        {
          borderColor: cardBorderColor,
          backgroundColor: cardBackgroundColor,
          opacity: isCompleted ? 0.9 : 1,
          ...cardGlowStyle,
        },
      ]}>
        {/* Header - The main tap target */}
        <TouchableOpacity 
          style={[styles.header, isCompleted && styles.headerCompleted]}
          onPress={() => {
            setSelectedRoutine(item);
            setShowModal(true);
          }}
          activeOpacity={0.7}
        >
          <View style={styles.headerLeft}>
            {/* Time Window Display */}
            <View style={styles.timeWindow}>
              <Text style={[
                styles.timeText, 
                { 
                  color: theme?.textPrimary || '#fff',
                  textShadowColor: (currentBackground?.accentColor || '#00fff7'),
                  textShadowOffset: { width: 0, height: 0 },
                  textShadowRadius: 4,
                }
              ]}>
                {formatTime(item.start_time)}
              </Text>
              <Text style={[
                styles.timeText, 
                { 
                  color: theme?.textSecondary || '#888',
                  fontSize: 13,
                  opacity: 0.8,
                  textShadowColor: (currentBackground?.accentColor || '#00fff7'),
                  textShadowOffset: { width: 0, height: 0 },
                  textShadowRadius: 4,
                }
              ]}>
                {formatTime(item.end_time)}
              </Text>
            </View>
            <View style={styles.headerInfo}>
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 4 }}>
                {isCompleted && (
                  <FontAwesome5 
                    name="check-circle" 
                    solid 
                    size={16} 
                    color="#00ff88" 
                    style={{ marginRight: 8, opacity: 0.9 }} 
                  />
                )}
                <Text style={[
                  styles.routineName, 
                  { 
                    color: theme?.textPrimary || '#fff',
                    textShadowColor: (currentBackground?.accentColor || '#00fff7'),
                    textShadowOffset: { width: 0, height: 0 },
                    textShadowRadius: 4,
                    textDecorationLine: isCompleted ? 'line-through' : 'none',
                    opacity: isCompleted ? 0.9 : 1,
                  }
                ]}>
                  {item.name}
                </Text>
              </View>
              
              {/* Pills Container for Category and Location */}
              <View style={styles.pillsContainer}>
                {/* Category Pill */}
                {category && category.name && (
                  <View style={[styles.pill, { 
                    backgroundColor: category.color + '20',
                    borderColor: category.color + '40',
                  }]}>
                    <FontAwesome5 
                      name={category.icon || 'clipboard'} 
                      size={11} 
                      color={category.color}
                      style={styles.pillIcon}
                    />
                    <Text style={[styles.pillText, { color: category.color }]} numberOfLines={1}>
                      {category.name}
                    </Text>
                  </View>
                )}
                
                {/* Location Pill */}
                {item.location && LOCATION_ICONS[item.location] && (
                  <View style={[styles.pill, { 
                    backgroundColor: currentBackground?.accentColor + '20' || accentColor + '20',
                    borderColor: currentBackground?.accentColor + '40' || accentColor + '40',
                  }]}>
                    <FontAwesome5 
                      name={LOCATION_ICONS[item.location]} 
                      size={11} 
                      color={currentBackground?.accentColor || accentColor}
                      style={styles.pillIcon}
                    />
                    <Text style={[styles.pillText, { color: currentBackground?.accentColor || accentColor }]} numberOfLines={1}>
                      {item.location.toUpperCase()}
                    </Text>
                  </View>
                )}

                {/* Repeatable Pill */}
                {item.is_repeatable && (
                  <View style={[styles.pill, { 
                    backgroundColor: '#9b59b6' + '20',
                    borderColor: '#9b59b6' + '40',
                  }]}>
                    <FontAwesome5 
                      name={'redo'} 
                      size={11} 
                      color={'#9b59b6'}
                      style={styles.pillIcon}
                    />
                    <Text style={[styles.pillText, { color: '#9b59b6' }]} numberOfLines={1}>
                      REP
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>
          <View style={styles.headerRight}>
            {/* Chevron - showing modal is always available */}
            <View style={styles.stepsDropdownButton}>
              <FontAwesome5 
                name="chevron-down" 
                size={16} 
                color="#ffffff"
              />
            </View>
          </View>
        </TouchableOpacity>

        {/* Repeatable Completions Tracker */}
        {item.is_repeatable && (
          <View style={styles.repeatableTracker}>
            {Array.from({ length: 5 }).map((_, i) => (
              <View
                key={i}
                style={[
                  styles.repDot,
                  {
                    backgroundColor: i < completionCount ? completeColor : 'rgba(255,255,255,0.1)',
                    borderColor: i < completionCount ? completeColor : currentBackground?.accentColor + '30' || accentColor + '30',
                  },
                ]}
              />
            ))}
          </View>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={accentColor} />
        <Text style={styles.loadingText}>Loading routines...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {routines.length === 0 ? (
        <View style={styles.emptyContainer}>
          <FontAwesome5 name="clipboard-list" size={48} color="#444" />
          <Text style={styles.emptyText}>No routines for today</Text>
          <Text style={styles.emptySubtext}>Add routines to get started!</Text>
        </View>
      ) : (
        <View style={styles.listContainer}>
          {routines.map((item) => (
            <RoutineCard key={item.id} item={item} />
          ))}
        </View>
      )}
      
      {/* Options Modal */}
      {showModal && selectedRoutine && (
        <View style={styles.modalOverlay}>
          <TouchableOpacity 
            style={styles.modalBackdrop} 
            activeOpacity={1} 
            onPress={() => setShowModal(false)}
          />
          <View style={[styles.modal, { backgroundColor: theme?.cardBg || '#111' }]}>
            <Text style={[styles.modalTitle, { color: theme?.textPrimary || '#fff' }]}>
              {selectedRoutine.name}
            </Text>
            
            {completedIds.includes(selectedRoutine.id) ? (
              <>
                <View style={[styles.completedBadgeModal, { backgroundColor: completeColor + '20' }]}>
                  <FontAwesome5 name="check-circle" size={14} color={completeColor} />
                  <Text style={[styles.completedBadgeText, { color: completeColor }]}>
                    Completed Today
                  </Text>
                </View>
            
                <TouchableOpacity 
                  style={styles.modalButton} 
                  onPress={handleReset}
                  activeOpacity={0.7}
                >
                  <FontAwesome5 name="redo" size={16} color="#ff9500" />
                  <View style={styles.modalButtonText}>
                    <Text style={styles.resetText}>RESET ROUTINE</Text>
                    <Text style={styles.subtitle}>Mark incomplete, keep XP earned</Text>
                  </View>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={styles.modalButton} 
                  onPress={handleFullUndo}
                  activeOpacity={0.7}
                >
                  <FontAwesome5 name="undo" size={16} color="#ff4444" />
                  <View style={styles.modalButtonText}>
                    <Text style={styles.undoText}>FULL UNDO</Text>
                    <Text style={styles.subtitle}>Remove completion and XP</Text>
                  </View>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity 
                style={styles.modalButton} 
                onPress={() => handleComplete(selectedRoutine)}
                activeOpacity={0.7}
              >
                <FontAwesome5 name="check-circle" solid size={16} color={completeColor} />
                <View style={styles.modalButtonText}>
                  <Text style={[styles.resetText, { color: completeColor }]}>COMPLETE ROUTINE</Text>
                  <Text style={styles.subtitle}>Mark this routine as done for today</Text>
                </View>
              </TouchableOpacity>
            )}
            
            <TouchableOpacity 
              style={[styles.modalButton, styles.cancelButton]} 
              onPress={() => setShowModal(false)}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelText}>CANCEL</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: 'transparent',
    paddingHorizontal: 16,
  },
  listContainer: {
    paddingBottom: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50,
  },
  loadingText: {
    color: '#888',
    marginTop: 12,
    fontSize: 14,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyText: { 
    color: '#666', 
    textAlign: 'center', 
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
  },
  emptySubtext: {
    color: '#444',
    textAlign: 'center',
    fontSize: 14,
    marginTop: 8,
  },
  
  // Card Styles (OPTIMIZED FOR READABILITY)
  card: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'visible',
    marginBottom: 16,
    minHeight: 90,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 5,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    minHeight: 90,
  },
  headerCompleted: {
    opacity: 0.9,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  timeWindow: {
    flexDirection: 'column',
    alignItems: 'flex-end',
    justifyContent: 'center',
    marginRight: 16,
    minWidth: 70,
    maxWidth: 70,
  },
  timeText: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.3,
    lineHeight: 20,
  },
  headerInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  routineName: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.3,
    lineHeight: 24,
    color: '#fff',
  },
  pillsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 5,
  },
  pillIcon: {
    marginRight: 2,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepsDropdownButton: {
    padding: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  // Repeatable Tracker (from RoutineCard.js)
  repeatableTracker: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
  },
  repDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
  },
  
  // Modal Styles
  modalOverlay: {
    position: 'absolute',
    top: 0, 
    left: 0, 
    right: 0, 
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0, 
    left: 0, 
    right: 0, 
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.85)',
  },
  modal: {
    width: '85%',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#333',
    zIndex: 1,
  },
  modalTitle: { 
    fontSize: 20, 
    fontWeight: 'bold', 
    marginBottom: 16,
    textAlign: 'center',
  },
  completedBadgeModal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 20,
  },
  completedBadgeText: {
    fontSize: 14,
    fontWeight: '600',
  },
  modalButton: { 
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderBottomWidth: 1, 
    borderBottomColor: '#333',
    gap: 12,
  },
  modalButtonText: {
    flex: 1,
  },
  resetText: { 
    color: '#ff9500', 
    fontSize: 16, 
    fontWeight: '700',
  },
  undoText: { 
    color: '#ff4444', 
    fontSize: 16, 
    fontWeight: '700',
  },
  cancelText: { 
    color: '#888', 
    fontSize: 16,
    textAlign: 'center',
    fontWeight: '600',
  },
  cancelButton: {
    borderBottomWidth: 0,
    marginTop: 8,
    justifyContent: 'center',
  },
  subtitle: { 
    color: '#666', 
    fontSize: 12, 
    marginTop: 2,
  },
});
