# Game Mode Restructure & Reward Alerts Implementation Guide

## Overview
This guide covers TWO major features:
1. **Game Mode Architecture Restructure** - Make Screen Time the permanent base mode with Money/Vice as optional bonus modes
2. **Comprehensive Reward Alerts** - Show ALL earned rewards in pop-up alerts when completing routines and actions

## PART 1: GAME MODE ARCHITECTURE RESTRUCTURE

### Current State (PROBLEM)
- Game modes are mutually exclusive - users pick ONE mode
- When switching modes, users "lose" their previous mode settings
- App blocking is tied to Screen Time mode, so it disappears when switching to Money or Vice
- Users get confused about what mode they're in
- The game mode selector feels like choosing between options rather than adding rewards

### Desired State (SOLUTION)
- **Screen Time is ALWAYS active** (base mode, never disabled)
- **App Blocking is ALWAYS available** (independent of game mode)
- **Money and Vice are BONUS modes** that can be toggled ON/OFF independently
- Users can have MULTIPLE reward types active simultaneously
- Screen Time + App Blocking = default experience
- Money and Vice = optional bonus features to enhance rewards

### Key Changes Needed

#### A. State Management Changes
**Remove:**
```javascript
❌ gameMode state (no more switching between modes)
❌ savedGameMode (no more single mode selection)
```

**Add:**
```javascript
✅ appBlockingEnabled (boolean - independent toggle)
✅ moneyModeEnabled (boolean - bonus mode toggle)
✅ viceModeEnabled (boolean - bonus mode toggle)
```

#### B. UI/UX Changes

**OLD Layout:**
```
Game Mode Options (pick ONE):
○ Screen Time
○ Money  
○ Vice
```

**NEW Layout:**
```
SCREEN TIME (Always Active)
├─ Banked Minutes: XXX
├─ App Blocking: [ON/OFF] ← Always available
└─ Session Controls

BONUS REWARDS (Optional)
├─ Money Mode: [ON/OFF]
│   └─ Banked Cash: $XX.XX (when enabled)
└─ Vice Mode: [ON/OFF]
    └─ Reward: Ice cream (when enabled)
```

#### C. Reward Earning Logic

**OLD (single mode):**
```javascript
if (gameMode === 'screentime') {
  earnMinutes(15);
} else if (gameMode === 'money') {
  earnMoney(5);
} else if (gameMode === 'vice') {
  earnPunch();
}
```

**NEW (always screentime + optional bonuses):**
```javascript
// ALWAYS earn screen time (base mode)
earnMinutes(15);

// BONUS rewards if enabled
if (moneyModeEnabled) {
  earnMoney(5);
}
if (viceModeEnabled) {
  earnPunch();
}
```

### Storage Schema Changes

**AsyncStorage Keys to REMOVE:**
```javascript
❌ 'gameMode'
❌ 'savedGameMode'
```

**AsyncStorage Keys to ADD:**
```javascript
✅ 'appBlockingEnabled' // true/false
✅ 'moneyModeEnabled'   // true/false
✅ 'viceModeEnabled'    // true/false
```

**AsyncStorage Keys to KEEP:**
```javascript
✅ 'bonusGameMode' // true/false (premium multi-mode feature)
✅ 'selectedGameModes' // array (for premium users)
✅ 'bankedMinutes'
✅ 'bankedCash'
✅ 'routinePunches'
✅ 'actionPunches'
✅ 'blockedApps'
// ... all other existing keys
```

### Migration Logic
```javascript
// On app load, migrate old data:
const migrateGameModeData = async () => {
  const oldGameMode = await AsyncStorage.getItem('savedGameMode');
  
  // Everyone gets screen time + app blocking by default
  await AsyncStorage.setItem('appBlockingEnabled', 'true');
  
  // Migrate old selections to new bonus toggles
  if (oldGameMode === 'money') {
    await AsyncStorage.setItem('moneyModeEnabled', 'true');
  } else if (oldGameMode === 'vice') {
    await AsyncStorage.setItem('viceModeEnabled', 'true');
  }
  
  // Clean up old keys
  await AsyncStorage.removeItem('savedGameMode');
  await AsyncStorage.removeItem('gameMode');
  
  console.log('✅ Game mode data migrated to new structure');
};
```

---

## PART 2: COMPREHENSIVE REWARD ALERTS

### Current Reward System
- Screen Time is the base/default mode (always active)
- Users can earn screen time minutes from completing routines and actions
- Money Mode and Vice Mode can be enabled as bonus rewards
- When bonus modes are enabled, users should earn rewards from ALL active modes simultaneously

### Files Involved
1. `/Users/hezekiahhopkins/Phoenix/components/Screens/ScreenTime/ScreenTimeScreen.js` - Main UI and game mode logic
2. `/Users/hezekiahhopkins/Phoenix/components/Screens/ScreenTime/ScreenTimeContext.js` - Reward state management
3. `/Users/hezekiahhopkins/Phoenix/components/Screens/Attributes/hooks/useAttributesLogic.js` - Handles routine/action completion (line ~727-880)
4. `/Users/hezekiahhopkins/Phoenix/components/Screens/Attributes/services/RoutineInteractionService.js` - Service layer for completions (line ~692-725)

---

## IMPLEMENTATION STEPS

### Phase 1: Restructure Game Mode Architecture

#### Step 1.1: Update State Variables in ScreenTimeScreen.js

**Remove these state variables:**
```javascript
❌ const [gameMode, setGameMode] = useState('screentime');
❌ const [savedGameMode, setSavedGameMode] = useState(null);
```

**Add these state variables:**
```javascript
✅ const [appBlockingEnabled, setAppBlockingEnabled] = useState(true);
✅ const [moneyModeEnabled, setMoneyModeEnabled] = useState(false);
✅ const [viceModeEnabled, setViceModeEnabled] = useState(false);
```

**Keep but modify:**
```javascript
✅ const [bonusGameMode, setBonusGameMode] = useState(false); // Keep for premium feature
✅ const [selectedGameModes, setSelectedGameModes] = useState(['screentime']); // Keep but modify logic
```

#### Step 1.2: Update handleSaveGameMode Function

**OLD Logic (choosing one mode):**
```javascript
const handleSaveGameMode = async (mode) => {
  // Single mode selection - mutually exclusive
  setGameMode(mode);
  await AsyncStorage.setItem('gameMode', mode);
};
```

**NEW Logic (toggling bonus modes):**
```javascript
const handleToggleBonusMode = async (mode) => {
  if (mode === 'money') {
    const newValue = !moneyModeEnabled;
    setMoneyModeEnabled(newValue);
    await AsyncStorage.setItem('moneyModeEnabled', newValue.toString());
  } else if (mode === 'vice') {
    const newValue = !viceModeEnabled;
    setViceModeEnabled(newValue);
    await AsyncStorage.setItem('viceModeEnabled', newValue.toString());
  }
};

const handleToggleAppBlocking = async (value) => {
  setAppBlockingEnabled(value);
  await AsyncStorage.setItem('appBlockingEnabled', value.toString());
};
```

#### Step 1.3: Restructure UI Layout

**Remove:**
- Game Mode Options selector (radio button style)
- Conditional rendering based on gameMode

**Add:**
- Always-visible Screen Time section
- Independent App Blocking toggle (always available)
- Bonus Rewards section with Money/Vice toggles

**New Layout Structure:**
```javascript
return (
  <ScrollView>
    {/* SCREEN TIME - Always Active */}
    <View style={styles.screenTimeSection}>
      <Text>SCREEN TIME (Base Mode)</Text>
      <Text>Banked: {bankedMinutes} minutes</Text>
      
      {/* App Blocking Toggle - Always Available */}
      <Switch
        value={appBlockingEnabled}
        onValueChange={handleToggleAppBlocking}
      />
      
      {/* Session Controls */}
      <Button onPress={handleStartSession}>Start Session</Button>
    </View>

    {/* BONUS REWARDS - Optional */}
    <View style={styles.bonusRewardsSection}>
      <Text>BONUS REWARDS</Text>
      
      {/* Money Mode Toggle */}
      <View style={styles.bonusModeCard}>
        <Text>💰 Money Mode</Text>
        <Switch
          value={moneyModeEnabled}
          onValueChange={() => handleToggleBonusMode('money')}
        />
        {moneyModeEnabled && (
          <Text>Banked: ${bankedCash.toFixed(2)}</Text>
        )}
      </View>

      {/* Vice Mode Toggle */}
      <View style={styles.bonusModeCard}>
        <Text>🎯 Carrot & Stick Mode</Text>
        <Switch
          value={viceModeEnabled}
          onValueChange={() => handleToggleBonusMode('vice')}
        />
        {viceModeEnabled && (
          <Text>Reward: {viceName || 'Set your reward'}</Text>
        )}
      </View>
    </View>

    {/* Settings sections remain but update logic */}
  </ScrollView>
);
```

#### Step 1.4: Update getGameModeColor Function

**Since Screen Time is always active, update this function:**
```javascript
const getGameModeColor = (mode, property) => {
  // Screen time is the base, always use its colors for primary UI
  // But keep other colors for bonus mode displays
  const colors = {
    screentime: {
      background: '#00bfff' + '10',
      border: '#00bfff',
      text: '#00bfff',
    },
    money: {
      background: '#66dd00' + '10',
      border: '#66dd00',
      text: '#66dd00',
    },
    vice: {
      background: '#ff8c00' + '10',
      border: '#ff8c00',
      text: '#ff8c00',
    },
  };
  
  const modeColors = colors[mode] || colors.screentime;
  return property ? modeColors[property] : modeColors;
};
```

#### Step 1.5: Add Migration Logic

**Add this useEffect to run on component mount:**
```javascript
useEffect(() => {
  const migrateGameModeData = async () => {
    try {
      // Check if migration has already been done
      const migrationComplete = await AsyncStorage.getItem('gameModesMigrated');
      if (migrationComplete === 'true') return;

      const oldGameMode = await AsyncStorage.getItem('savedGameMode');
      
      // Everyone gets screen time + app blocking by default
      await AsyncStorage.setItem('appBlockingEnabled', 'true');
      setAppBlockingEnabled(true);
      
      // Migrate old selections to new bonus toggles
      if (oldGameMode === 'money') {
        await AsyncStorage.setItem('moneyModeEnabled', 'true');
        setMoneyModeEnabled(true);
      } else if (oldGameMode === 'vice') {
        await AsyncStorage.setItem('viceModeEnabled', 'true');
        setViceModeEnabled(true);
      }
      
      // Clean up old keys
      await AsyncStorage.removeItem('savedGameMode');
      await AsyncStorage.removeItem('gameMode');
      
      // Mark migration as complete
      await AsyncStorage.setItem('gameModesMigrated', 'true');
      
      console.log('✅ Game mode data migrated to new structure');
    } catch (error) {
      console.error('❌ Error migrating game mode data:', error);
    }
  };

  migrateGameModeData();
}, []);
```

---

### Phase 2: Implement Comprehensive Reward Alerts

---

### Phase 2: Implement Comprehensive Reward Alerts

#### What Needs to Be Implemented

### 1. Comprehensive Reward Calculation
When a user completes a routine or action, calculate ALL applicable rewards:

**Example for Routine Completion:**
```javascript
{
  screenTime: 15,        // Base reward (always earned)
  money: 5.00,          // If Money Mode enabled
  vicePoints: 1,        // If Vice Mode enabled
  type: 'routine'       // or 'action'
}
```

**Example for Action Completion:**
```javascript
{
  screenTime: 10,        // Base reward (always earned)
  money: 1.00,          // If Money Mode enabled  
  vicePoints: 1,        // If Vice Mode enabled
  type: 'action'
}
```

### 2. Pop-up Alert Display
Show a single comprehensive alert with all rewards earned:

**Alert Structure:**
- **Title**: "🎉 Rewards Earned!" or "✨ [Type] Complete!"
- **Message**: Multi-line showing each reward type earned
- **Examples**:

```
🎉 Rewards Earned!

⏱️ Screen Time: 15 minutes

💰 Money: $5.00

🎯 Carrot Points: 1 punch
```

Or if only screen time is active:
```
🎉 Rewards Earned!

⏱️ Screen Time: 15 minutes
```

### 3. Detection Logic for Active Game Modes

**Check for Bonus Game Mode:**
```javascript
const bonusGameMode = await AsyncStorage.getItem('bonusGameMode') === 'true';
const selectedGameModes = JSON.parse(await AsyncStorage.getItem('selectedGameModes') || '["screentime"]');
```

**Single Mode Check:**
```javascript
const gameMode = await AsyncStorage.getItem('gameMode') || 'screentime';
```

**Determine Active Modes:**
```javascript
const activeRewards = {
  screenTime: true, // ALWAYS active (base mode)
  money: await AsyncStorage.getItem('moneyModeEnabled') === 'true',
  vice: await AsyncStorage.getItem('viceModeEnabled') === 'true'
};
```

#### Step 2.1: Update Completion Handlers
Location: `/components/Screens/Attributes/hooks/useAttributesLogic.js` (around line 727)

**Current behavior:**
- Gets current game mode
- Awards XP and single game mode reward

**New behavior needed:**
```javascript
// Around line 727-880 in useAttributesLogic.js
const handleRoutineOrActionComplete = async (item, type) => {
  try {
    // Fetch ALL active reward modes
    const moneyModeEnabled = await AsyncStorage.getItem('moneyModeEnabled') === 'true';
    const viceModeEnabled = await AsyncStorage.getItem('viceModeEnabled') === 'true';
    
    // Get reward values from storage or context
    const routineReward = parseInt(await AsyncStorage.getItem('routineReward') || '15');
    const actionReward = parseInt(await AsyncStorage.getItem('actionReward') || '10');
    const routineMoneyValue = parseFloat(await AsyncStorage.getItem('routineMoneyValue') || '5');
    const actionMoneyValue = parseFloat(await AsyncStorage.getItem('actionMoneyValue') || '1');
    
    // Calculate ALL active rewards
    const rewards = {
      screenTime: type === 'routine' ? routineReward : actionReward, // ALWAYS awarded
      money: 0,
      vicePoints: 0,
      type: type
    };
    
    // Add bonus rewards if modes are enabled
    if (moneyModeEnabled) {
      rewards.money = type === 'routine' ? routineMoneyValue : actionMoneyValue;
    }
    
    if (viceModeEnabled) {
      rewards.vicePoints = 1; // 1 punch per completion
    }
    
    // Award all rewards
    await awardMultipleRewards(rewards);
    
    // Return rewards for alert display
    return { success: true, rewards };
  } catch (error) {
    console.error('Error handling completion:', error);
    return { success: false, error: error.message };
  }
};
```

#### Step 2.2: Update Reward Service
Location: `/components/Screens/Attributes/services/RoutineInteractionService.js` (around line 692-725)

**Modify `handleActionTap` function:**
```javascript
export const handleActionTap = async (actionId, userId, navigation) => {
  try {
    // ... existing validation code ...
    
    // Step 8: Award XP and rewards based on ACTIVE game modes
    console.log('💰 Awarding rewards...');
    
    // Check which modes are active
    const moneyModeEnabled = await AsyncStorage.getItem('moneyModeEnabled') === 'true';
    const viceModeEnabled = await AsyncStorage.getItem('viceModeEnabled') === 'true';
    
    // Get reward values
    const routineReward = parseInt(await AsyncStorage.getItem('routineReward') || '15');
    const actionReward = parseInt(await AsyncStorage.getItem('actionReward') || '10');
    const routineMoneyValue = parseFloat(await AsyncStorage.getItem('routineMoneyValue') || '5');
    const actionMoneyValue = parseFloat(await AsyncStorage.getItem('actionMoneyValue') || '1');
    
    // Build rewards object
    const rewards = {
      screenTime: isRoutine ? routineReward : actionReward,
      money: 0,
      vicePoints: 0,
      type: isRoutine ? 'routine' : 'action'
    };
    
    // Add bonus rewards
    if (moneyModeEnabled) {
      rewards.money = isRoutine ? routineMoneyValue : actionMoneyValue;
      // Award money
      await awardMoney(rewards.money);
    }
    
    if (viceModeEnabled) {
      rewards.vicePoints = 1;
      // Award vice punch
      await awardVicePunch(isRoutine ? 'routine' : 'action');
    }
    
    // Award screen time (always)
    await awardScreenTime(rewards.screenTime);
    
    // Return rewards for alert display
    return {
      success: true,
      rewards: rewards,
      message: 'Rewards earned!'
    };
    
  } catch (error) {
    console.error('❌ Error in handleActionTap:', error);
    return { success: false, error: error.message };
  }
};
```

#### Step 2.3: Add Alert Display Function
Location: `/components/Screens/ScreenTime/ScreenTimeScreen.js`

**Create new function in ScreenTimeScreen component:**
```javascript
const showRewardAlert = (rewards) => {
  let title = '🎉 Rewards Earned!';
  let messageLines = [];
  
  // Always show screen time (base mode)
  if (rewards.screenTime > 0) {
    messageLines.push(`⏱️ Screen Time: ${rewards.screenTime} minutes`);
  }
  
  // Show money if earned
  if (rewards.money > 0) {
    messageLines.push(`💰 Money: $${rewards.money.toFixed(2)}`);
  }
  
  // Show vice points if earned
  if (rewards.vicePoints > 0) {
    messageLines.push(`🎯 Carrot Points: ${rewards.vicePoints} punch${rewards.vicePoints !== 1 ? 'es' : ''}`);
  }
  
  const message = messageLines.join('\n\n');
  
  setAlertConfig({
    title: title,
    message: message,
    buttons: [{ 
      text: 'Awesome!', 
      onPress: () => setAlertVisible(false),
      style: 'default'
    }]
  });
  setAlertVisible(true);
};
```

**Export this function to be used by completion handlers:**
```javascript
// At the bottom of ScreenTimeScreen.js, before export default
export { showRewardAlert };

// Or use Context to share the function
// Add to ScreenTimeContext:
const ScreenTimeContext = createContext({
  // ... existing context values ...
  showRewardAlert: () => {},
});
```

#### Step 2.4: Wire Up Alert Triggers
After each completion (routine or action), call `showRewardAlert(rewards)`

**In useAttributesLogic.js:**
```javascript
import { showRewardAlert } from '../ScreenTime/ScreenTimeScreen';
// OR get from context
const { showRewardAlert } = useScreenTime();

// After completion:
const result = await handleRoutineOrActionComplete(item, type);
if (result.success && result.rewards) {
  showRewardAlert(result.rewards);
}
```

---

## UPDATED Key Configuration Values

### Reward Values (from ScreenTimeScreen state):
- `routineReward` - Minutes per routine (Screen Time - ALWAYS awarded)
- `actionReward` - Minutes per action (Screen Time - ALWAYS awarded)
- `routineMoneyValue` - Dollars per routine (Money Mode - IF enabled)
- `actionMoneyValue` - Dollars per action (Money Mode - IF enabled)
- `routinesRequired` - Routines needed for vice redemption (Vice Mode - IF enabled)
- `actionsRequired` - Actions needed for vice redemption (Vice Mode - IF enabled)

### Updated Storage Keys:
```javascript
// NEW KEYS (for restructured game modes)
✅ 'appBlockingEnabled'     // boolean - independent of game modes
✅ 'moneyModeEnabled'       // boolean - bonus mode toggle
✅ 'viceModeEnabled'        // boolean - bonus mode toggle
✅ 'gameModesMigrated'      // boolean - migration flag

// REMOVED KEYS
❌ 'gameMode'               // no longer needed
❌ 'savedGameMode'          // no longer needed

// EXISTING KEYS (unchanged)
✅ 'bonusGameMode'          // boolean - premium multi-mode feature
✅ 'selectedGameModes'      // array - for premium users
✅ 'bankedMinutes'          // number - screen time balance
✅ 'bankedCash'            // number - money balance
✅ 'routinePunches'        // number - vice routine progress
✅ 'actionPunches'         // number - vice action progress
✅ 'blockedApps'           // array - blocked app identifiers
✅ 'routineReward'         // number - minutes per routine
✅ 'actionReward'          // number - minutes per action
✅ 'routineMoneyValue'     // number - dollars per routine
✅ 'actionMoneyValue'      // number - dollars per action
```

## Color Scheme Reference
- **Screen Time**: `#00bfff` (cyan/blue) - Base mode color
- **Money**: `#66dd00` (green) - Bonus mode color
- **Vice/Carrot & Stick**: `#ff8c00` (orange) - Bonus mode color

---

## UPDATED Expected User Experience

### New Default Experience
- User opens app → Screen Time is active by default
- App Blocking is available immediately
- Can optionally enable Money and/or Vice modes for bonus rewards

### Scenario 1: Only Screen Time Active (Default)
User completes routine → Alert shows:
```
🎉 Rewards Earned!
⏱️ Screen Time: 15 minutes
```

### Scenario 2: Screen Time + Money Active
User enables Money Mode → completes routine → Alert shows:
```
🎉 Rewards Earned!
⏱️ Screen Time: 15 minutes
💰 Money: $5.00
```

### Scenario 3: All Modes Active
User enables Money + Vice Modes → completes routine → Alert shows:
```
🎉 Rewards Earned!
⏱️ Screen Time: 15 minutes
💰 Money: $5.00
🎯 Carrot Points: 1 punch
```

### Scenario 4: User Switches Bonus Modes
- User has Money Mode ON
- User toggles OFF Money Mode
- User toggles ON Vice Mode
- **Screen Time and App Blocking remain active throughout** ✅
- Next completion awards: Screen Time + Carrot Points (no money)

---

## UPDATED Testing Checklist

### Phase 1: Game Mode Restructure
- [ ] Migration runs successfully on first app load
- [ ] Old gameMode data is properly migrated to new toggles
- [ ] Screen Time section is always visible
- [ ] App Blocking toggle works and persists when toggling bonus modes
- [ ] Money Mode can be toggled ON/OFF independently
- [ ] Vice Mode can be toggled ON/OFF independently
- [ ] Both bonus modes can be active simultaneously
- [ ] Toggling bonus modes OFF doesn't affect Screen Time or App Blocking
- [ ] UI properly shows/hides bonus mode details based on toggles

### Phase 2: Reward Alerts
- [ ] Alert shows for routine completion with only Screen Time active
- [ ] Alert shows for action completion with only Screen Time active
- [ ] Alert shows correct rewards when Money Mode is enabled
- [ ] Alert shows correct rewards when Vice Mode is enabled
- [ ] Alert shows ALL rewards when both Money and Vice are enabled
- [ ] Alert dismisses properly when user taps "Awesome!"
- [ ] Actual balances update correctly (banked minutes, cash, punches)
- [ ] Alert message formatting is clean and readable
- [ ] Multiple completions in succession show correct cumulative totals

### Integration Testing
- [ ] Completing routine while ONLY Screen Time is active → awards minutes only
- [ ] Enabling Money Mode → completing routine → awards both minutes and money
- [ ] Enabling Vice Mode → completing routine → awards both minutes and punch
- [ ] Enabling both bonus modes → awards all three reward types
- [ ] App Blocking works regardless of which bonus modes are enabled
- [ ] Starting a session works regardless of bonus mode configuration

---

## Benefits of This Implementation

### Game Mode Restructure Benefits
✅ **App blocking never disappears** - it's independent of bonus modes
✅ **Screen time always works** - foundation that never changes
✅ **Clearer value proposition** - bonus modes are truly bonuses
✅ **No confusion** - users can't "lose" their app blocking
✅ **More engagement** - users can enable multiple reward types
✅ **Better UX** - toggles feel additive, not mutually exclusive

### Reward Alerts Benefits
✅ **Clear feedback** - users see exactly what they earned
✅ **Motivation boost** - celebratory alert reinforces completion
✅ **Transparency** - all active rewards shown in one place
✅ **Gamification** - visual reward makes progress tangible
✅ **Multi-mode support** - works seamlessly with bonus modes

---

## Notes & Best Practices

### Critical Points
- Screen Time should ALWAYS be included in rewards (base mode, never optional)
- Money and Vice are BONUS modes that add to base Screen Time rewards
- App Blocking is INDEPENDENT of all game modes
- The alert should be celebratory and show all earned rewards
- Migration should be one-time and mark completion to avoid re-running

### Implementation Tips
- Test migration thoroughly with different starting states
- Ensure backward compatibility for users with existing data
- Add error handling for all AsyncStorage operations
- Consider adding sound/haptic feedback for extra satisfaction
- Make alert non-blocking and easily dismissible
- Log all reward awards for debugging

### UI/UX Guidelines
- Use clear visual hierarchy: Base mode → Bonus modes
- Use toggle switches for bonus modes (feels additive)
- Show bonus mode details only when enabled (reduce clutter)
- Use color coding consistently (blue=screen time, green=money, orange=vice)
- Keep the alert concise but informative

---

## Quick Start for New Chat

**Copy this prompt:**

```
I need to implement TWO major features for my React Native app:

1. GAME MODE RESTRUCTURE:
   - Make Screen Time the permanent base mode (always active)
   - Make Money and Vice optional bonus modes (toggleable)
   - Make App Blocking independent of game modes (always available)
   - Migrate old single-mode selection to new multi-mode system

2. COMPREHENSIVE REWARD ALERTS:
   - Show pop-up alerts when routines/actions are completed
   - Display ALL earned rewards (Screen Time + any active bonus modes)
   - Format: "🎉 Rewards Earned!" with multi-line reward breakdown

Current architecture:
- Users pick ONE game mode (screentime/money/vice) - mutually exclusive
- App blocking only works in screen time mode
- Switching modes "loses" previous mode settings

Desired architecture:
- Screen Time = base mode (always active, never disabled)
- Money/Vice = bonus modes (can be toggled ON/OFF independently)
- App Blocking = always available (independent of modes)
- Users earn Screen Time rewards + any bonus rewards simultaneously

Key files:
- /components/Screens/ScreenTime/ScreenTimeScreen.js (UI & state)
- /components/Screens/Attributes/hooks/useAttributesLogic.js (completion logic, line ~727)
- /components/Screens/Attributes/services/RoutineInteractionService.js (reward service, line ~692)

Please help me:
1. Restructure state from single gameMode to independent bonus toggles
2. Add migration logic for existing users
3. Update reward calculation to support multiple active modes
4. Create and trigger comprehensive reward alerts
5. Update UI to show Screen Time as base + bonus mode toggles

See REWARD_ALERTS_IMPLEMENTATION_GUIDE.md for complete implementation details.
```

---

## Appendix: Code Snippets

### Complete Alert Function
```javascript
const showRewardAlert = (rewards) => {
  // Build title
  const completionType = rewards.type === 'routine' ? 'Routine' : 'Action';
  let title = `🎉 ${completionType} Complete!`;
  
  // Build message
  let messageLines = [];
  
  // Always show screen time (base mode)
  if (rewards.screenTime > 0) {
    messageLines.push(`⏱️ Screen Time\n+${rewards.screenTime} minutes`);
  }
  
  // Show money if earned
  if (rewards.money > 0) {
    messageLines.push(`💰 Money Earned\n+$${rewards.money.toFixed(2)}`);
  }
  
  // Show vice points if earned
  if (rewards.vicePoints > 0) {
    const punchText = rewards.vicePoints === 1 ? 'punch' : 'punches';
    messageLines.push(`🎯 Carrot & Stick\n+${rewards.vicePoints} ${punchText}`);
  }
  
  const message = messageLines.join('\n\n');
  
  // Determine primary color
  let primaryColor = '#00bfff'; // Default to screen time
  if (rewards.money > 0 && rewards.vicePoints > 0) {
    primaryColor = '#FFD700'; // Gold for multiple bonuses
  } else if (rewards.money > 0) {
    primaryColor = '#66dd00'; // Money green
  } else if (rewards.vicePoints > 0) {
    primaryColor = '#ff8c00'; // Vice orange
  }
  
  setAlertConfig({
    title: title,
    message: message,
    buttons: [
      { 
        text: '🎯 Awesome!', 
        onPress: () => setAlertVisible(false),
        style: 'default'
      }
    ],
    iconColor: primaryColor
  });
  
  setAlertVisible(true);
  
  // Optional: Add haptic feedback
  // Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
};
```

### Complete Migration Function
```javascript
useEffect(() => {
  const migrateToNewGameModeSystem = async () => {
    try {
      const migrationComplete = await AsyncStorage.getItem('gameModesMigrated');
      if (migrationComplete === 'true') {
        console.log('✅ Migration already complete, loading existing settings');
        
        // Load existing settings
        const appBlocking = await AsyncStorage.getItem('appBlockingEnabled') === 'true';
        const moneyMode = await AsyncStorage.getItem('moneyModeEnabled') === 'true';
        const viceMode = await AsyncStorage.getItem('viceModeEnabled') === 'true';
        
        setAppBlockingEnabled(appBlocking);
        setMoneyModeEnabled(moneyMode);
        setViceModeEnabled(viceMode);
        
        return;
      }

      console.log('🔄 Starting game mode migration...');
      
      // Get old game mode
      const oldGameMode = await AsyncStorage.getItem('savedGameMode') || 
                          await AsyncStorage.getItem('gameMode');
      
      console.log('📦 Old game mode:', oldGameMode);
      
      // Set defaults - everyone gets screen time + app blocking
      await AsyncStorage.setItem('appBlockingEnabled', 'true');
      setAppBlockingEnabled(true);
      
      // Migrate old mode to bonus toggle
      if (oldGameMode === 'money') {
        console.log('💰 Migrating to Money bonus mode');
        await AsyncStorage.setItem('moneyModeEnabled', 'true');
        setMoneyModeEnabled(true);
        await AsyncStorage.setItem('viceModeEnabled', 'false');
        setViceModeEnabled(false);
      } else if (oldGameMode === 'vice') {
        console.log('🎯 Migrating to Vice bonus mode');
        await AsyncStorage.setItem('viceModeEnabled', 'true');
        setViceModeEnabled(true);
        await AsyncStorage.setItem('moneyModeEnabled', 'false');
        setMoneyModeEnabled(false);
      } else {
        // Was in screen time mode or no mode set - disable bonuses
        console.log('⏱️ Screen time only - no bonus modes');
        await AsyncStorage.setItem('moneyModeEnabled', 'false');
        await AsyncStorage.setItem('viceModeEnabled', 'false');
        setMoneyModeEnabled(false);
        setViceModeEnabled(false);
      }
      
      // Clean up old keys
      await AsyncStorage.removeItem('savedGameMode');
      await AsyncStorage.removeItem('gameMode');
      
      // Mark migration complete
      await AsyncStorage.setItem('gameModesMigrated', 'true');
      
      console.log('✅ Game mode migration complete!');
      
      // Show user a notification about the change
      setAlertConfig({
        title: '✨ App Updated!',
        message: 'Screen Time is now your base mode and always active. You can add Money or Carrot & Stick as bonus rewards in settings!',
        buttons: [{ text: 'Got it!', onPress: () => setAlertVisible(false) }]
      });
      setAlertVisible(true);
      
    } catch (error) {
      console.error('❌ Error during game mode migration:', error);
    }
  };

  migrateToNewGameModeSystem();
}, []);
```
