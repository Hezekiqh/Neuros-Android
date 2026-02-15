# 📊 Calendar Progress Bar - Red Background Fill

## Feature Update
Updated the calendar day tiles to show **incomplete routines as RED**, just like the HeaderBlock progress bars.

## What Changed

### Before:
- Completion bar only showed green for completed portion
- Rest of the bar was transparent/invisible
- Hard to see how much was incomplete

### After:
- **RED background** shows the incomplete portion (100%)
- **GREEN fill** overlays on top to show completed portion
- Visual matches the HeaderBlock consistency bar style
- Clear visual of both completed AND incomplete routines

## Implementation

### Visual Structure:
```
┌────────────────────────────┐
│  Day Tile (48x48px)       │
│                            │
│         20                 │  ← Day number
│          F                 │  ← Weekday initial
│                            │
└────────────────────────────┘
  ████████████████████████████  ← Red background (100%)
  ████████░░░░░░░░░░░░░░░░░░░  ← Green overlay (30% completion)
```

### Code Changes:

**GameCalendar.js - Completion Bar Structure:**
```javascript
{/* Completion Bar - Red background with green/red fill */}
{!isFuture && (
  <View style={styles.completionBarContainer}>
    {/* Red background (incomplete portion) */}
    <View style={[styles.completionBarBg, { 
      backgroundColor: '#ff0844',
    }]} />
    {/* Green/Red fill (completed portion) */}
    {completion > 0 && (
      <View style={[styles.completionBar, { 
        backgroundColor: completionColor,
        width: `${completion}%`,
      }]} />
    )}
  </View>
)}
```

**New Styles:**
```javascript
completionBarContainer: {
  position: 'absolute',
  bottom: 0,
  left: 0,
  right: 0,
  height: 3,
  overflow: 'hidden',
},
completionBarBg: {
  position: 'absolute',
  bottom: 0,
  left: 0,
  right: 0,
  height: 3,
  width: '100%',  // Always 100% red background
},
completionBar: {
  position: 'absolute',
  bottom: 0,
  left: 0,
  height: 3,
  zIndex: 1,  // Fill overlays on top of red background
},
```

## Visual Examples

### Friday (6 missed routines, 4 completed out of 10):
```
┌──────────┐
│    13    │
│     F    │
└──────────┘
████████████  ← 100% red background
████░░░░░░░░  ← 40% green fill (4/10 completed)
```

### Perfect Day (10/10 completed):
```
┌──────────┐
│    14    │
│     S    │
└──────────┘
████████████  ← 100% green fill (covers all red)
```

### Zero Completion Day (0/10 completed):
```
┌──────────┐
│    12    │
│     T    │
└──────────┘
████████████  ← 100% red (no green overlay)
```

### Future Day (not yet happened):
```
┌──────────┐
│    21    │
│     S    │
└──────────┘
            ← No bar shown (future date)
```

## Color System

- **🔴 Red (#ff0844):** Incomplete routines / background fill
- **🟢 Green (#00ff88):** Completed routines (at least 1 done)
- **⚫ No Bar:** Future dates (not yet applicable)

## Visual Consistency

This matches the **HeaderBlock Weekly Consistency Bar**:
- Red background = incomplete
- Green overlay = completed
- Percentage-based width
- Clear visual progress indicator

## Files Modified

- `/components/Screens/Attributes/components/GameCalendar.js`
  - Updated completion bar rendering (lines ~151-165)
  - Added `completionBarContainer` style
  - Added `completionBarBg` style
  - Updated `completionBar` style with z-index

## Result

✅ Calendar now visually shows both:
- **What you DID complete** (green portion)
- **What you DIDN'T complete** (red portion)

✅ Matches HeaderBlock's progress bar style

✅ Clear visual feedback for missed routines

✅ Works with the unique routine counting fix (repeatable routines count once)
