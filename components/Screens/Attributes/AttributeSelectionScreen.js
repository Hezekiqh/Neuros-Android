import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert, Modal, FlatList, Switch } from 'react-native';
import { useBackground } from '../../BackgroundContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { useScreenTime } from '../ScreenTime/ScreenTimeContext';
import { Ionicons } from '@expo/vector-icons';

export default function ScreenTimeScreen() {
  const { currentBackground } = useBackground();
  const {
    bankedMinutes,
    isSessionActive,
    sessionRemainingSeconds,
    todayStats,
    blockedApps,
    isBlockingActive,
    blockingPaused,
    pauseEndTime,
    showBlocker,
    currentBlockedApp,
    startSession,
    endSession,
    extendSession,
    getSessionTimeRemaining,
    selectAppsToBlock,
    toggleBlocking,
    pauseBlocking,
    dismissBlocker,
  } = useScreenTime();

  const [minutesToUnlock, setMinutesToUnlock] = useState('30');
  const [view, setView] = useState('main');

  const timeRemaining = getSessionTimeRemaining();

  const handleSelectApps = async () => {
    try {
      const result = await selectAppsToBlock();
      
      if (result.success) {
        Alert.alert(
          'Apps Selected',
          `${result.count} app${result.count !== 1 ? 's' : ''} will be blocked when no session is active.` +
          (result.categories > 0 ? `\n\n${result.categories} app categories also selected.` : '')
        );
      } else {
        Alert.alert('Error', result.error || 'Failed to select apps');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to open app selector');
      console.error('App selection error:', error);
    }
  };

  const handleStartSession = async () => {
    const minutes = parseInt(minutesToUnlock);
    if (isNaN(minutes) || minutes <= 0) {
      Alert.alert('Invalid Input', 'Please enter a valid number of minutes');
      return;
    }

    if (minutes > bankedMinutes) {
      Alert.alert(
        'Not Enough Minutes',
        `You need ${minutes} minutes but only have ${bankedMinutes} banked.\n\nComplete actions and routines to earn more!`
      );
      return;
    }

    const result = await startSession(minutes);
    if (result.success) {
      setView('active');
      Alert.alert(
        'Session Started!',
        `You have ${minutes} minutes of screen time.\n\nTimer ends at ${result.sessionEndsAt.toLocaleTimeString()}`
      );
    }
  };

  const handleExtendSession = () => {
    Alert.prompt(
      'Extend Session',
      `You have ${bankedMinutes} minutes banked.\n\nHow many minutes would you like to add?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Add',
          onPress: async (value) => {
            const minutes = parseInt(value);
            if (isNaN(minutes) || minutes <= 0) {
              Alert.alert('Invalid Input', 'Please enter a valid number');
              return;
            }

            const result = await extendSession(minutes);
            if (result.success) {
              Alert.alert('Session Extended!', `Added ${minutes} more minutes to your session.`);
            } else {
              Alert.alert('Error', result.error);
            }
          }
        }
      ],
      'plain-text',
      '15'
    );
  };

  const handleEndSession = () => {
    Alert.alert(
      'End Session?',
      'Are you sure you want to end your screen time session early?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End Session',
          style: 'destructive',
          onPress: async () => {
            await endSession();
            setView('main');
            Alert.alert('Session Ended', 'Your screen time session has been ended.');
          }
        }
      ]
    );
  };

  // Auto-switch to active view when session starts
  useEffect(() => {
    if (isSessionActive && view === 'main') {
      setView('active');
    }
  }, [isSessionActive]);

  const renderMainView = () => (
    <>
      {/* Banked Minutes Display */}
      <View style={[styles.bankCard, { borderColor: currentBackground.accentColor }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          {/* Removed wallet icon */}
          <Text style={[styles.bankLabel, { color: currentBackground.accentColor + '80', marginRight: 0 }]}>
            BANKED SCREEN TIME
          </Text>
        </View>
        <View style={styles.bankValueContainer}>
          <Text style={[styles.bankValue, { color: currentBackground.accentColor }]}>
            {bankedMinutes}
          </Text>
          <Text style={[styles.bankUnit, { color: currentBackground.accentColor + '80' }]}>
            MINUTES
          </Text>
        </View>
        <View style={[styles.bankGlow, { backgroundColor: currentBackground.accentColor }]} />
      </View>

      {/* Unlock Controls */}
      <View style={styles.unlockSection}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="hourglass-outline" size={20} color={currentBackground.accentColor} style={{ marginRight: 8 }} />
          <Text style={[styles.sectionTitle, { color: currentBackground.accentColor }]}>
            START SESSION
          </Text>
        </View>
        
        <Text style={[styles.unlockLabel, { color: currentBackground.accentColor + '80' }]}>
          Minutes to unlock:
        </Text>
        
        <TextInput
          style={[styles.input, { 
            borderColor: currentBackground.accentColor + '40',
            color: currentBackground.accentColor
          }]}
          value={minutesToUnlock}
          onChangeText={setMinutesToUnlock}
          keyboardType="number-pad"
          placeholder="30"
          placeholderTextColor={currentBackground.accentColor + '40'}
        />

        {/* Quick select buttons */}
        <View style={styles.quickSelectRow}>
          {[15, 30, 60, 120].map(mins => (
            <TouchableOpacity
              key={mins}
              style={[styles.quickSelectButton, { 
                borderColor: minutesToUnlock === mins.toString() 
                  ? currentBackground.accentColor 
                  : currentBackground.accentColor + '40',
                backgroundColor: minutesToUnlock === mins.toString()
                  ? currentBackground.accentColor + '20'
                  : 'transparent'
              }]}
              onPress={() => setMinutesToUnlock(mins.toString())}
            >
              <Text style={[styles.quickSelectText, { color: currentBackground.accentColor }]}>
                {mins}m
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.startButton, { 
            backgroundColor: currentBackground.accentColor + '30',
            borderColor: currentBackground.accentColor
          }]}
          onPress={handleStartSession}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
            {/* Changed rocket to play-circle */}
            <Ionicons name="play-circle" size={20} color={currentBackground.accentColor} style={{ marginRight: 8 }} />
            <Text style={[styles.startButtonText, { color: currentBackground.accentColor }]}>
              START SESSION
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {/* Today's Stats */}
      <View style={styles.statsGrid}>
        <View style={[styles.statBox, { borderColor: currentBackground.accentColor + '40' }]}>
          <Text style={[styles.statValue, { color: currentBackground.accentColor }]}>
            {todayStats.minutesEarned}
          </Text>
          <Text style={[styles.statLabel, { color: currentBackground.accentColor + '60' }]}>
            EARNED
          </Text>
        </View>

        <View style={[styles.statBox, { borderColor: currentBackground.accentColor + '40' }]}>
          <Text style={[styles.statValue, { color: currentBackground.accentColor }]}>
            {todayStats.minutesUsed}
          </Text>
          <Text style={[styles.statLabel, { color: currentBackground.accentColor + '60' }]}>
            USED
          </Text>
        </View>
      </View>

      <View style={styles.statsGrid}>
        <View style={[styles.statBox, { borderColor: currentBackground.accentColor + '40' }]}>
          <Text style={[styles.statValue, { color: currentBackground.accentColor }]}>
            {todayStats.actionsCompleted}
          </Text>
          <Text style={[styles.statLabel, { color: currentBackground.accentColor + '60' }]}>
            ACTIONS
          </Text>
        </View>

        <View style={[styles.statBox, { borderColor: currentBackground.accentColor + '40' }]}>
          <Text style={[styles.statValue, { color: currentBackground.accentColor }]}>
            {todayStats.routinesCompleted}
          </Text>
          <Text style={[styles.statLabel, { color: currentBackground.accentColor + '60' }]}>
            ROUTINES
          </Text>
        </View>
      </View>

      {/* App Blocking Section */}
      <View style={[styles.blockingSection, { borderColor: currentBackground.accentColor + '40' }]}>
        <View style={styles.blockingHeader}>
          <View style={styles.blockingTitleRow}>
            <Ionicons name="shield-checkmark" size={24} color={currentBackground.accentColor} />
            <Text style={[styles.blockingSectionTitle, { color: currentBackground.accentColor }]}>
              APP BLOCKING
            </Text>
          </View>
          <Switch
            value={isBlockingActive}
            onValueChange={(value) => toggleBlocking(value)}
            trackColor={{ false: '#444', true: currentBackground.accentColor + '50' }}
            thumbColor={isBlockingActive ? currentBackground.accentColor : '#888'}
            ios_backgroundColor="#2a2a2a"
          />
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons 
            name={isBlockingActive ? "lock-closed" : "lock-open"} 
            size={16} 
            color={currentBackground.accentColor + '80'} 
            style={{ marginRight: 6 }} 
          />
          <Text style={[styles.blockingDescription, { color: currentBackground.accentColor + '80' }]}>
            {isBlockingActive 
              ? 'Apps will be blocked when no session is active' 
              : 'App blocking is currently disabled'}
          </Text>
        </View>

        {/* Pause Status */}
        {blockingPaused && pauseEndTime && (
          <View style={[styles.pauseStatus, { borderColor: '#ff9800' }]}>
            <Ionicons name="pause-circle" size={20} color="#ff9800" />
            <Text style={styles.pauseText}>
              Paused until {new Date(pauseEndTime).toLocaleTimeString()}
            </Text>
          </View>
        )}

        {/* Select Apps Button */}
        <TouchableOpacity
          style={[styles.selectAppsButton, { 
            backgroundColor: isBlockingActive ? currentBackground.accentColor + '30' : '#2a2a2a',
            borderColor: isBlockingActive ? currentBackground.accentColor : '#444',
            opacity: isBlockingActive ? 1 : 0.5
          }]}
          onPress={handleSelectApps}
          disabled={!isBlockingActive}
        >
          <Ionicons 
            name="apps-outline" 
            size={20} 
            color={isBlockingActive ? currentBackground.accentColor : '#555'} 
          />
          <Text style={[styles.selectAppsButtonText, { 
            color: isBlockingActive ? currentBackground.accentColor : '#555' 
          }]}>
            SELECT APPS
          </Text>
          <Ionicons 
            name="chevron-forward" 
            size={20} 
            color={isBlockingActive ? currentBackground.accentColor : '#555'} 
          />
        </TouchableOpacity>
      </View>

      {/* How it Works */}
      <View style={[styles.infoCard, { borderColor: currentBackground.accentColor + '40' }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="information-circle" size={20} color={currentBackground.accentColor} style={{ marginRight: 8 }} />
          <Text style={[styles.infoTitle, { color: currentBackground.accentColor }]}>
            HOW IT WORKS
          </Text>
        </View>
        <Text style={[styles.infoText, { color: currentBackground.accentColor + '80' }]}>
          1. Complete actions & routines to earn screen time{'\n'}
          2. Minutes are saved in your bank{'\n'}
          3. Start a session to unlock your apps{'\n'}
          4. Timer counts down while you use apps{'\n'}
          5. Complete more actions to extend or start new sessions
        </Text>
      </View>

      {/* Blocked Apps Management */}
      <TouchableOpacity
        style={[styles.manageAppsButton, { 
          backgroundColor: currentBackground.accentColor + '20',
          borderColor: currentBackground.accentColor + '60'
        }]}
        onPress={handleSelectApps}
      >
        <Ionicons name="apps" size={20} color={currentBackground.accentColor} />
        <Text style={[styles.manageAppsText, { color: currentBackground.accentColor }]}>
          MANAGE BLOCKED APPS ({blockedApps?.length || 0})
        </Text>
      </TouchableOpacity>
    </>
  );

  const renderActiveView = () => (
    <>
      {/* Active Timer Display */}
      <View style={[styles.activeTimerCard, { borderColor: currentBackground.accentColor }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="timer" size={18} color={currentBackground.accentColor + '80'} style={{ marginRight: 8 }} />
          <Text style={[styles.activeLabel, { color: currentBackground.accentColor + '80' }]}>
            SESSION ACTIVE
          </Text>
        </View>
        
        <View style={styles.timerDisplay}>
          <Text style={[styles.timerValue, { color: currentBackground.accentColor }]}>
            {String(timeRemaining.minutes).padStart(2, '0')}
          </Text>
          <Text style={[styles.timerColon, { color: currentBackground.accentColor }]}>:</Text>
          <Text style={[styles.timerValue, { color: currentBackground.accentColor }]}>
            {String(timeRemaining.seconds).padStart(2, '0')}
          </Text>
        </View>

        <Text style={[styles.timerSubtext, { color: currentBackground.accentColor + '60' }]}>
          TIME REMAINING
        </Text>

        {/* Progress Bar */}
        <View style={[styles.progressBar, { backgroundColor: currentBackground.accentColor + '20' }]}>
          <View 
            style={[styles.progressFill, { 
              backgroundColor: currentBackground.accentColor,
              width: `${(sessionRemainingSeconds / (parseInt(minutesToUnlock) * 60)) * 100}%`
            }]} 
          />
        </View>
      </View>

      {/* Session Controls */}
      <TouchableOpacity
        style={[styles.extendButton, { 
          backgroundColor: currentBackground.accentColor + '30',
          borderColor: currentBackground.accentColor
        }]}
        onPress={handleExtendSession}
      >
        <Ionicons name="add-circle-outline" size={24} color={currentBackground.accentColor} />
        <Text style={[styles.extendButtonText, { color: currentBackground.accentColor }]}>
          EXTEND SESSION ({bankedMinutes}min available)
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.endButton, { 
          backgroundColor: 'rgba(255,80,80,0.2)',
          borderColor: '#ff5050'
        }]}
        onPress={handleEndSession}
      >
        <Ionicons name="stop-circle-outline" size={24} color="#ff5050" />
        <Text style={[styles.endButtonText, { color: '#ff5050' }]}>
          END SESSION EARLY
        </Text>
      </TouchableOpacity>

      {/* Motivational Tip */}
      <View style={[styles.tipCard, { borderColor: currentBackground.accentColor + '40' }]}>
        <Ionicons name="bulb" size={24} color={currentBackground.accentColor} style={{ marginRight: 12 }} />
        <Text style={[styles.tipText, { color: currentBackground.accentColor + '80' }]}>
          Complete more actions to extend your session without waiting!
        </Text>
      </View>

      {/* Today's Stats in Active View */}
      <View style={styles.compactStatsRow}>
        <View style={styles.compactStat}>
          <Text style={[styles.compactStatValue, { color: currentBackground.accentColor }]}>
            {todayStats.minutesEarned}
          </Text>
          <Text style={[styles.compactStatLabel, { color: currentBackground.accentColor + '60' }]}>
            Earned
          </Text>
        </View>
        <View style={styles.compactStat}>
          <Text style={[styles.compactStatValue, { color: currentBackground.accentColor }]}>
            {todayStats.actionsCompleted}
          </Text>
          <Text style={[styles.compactStatLabel, { color: currentBackground.accentColor + '60' }]}>
            Actions
          </Text>
        </View>
        <View style={styles.compactStat}>
          <Text style={[styles.compactStatValue, { color: currentBackground.accentColor }]}>
            {todayStats.routinesCompleted}
          </Text>
          <Text style={[styles.compactStatLabel, { color: currentBackground.accentColor + '60' }]}>
            Routines
          </Text>
        </View>
      </View>
    </>
  );

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.container}>
          <Text style={[styles.title, { color: currentBackground.accentColor }]}>
            {isSessionActive ? 'ACTIVE SESSION' : 'SCREEN TIME'}
          </Text>

          {isSessionActive ? renderActiveView() : renderMainView()}
        </ScrollView>
      </View>

      {/* App Blocking Modal */}
      {showBlocker && (
        <Modal
          visible={showBlocker}
          animationType="fade"
          transparent={false}
          onRequestClose={dismissBlocker}
        >
          <View style={styles.blockerContainer}>
            <View style={styles.blockerHeader}>
              <Ionicons name="lock-closed" size={80} color="#ff4444" />
            </View>

            <View style={styles.blockerContent}>
              <Text style={styles.blockerTitle}>App Blocked</Text>
              <Text style={styles.blockerSubtitle}>
                {currentBlockedApp || 'This app'} is currently blocked
              </Text>
              <Text style={styles.blockerDescription}>
                Complete actions or routines to earn screen time and unlock your apps.
              </Text>

              <View style={styles.bankedDisplay}>
                <Ionicons name="time-outline" size={32} color="#00ff00" />
                <Text style={styles.bankedLabel}>Available</Text>
                <Text style={styles.bankedValue}>{bankedMinutes} min</Text>
              </View>
            </View>

            <View style={styles.blockerActions}>
              {bankedMinutes > 0 && (
                <TouchableOpacity 
                  style={styles.unlockButton}
                  onPress={async () => {
                    const minutesToUse = Math.min(30, bankedMinutes);
                    const result = await startSession(minutesToUse);
                    if (result.success) {
                      dismissBlocker();
                      Alert.alert('Unlocked', `Apps unlocked for ${minutesToUse} minutes`);
                    }
                  }}
                >
                  <Ionicons name="unlock-outline" size={24} color="#000" />
                  <Text style={styles.unlockButtonText}>
                    Use {Math.min(30, bankedMinutes)} Minutes
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity 
                style={styles.emergencyButton}
                onPress={() => {
                  Alert.alert(
                    'Emergency Pause',
                    'Pause blocking for 5 minutes? Use responsibly - this is for genuine emergencies only.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { 
                        text: 'Pause', 
                        style: 'destructive',
                        onPress: async () => {
                          await pauseBlocking(5);
                          dismissBlocker();
                          Alert.alert('Paused', 'App blocking paused for 5 minutes');
                        }
                      }
                    ]
                  );
                }}
              >
                <Ionicons name="alert-circle-outline" size={24} color="#ff4444" />
                <Text style={styles.emergencyButtonText}>Emergency Pause (5 min)</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.dismissButton}
                onPress={dismissBlocker}
              >
                <Text style={styles.dismissButtonText}>Go Back</Text>
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 40 }}>
              <Ionicons name="fitness" size={16} color="#666" style={{ marginRight: 6 }} />
              <Text style={[styles.blockerFooter, { marginBottom: 0 }]}>Stay focused on your goals</Text>
            </View>
          </View>
        </Modal>
      )}
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  container: {
    padding: 20,
    alignItems: 'center',
    paddingBottom: 120,
    paddingTop: 80,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    textAlign: 'center',
    marginBottom: 24,
    marginTop: 10,
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
  
  // Bank Card
  bankCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0,30,60,0.6)',
    borderRadius: 16,
    padding: 30,
    borderWidth: 2,
    alignItems: 'center',
    marginBottom: 20,
  },
  bankLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 20,
    // Removed marginRight as icon is removed
  },
  bankValueContainer: {
    alignItems: 'center',
    marginBottom: 12,
    paddingVertical: 10,
  },
  bankValue: {
    fontSize: 72,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    textShadowColor: 'rgba(0,217,255,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
    lineHeight: 80,
  },
  bankUnit: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 3,
  },
  bankGlow: {
    width: 120,
    height: 4,
    borderRadius: 2,
    opacity: 0.4,
    marginTop: 8,
  },

  // Unlock Section
  unlockSection: {
    width: '100%',
    maxWidth: 720,
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    marginBottom: 12,
    letterSpacing: 1,
  },
  unlockLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    width: '100%',
    backgroundColor: 'rgba(0,20,40,0.8)',
    padding: 16,
    borderRadius: 8,
    borderWidth: 2,
    fontSize: 24,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    textAlign: 'center',
    marginBottom: 12,
  },
  quickSelectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 8,
  },
  quickSelectButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
  },
  quickSelectText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  startButton: {
    width: '100%',
    padding: 16,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
  },
  startButtonText: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },

  // Stats Grid
  statsGrid: {
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(0,30,60,0.5)',
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 32,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },

  // Info Card
  infoCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0,30,60,0.4)',
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    marginTop: 12,
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 12,
    letterSpacing: 1,
  },
  infoText: {
    fontSize: 13,
    lineHeight: 20,
  },

  // Active Session
  activeTimerCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0,30,60,0.6)',
    borderRadius: 16,
    padding: 32,
    borderWidth: 3,
    alignItems: 'center',
    marginBottom: 24,
  },
  activeLabel: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 24,
  },
  timerDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  timerValue: {
    fontSize: 72,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    textShadowColor: 'rgba(0,217,255,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  timerColon: {
    fontSize: 72,
    fontWeight: '900',
    marginHorizontal: 8,
  },
  timerSubtext: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 20,
  },
  progressBar: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },

  // Session Controls
  extendButton: {
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 8,
    borderWidth: 2,
    marginBottom: 12,
    gap: 8,
  },
  extendButtonText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  endButton: {
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    borderRadius: 8,
    borderWidth: 2,
    marginBottom: 24,
    gap: 8,
  },
  endButtonText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },

  // Tip Card
  tipCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0,30,60,0.4)',
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  tipIcon: {
    fontSize: 24,
  },
  tipText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },

  // Compact Stats
  compactStatsRow: {
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(0,30,60,0.3)',
    borderRadius: 8,
    padding: 16,
  },
  compactStat: {
    alignItems: 'center',
  },
  compactStatValue: {
    fontSize: 24,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
  },
  compactStatLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
  },

  // Manage Apps Button
  manageAppsButton: {
    width: '100%',
    maxWidth: 720,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
    borderRadius: 8,
    borderWidth: 2,
    marginTop: 12,
    gap: 8,
  },
  manageAppsText: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },

  // Modal Styles - Opal-inspired full screen
  modalScreen: {
    flex: 1,
    paddingTop: 60,
  },
  modalHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 20,
    position: 'relative',
  },
  closeButton: {
    position: 'absolute',
    left: 20,
    top: 0,
    zIndex: 10,
    padding: 8,
  },
  modalScreenTitle: {
    fontSize: 20,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    textAlign: 'center',
    flex: 1,
    letterSpacing: 1,
  },
  modalScrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  modalDescription: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 30,
    textAlign: 'center',
  },
  appsSection: {
    marginBottom: 30,
  },
  appsSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  appsSectionIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(0,30,60,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appsSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    flex: 1,
  },
  appsCount: {
    fontSize: 13,
    fontWeight: '600',
  },
  appsContainer: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  appRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  appRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  appRowIcon: {
    fontSize: 24,
  },
  appRowName: {
    fontSize: 15,
    fontWeight: '600',
  },
  selectedIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonLarge: {
    width: '100%',
    padding: 18,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    marginBottom: 16,
  },
  saveButtonLargeText: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
  },
  deleteButton: {
    width: '100%',
    padding: 18,
    alignItems: 'center',
  },
  deleteButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ff5050',
  },

  // App Blocking Section Styles
  blockingSection: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0,30,60,0.4)',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
  },
  blockingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  blockingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  blockingSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  blockingDescription: {
    fontSize: 13,
    marginBottom: 12,
    lineHeight: 18,
  },
  pauseStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 152, 0, 0.1)',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1,
  },
  pauseText: {
    fontSize: 14,
    color: '#ff9800',
    fontWeight: '500',
  },
  selectAppsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 8,
    borderWidth: 2,
    gap: 8,
  },
  selectAppsButtonText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },

  // Blocker Modal Styles
  blockerContainer: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'space-between',
    padding: 20,
  },
  blockerHeader: {
    alignItems: 'center',
    marginTop: 60,
  },
  blockerContent: {
    alignItems: 'center',
    paddingHorizontal: 20,
    // Continuation of styles...
  },
  // Adding back the rest of the Blocker Modal Styles
  blockerTitle: {
    fontSize: 32,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#ff4444',
    marginBottom: 10,
  },
  blockerSubtitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#ffffff',
    marginBottom: 20,
    textAlign: 'center',
  },
  blockerDescription: {
    fontSize: 14,
    color: '#aaa',
    textAlign: 'center',
    marginBottom: 30,
  },
  bankedDisplay: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 255, 0, 0.1)',
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#00ff00',
    gap: 10,
  },
  bankedLabel: {
    fontSize: 14,
    color: '#00ff00',
    fontWeight: '700',
  },
  bankedValue: {
    fontSize: 20,
    color: '#00ff00',
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
  },
  blockerActions: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 20,
  },
  unlockButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    padding: 18,
    borderRadius: 12,
    backgroundColor: '#00ff00',
    marginBottom: 15,
    gap: 8,
  },
  unlockButtonText: {
    fontSize: 16,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#000',
  },
  emergencyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    padding: 15,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: '#ff4444',
    marginBottom: 10,
    gap: 8,
  },
  emergencyButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#ff4444',
  },
  dismissButton: {
    width: '100%',
    padding: 15,
    alignItems: 'center',
  },
  dismissButtonText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#666',
  },
  blockerFooter: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
    marginTop: 20,
  }
});
