# Card Reveal Flow - Visual Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                     CARD SELECTION FLOW                         │
└─────────────────────────────────────────────────────────────────┘

PHASE 1: FLIPPING
═══════════════════════════════════════════════════════════════════
┌───────────────────────────────────────────────────────────────┐
│  Choose your cards (0/3 selected)                            │
│                                                               │
│         ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐        │
│         │  ?  │  │  ?  │  │  ?  │  │  ?  │  │  ?  │        │
│         │     │  │     │  │     │  │     │  │     │        │
│         └─────┘  └─────┘  └─────┘  └─────┘  └─────┘        │
│                                                               │
│   [<]          [TAP TO FLIP]          [>]                    │
└───────────────────────────────────────────────────────────────┘
         User navigates and flips 3 cards
                      ↓
┌───────────────────────────────────────────────────────────────┐
│  Choose your cards (3/3 selected) ✓                          │
│                                                               │
│    ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐            │
│    │ 🎴  │  │  ?  │  │ 🎴  │  │  ?  │  │ 🎴  │            │
│    │Card1│  │     │  │Card3│  │     │  │Card5│            │
│    └─────┘  └─────┘  └─────┘  └─────┘  └─────┘            │
│   (flipped) (hidden) (flipped) (hidden) (flipped)            │
└───────────────────────────────────────────────────────────────┘


PHASE 2: REVEALING (NEW!)
═══════════════════════════════════════════════════════════════════
After 3rd card selected → Zoom out view

┌───────────────────────────────────────────────────────────────┐
│  Let's see what you passed on...                             │
│                                                               │
│  ┌───┐    ┌───┐    ┌───┐    ┌───┐    ┌───┐                │
│  │🎴 │    │ ? │    │🎴 │    │ ? │    │🎴 │                │
│  │C1 │    │   │    │C3 │    │   │    │C5 │                │
│  └───┘    └───┘    └───┘    └───┘    └───┘                │
│  (60%)    (60%)    (60%)    (60%)    (60%)                  │
│                                                               │
│               [REVEAL FIRST CARD]                             │
└───────────────────────────────────────────────────────────────┘
         User taps "REVEAL FIRST CARD"
                      ↓
┌───────────────────────────────────────────────────────────────┐
│  Let's see what you passed on...                             │
│                                                               │
│  ╔═════╗                                                      │
│  ║ 🎴  ║  ← FOCUSED (120% scale, centered)                  │
│  ║Card2║                                                      │
│  ║ ⭐  ║  ← Rarity glow visible                             │
│  ╚═════╝                                                      │
│                                                               │
│  Other cards dimmed (50% scale, 30% opacity)                 │
│                                                               │
│              [REVEAL SECOND CARD]                             │
└───────────────────────────────────────────────────────────────┘
         User taps "REVEAL SECOND CARD"
                      ↓
┌───────────────────────────────────────────────────────────────┐
│  Let's see what you passed on...                             │
│                                                               │
│                           ╔═════╗                             │
│                           ║ 🎴  ║  ← FOCUSED                 │
│                           ║Card4║                             │
│                           ║ ⭐  ║  ← Rarity glow              │
│                           ╚═════╝                             │
│                                                               │
│  Other cards dimmed (50% scale, 30% opacity)                 │
│                                                               │
│                  [VIEW SUMMARY]                               │
└───────────────────────────────────────────────────────────────┘


PHASE 3: FINAL_REVIEW (NEW!)
═══════════════════════════════════════════════════════════════════
User taps "VIEW SUMMARY"
                      ↓
┌───────────────────────────────────────────────────────────────┐
│  Here's what you chose vs what you passed on                 │
│ ┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓ │
│ ┃                                                         ┃ │
│ ┃  ✅ YOUR CHOSEN CARDS                                   ┃ │
│ ┃                                                         ┃ │
│ ┃    ┌──────┐    ┌──────┐    ┌──────┐                   ┃ │
│ ┃    │ 🎴   │    │ 🎴   │    │ 🎴   │                   ┃ │
│ ┃    │Card1 │    │Card3 │    │Card5 │                   ┃ │
│ ┃    │⭐ ⭐ │    │⭐ ⭐ │    │⭐ ⭐ │                   ┃ │
│ ┃    └──────┘    └──────┘    └──────┘                   ┃ │
│ ┃    "Warrior"   "Mage"     "Rogue"                      ┃ │
│ ┃                                                         ┃ │
│ ┃━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┃ │
│ ┃                                                         ┃ │
│ ┃  ❌ CARDS YOU PASSED ON                                ┃ │
│ ┃                                                         ┃ │
│ ┃         ┌──────┐         ┌──────┐                      ┃ │
│ ┃         │ 🎴   │         │ 🎴   │                      ┃ │
│ ┃         │Card2 │         │Card4 │                      ┃ │
│ ┃         │⭐    │         │⭐ ⭐ │                      ┃ │
│ ┃         └──────┘         └──────┘                      ┃ │
│ ┃         "Healer"        "Tank"                         ┃ │
│ ┃         (60% opacity)   (60% opacity)                  ┃ │
│ ┃                                                         ┃ │
│ ┃            ┌────────────────────┐                      ┃ │
│ ┃            │  KEEP MY CARDS  ✓  │                      ┃ │
│ ┃            └────────────────────┘                      ┃ │
│ ┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛ │
└───────────────────────────────────────────────────────────────┘
         User taps "KEEP MY CARDS"
                      ↓
                 Adds 3 cards to vault
                      ↓
                 Shows success alerts
                      ↓
                  Modal closes


═══════════════════════════════════════════════════════════════════
                        ANIMATION TIMELINE
═══════════════════════════════════════════════════════════════════

T=0ms      User selects 3rd card
           ↓
T=500ms    All cards zoom out (60% scale) + move down (50px Y)
           Phase → REVEALING
           Title: "Let's see what you passed on..."
           ↓
T=???      User taps "REVEAL FIRST CARD" (user-controlled)
           ↓
T=0ms      First hidden card:
           - Scales to 120%
           - Moves to center (Y: -20px)
           - Full opacity (1.0)
           Other cards:
           - Scale to 50%
           - Opacity to 30%
           ↓
T=300ms    First hidden card FLIPS
           Rarity glow becomes visible
           currentRevealIndex = 1
           ↓
T=???      User taps "REVEAL SECOND CARD" (user-controlled)
           ↓
T=0ms      Second hidden card:
           - Scales to 120%
           - Moves to center (Y: -20px)
           - Full opacity (1.0)
           Other cards:
           - Scale to 50%
           - Opacity to 30%
           ↓
T=300ms    Second hidden card FLIPS
           Rarity glow becomes visible
           currentRevealIndex = 2
           Button text → "VIEW SUMMARY"
           ↓
T=???      User taps "VIEW SUMMARY" (user-controlled)
           ↓
T=500ms    Phase → FINAL_REVIEW
           Show full review screen
           Title: "Here's what you chose vs what you passed on"
           ↓
T=???      User taps "KEEP MY CARDS" (user-controlled)
           ↓
T=0ms      onKeep() called
           Adds 3 cards to vault
           Modal closes
           Success alerts display


═══════════════════════════════════════════════════════════════════
                      CARD SCALING REFERENCE
═══════════════════════════════════════════════════════════════════

FLIPPING Phase (selecting cards):
  - Focused card (center):  1.0x scale
  - Side cards:             0.7x scale

REVEALING Phase (after 3 selected):
  - Initial zoom out:       0.6x scale (all cards)
  - Focused reveal card:    1.2x scale (120%, enlarged)
  - Dimmed cards:           0.5x scale (50%, smaller)

FINAL_REVIEW Phase:
  - Review card images:     100px width, 120px height (fixed size)
  - No scaling animations   (static display)


═══════════════════════════════════════════════════════════════════
                        OPACITY REFERENCE
═══════════════════════════════════════════════════════════════════

FLIPPING Phase:
  - All cards:              1.0 opacity (fully visible)

REVEALING Phase:
  - Focused reveal card:    1.0 opacity (full brightness)
  - Dimmed cards:           0.3 opacity (30%, heavily dimmed)

FINAL_REVIEW Phase:
  - Chosen cards:           1.0 opacity (full brightness)
  - Passed cards:           0.6 opacity (60%, slightly dimmed)


═══════════════════════════════════════════════════════════════════
                      RARITY GLOW COLORS
═══════════════════════════════════════════════════════════════════

Legendary (5):  #FFD700 (Gold)      ⭐⭐⭐⭐⭐
Epic (4):       #9d4edd (Purple)    ⭐⭐⭐⭐
Rare (3):       #4d94ff (Blue)      ⭐⭐⭐
Uncommon (2):   #00ff88 (Green)     ⭐⭐
Common (1):     #999999 (Gray)      ⭐

Glows are visible:
- During FLIPPING phase (when card is flipped)
- During REVEALING phase (after each card flips)
- During FINAL_REVIEW phase (all cards show glows)

Shadow radius: 20px (FINAL_REVIEW), 35px (FLIPPING/REVEALING)


═══════════════════════════════════════════════════════════════════
                        USER INTERACTIONS
═══════════════════════════════════════════════════════════════════

FLIPPING Phase:
  [◄]              Navigate to previous card
  [►]              Navigate to next card
  [TAP TO FLIP]    Select current card (if < 3 selected)

REVEALING Phase:
  [REVEAL FIRST CARD]    Focus and flip first hidden card
  [REVEAL SECOND CARD]   Focus and flip second hidden card
  [VIEW SUMMARY]         Transition to final review

FINAL_REVIEW Phase:
  [KEEP MY CARDS]        Confirm selection, add to vault, close modal


═══════════════════════════════════════════════════════════════════
                          EDGE CASES
═══════════════════════════════════════════════════════════════════

✅ User selects exactly 3 cards
   → REVEALING phase triggers normally

❌ User tries to select 4th card
   → Button disabled, "SELECTED" text shows

✅ User taps reveal button for each hidden card
   → Cards revealed sequentially

✅ All 5 cards revealed in FINAL_REVIEW
   → All show rarity glows (chosen + passed)

✅ User taps "KEEP MY CARDS"
   → 3 selected cards added to vault
   → Modal closes
   → Success alerts display


═══════════════════════════════════════════════════════════════════
```
