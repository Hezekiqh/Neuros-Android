# Scheduled Daily Notifications Implementation

## Overview
This feature adds 4 daily scheduled notifications to motivate and inform users:

1. **9:00 AM - Consistency Update** 📊
   - Message: "You're X% consistent in your last 3 days... Aim for 1% more today!"
   - Calculates 3-day consistency from activity_log
   - Dynamic encouragement based on current consistency level

2. **9:05 AM - Leaderboard Update** 🏆
   - Message: "Your Card Vault Rank is #X, you moved up/down Y spots since yesterday!"
   - Compares current rank with yesterday's saved rank
   - Shows movement direction with appropriate emoji

3. **3:00 PM - Block Time Challenge** ⏱️
   - Message: "Your Average Block Time Per Day is X... Let's beat your PR!"
   - Fetches stats from daily_blocking_stats table
   - Compares average with personal record (PR)

4. **6:00 PM - Routine Reminder** ⏰
   - Message: "Even if it's late, finish those routines! Fulfill those promises!"
   - Simple motivational reminder for evening routine completion

## Files Created/Modified

### New Files:
1. `/components/services/ScheduledNotificationService.js`
   - Core service class for managing all scheduled notifications
   - Handles scheduling, cancellation, and settings persistence
   - Fetches dynamic data from Supabase for notification content

2. `/components/Screens/Settings/ScheduledNotificationsSettings.js`
   - Reusable UI component for notification settings
   - Toggle switches for each notification type
   - Master toggle to enable/disable all notifications

### Modified Files:
1. `/components/UserContext.js`
   - Added import for ScheduledNotificationService
   - Initializes service when user loads in `loadUserData()`

2. `/components/Screens/Stats/StatsScreen.js`
   - Added import for ScheduledNotificationsSettings component
   - Displays settings UI in notification settings section

## Data Sources

### Consistency Calculation
```javascript
// From activity_log table
SELECT completion_date 
FROM activity_log 
WHERE user_id = ? 
AND completion_date >= (today - 3 days)
AND completion_date <= today

// Unique active days / 3 = consistency percentage
```

### Leaderboard Rank
```javascript
// From profiles table, ordered by total_cards
SELECT id, total_cards 
FROM profiles 
ORDER BY total_cards DESC

// User's position in the list = rank
```

### Block Time Stats
```javascript
// From daily_blocking_stats table
SELECT blocked_seconds 
FROM daily_blocking_stats 
WHERE user_id = ? 
ORDER BY date DESC 
LIMIT 30

// Average = sum / count
// PR = max(blocked_seconds)
```

## Storage Keys
- `scheduled_notifications_settings` - User preferences for each notification
- `leaderboard_yesterday_rank` - Yesterday's rank for movement calculation
- `block_time_personal_record` - User's best block time (optional)

## Notification Scheduling
All notifications use Expo's daily repeat trigger:
```javascript
trigger: {
  hour: X,
  minute: Y,
  repeats: true,
  type: Notifications.SchedulableTriggerInputTypes.DAILY,
}
```

## User Settings Structure
```javascript
{
  enabled: true,           // Master toggle
  consistency9am: true,    // 9 AM consistency
  leaderboard9am: true,    // 9 AM leaderboard
  blockTime3pm: true,      // 3 PM block time
  routineReminder6pm: true // 6 PM routine reminder
}
```

## UI Location
Settings are accessible in:
- **Stats Screen** → Bell icon → Notification Settings section → "DAILY NOTIFICATIONS" container

## Testing
To test notifications immediately (without waiting for scheduled time):
1. Open the app
2. Go to Stats screen
3. Toggle notifications on/off to reschedule
4. Use Expo Go to test notification delivery

For production testing:
1. Set device time close to notification time
2. Background the app
3. Wait for notification to fire

## Future Enhancements
- [ ] Allow custom times for each notification
- [ ] Add notification sound customization
- [ ] Weekly summary notification
- [ ] Streak milestone notifications
- [ ] Challenge completion notifications
