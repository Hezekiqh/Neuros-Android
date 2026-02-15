# Screen Time Tutorial Slideshow Feature

## Overview
Replaced the static "How It Works" section on the ScreenTimeScreen with an interactive tutorial button that opens a slideshow modal using CustomAlert styling.

## Changes Made

### 1. Added State Management
```javascript
const [showTutorial, setShowTutorial] = useState(false);
const [tutorialStep, setTutorialStep] = useState(0);
```

### 2. Tutorial Slides Data
Created 6 tutorial slides covering:
1. **🧠 The Philosophy** - Explains the dopamine channeling concept
2. **⚡ Earn Your Time** - How to bank minutes through routines
3. **⏱️ 5-Minute Minimum** - Session minimum requirements
4. **🎯 Start a Session** - How to unlock apps
5. **🚀 The Result** - Brain rewiring benefits
6. **🎴 Bonus: Trading Cards** - TCG easter egg

### 3. Navigation Functions
- `handleOpenTutorial()` - Opens tutorial from first slide
- `handleNextTutorial()` - Advances to next slide or closes on last slide
- `handlePrevTutorial()` - Goes back to previous slide
- `handleCloseTutorial()` - Closes tutorial and resets to first slide

### 4. Updated renderGameModeInfo()
Replaced the long scrollable content section with a single interactive button:
- Shows "HOW IT WORKS" title
- Displays "Tap to view interactive tutorial" subtitle
- Features school icon and play button
- Color-coded to match current game mode
- Launches tutorial slideshow on press

### 5. CustomAlert Integration
The tutorial uses the existing CustomAlert component with:
- Title for each slide
- Message with tutorial content
- Icon (changes per slide)
- Icon color (blue for most, gold for TCG slide)
- Details showing progress (e.g., "1 / 6")
- Navigation buttons:
  - **First slide**: "Next →" and "Skip"
  - **Middle slides**: "← Back", "Next →", and "Close"
  - **Last slide**: "← Back", "Got it!", and "Close"

## User Experience

### Before
- Long, scrollable "How It Works" section
- All content visible at once
- Different content for each game mode
- Takes up significant screen space

### After
- Compact tutorial button
- Clean, minimalist design
- Interactive slideshow experience
- Consistent Orbitron font styling (via CustomAlert)
- Progressive disclosure of information
- User-controlled pace
- Easy navigation between slides
- Can skip or close anytime

## Visual Design
- Button styled with game mode colors
- Neon glow effects matching theme
- School icon for education context
- Play button indicating interactivity
- Slide counter shows progress
- Smooth modal transitions

## Benefits
1. **Cleaner Interface** - Reduces visual clutter on main screen
2. **Better UX** - Interactive slideshow is more engaging
3. **Consistent Styling** - Uses established CustomAlert design
4. **Flexible** - Easy to add/modify slides
5. **Accessible** - Users can revisit tutorial anytime
6. **Progressive** - Information revealed step-by-step

## Technical Details

### File Modified
- `/components/Screens/ScreenTime/ScreenTimeScreen.js`

### Dependencies
- `CustomAlert` component (already imported)
- Ionicons for icons

### State Flow
1. User taps "HOW IT WORKS" button
2. `handleOpenTutorial()` sets `showTutorial=true`, `tutorialStep=0`
3. CustomAlert displays with current slide data
4. User navigates with "Next", "Back", or "Close" buttons
5. On last slide "Got it!", tutorial closes and resets

### Data Structure
```javascript
const TUTORIAL_SLIDES = [
  {
    id: 1,
    title: '🧠 The Philosophy',
    message: '...',
    icon: 'bulb',
    iconColor: '#00bfff',
  },
  // ... more slides
];
```

## Future Enhancements
Potential improvements:
- Add animations between slides
- Include inline images or GIFs
- Add mode-specific tutorials (money, vice)
- Track tutorial completion
- Show tutorial on first app launch
- Add "Don't show again" option
- Include interactive elements in slides
