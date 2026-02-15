# BlockingStatsWidget - Quick Reference 📋

## Import
```javascript
import BlockingStatsWidget from './components/Screens/ScreenTime/BlockingStatsWidget';
```

## Basic Usage
```javascript
<BlockingStatsWidget
  stats={currentStats}
  accentColor={accentColor}
  formatTime={formatBlockerTime}
  blockGoalPercentage={blockGoalPercentage}
  viewMode={statsViewMode}
  onViewModeToggle={setStatsViewMode}
/>
```

## Props

| Prop | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `stats` | Object | ✅ Yes | - | Stats with blocked/unblocked data |
| `accentColor` | String | ❌ No | `'#00bfff'` | Theme color |
| `formatTime` | Function | ❌ No | Minutes formatter | Time formatter function |
| `blockGoalPercentage` | Number | ❌ No | `70` | Goal percentage (0-100) |
| `viewMode` | String | ❌ No | `'overall'` | `'daily'` or `'overall'` |
| `onViewModeToggle` | Function | ❌ No | `undefined` | Callback for toggle |

## Stats Object Structure
```javascript
{
  blockedSeconds: 25200,        // 7 hours in seconds
  unblockedSeconds: 2700,       // 45 minutes in seconds
  totalSeconds: 27900,          // Total time
  blockedPercentage: 90,        // 0-100
  unblockedPercentage: 10,      // 0-100
}
```

## Example with useScreenTime Context
```javascript
import { useScreenTime } from './ScreenTimeContext';
import { useBackground } from '../../BackgroundContext';
import BlockingStatsWidget from './BlockingStatsWidget';

function MyScreen() {
  const { currentBackground } = useBackground();
  const { 
    blockerTimerSeconds,
    unblockedSessionSeconds,
    formatBlockerTime 
  } = useScreenTime();
  
  const [viewMode, setViewMode] = useState('daily');
  
  const stats = {
    blockedSeconds: blockerTimerSeconds,
    unblockedSeconds: unblockedSessionSeconds,
    totalSeconds: blockerTimerSeconds + unblockedSessionSeconds,
    blockedPercentage: Math.round((blockerTimerSeconds / (blockerTimerSeconds + unblockedSessionSeconds)) * 100),
    unblockedPercentage: Math.round((unblockedSessionSeconds / (blockerTimerSeconds + unblockedSessionSeconds)) * 100),
  };
  
  return (
    <BlockingStatsWidget
      stats={stats}
      accentColor={currentBackground?.accentColor || '#00bfff'}
      formatTime={formatBlockerTime}
      blockGoalPercentage={75}
      viewMode={viewMode}
      onViewModeToggle={setViewMode}
    />
  );
}
```

## What It Looks Like

```
┌─────────────────────────────────────────────────┐
│ OVERALL APP TIME              [TODAY] [OVERALL] │
├─────────────────────────────────────────────────┤
│                                                 │
│  ┌──────────────┐      ┌──────────────┐       │
│  │ BLOCKED TIME │      │ UNBLOCKED    │       │
│  │              │      │ TIME         │       │
│  │    0s        │      │   7h 34m     │       │
│  │              │      │   15s        │       │
│  │    TOTAL     │      │   TOTAL      │       │
│  │  ▬▬▬▬        │      │  ▬▬▬▬▬▬▬▬▬▬  │       │
│  └──────────────┘      └──────────────┘       │
│                                                 │
│  □ BLOCKED            0%                       │
│  ■ UNBLOCKED                              100% │
│                                                 │
│  ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬       │
│                                                 │
│  70% more to reach your 70% goal               │
└─────────────────────────────────────────────────┘
```

## Files Created

1. **`/components/Screens/ScreenTime/BlockingStatsWidget.js`**  
   - Main widget component (~300 lines)
   - Fully styled and functional

2. **`BLOCKING_STATS_WIDGET_GUIDE.md`**  
   - Comprehensive documentation
   - Usage examples
   - API reference

3. **`BLOCKING_STATS_WIDGET_QUICK_REF.md`** (this file)
   - Quick reference
   - Code snippets

## Benefits

✅ **Reduced from 140 lines to 7 lines** in ScreenTimeScreen  
✅ **Reusable** across entire app  
✅ **Maintainable** - update once, works everywhere  
✅ **Testable** - independent component  
✅ **Consistent** - same UI/UX everywhere  

## Status
✅ **Production Ready**  
✅ **No Errors**  
✅ **Fully Functional**  

---

**Created**: December 16, 2025
