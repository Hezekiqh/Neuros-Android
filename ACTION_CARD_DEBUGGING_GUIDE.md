# 🔍 ACTION CARD DEBUGGING GUIDE

## Issue
The EnhancedSmallWinModal passes time and category incorrectly to the ActionCard display.

## Debug Logs Added

### 1️⃣ EnhancedSmallWinModal.js (Lines 224-272)
**When**: Action is being saved
**Prefix**: 🔵 (save start) & 🟢 (callback trigger)

**Log Points**:
```
🔵 [EnhancedSmallWinModal] Saving action data: {
  actionName, location, priority, deadline, categoryUuid, 
  selectedCategoryName, selectedCategoryColor
}

🟢 [EnhancedSmallWinModal] UPDATE/INSERT - Passing to parent: {
  All saved fields including deadline and attribute_id
}
```

**What to Check**:
- ✅ `deadline` is in ISO format (e.g., "2025-11-24T18:30:00.000Z")
- ✅ `categoryUuid` is a valid UUID string
- ✅ `selectedCategoryName` matches what was chosen
- ❌ If `deadline` is null when not set
- ❌ If `categoryUuid` is undefined

---

### 2️⃣ ActionsView.js (Lines 17-53)
**When**: Component mounts or actions/attributes change
**Prefix**: 🟠 (initial props)

**Log Points**:
```
🟠 [ActionsView] Props received: {
  actionsCount, pastDueActionsCount, availableAttributesCount,
  availableAttributesList [{ id, name, color, icon }]
}

🟠 [ActionsView] First 3 actions: [{
  id, name, deadline, attribute_id, location, priority
}]
```

**What to Check**:
- ✅ `availableAttributesCount` > 0 (categories loaded)
- ✅ Each action has `attribute_id` matching a category
- ✅ `deadline` is populated on actions that have deadlines
- ❌ Empty attributes list (categories not loading)
- ❌ Actions with null/undefined `attribute_id`

---

### 3️⃣ ActionsView.js - Render Loop (Lines 590-638)
**When**: Each action renders
**Prefix**: 🔷 (per-action analysis) & 🟣 (after ActionCard)

**Log Points**:
```
🔷 [ActionsView] Rendering action "Mission Name": {
  actionId, actionName, deadline, deadlineType,
  attributeId, foundAttribute, categoryData,
  availableAttributesCount
}

🟣 [ActionsView] ActionCard rendered for "Mission Name" with: {
  hasDeadline, hasCategoryData, categoryName, categoryColor, categoryIcon
}
```

**What to Check**:
- ✅ `foundAttribute: true` (category found in availableAttributes)
- ✅ `categoryData` has `name`, `color`, `icon` fields
- ✅ `deadline` type is string, not null
- ❌ `foundAttribute: false` (category UUID mismatch)
- ❌ `categoryData: null` (couldn't construct category data)
- ❌ `deadline: null` when deadline was set

---

### 4️⃣ ActionCard.js (Lines 74-91)
**When**: ActionCard component mounts/updates
**Prefix**: 🟡 (component lifecycle)

**Log Points**:
```
🟡 [ActionCard] Props received for "Mission Name": {
  actionId, actionName, deadline, categoryData,
  categoryName, categoryColor, categoryIcon,
  priorityLevel, location
}
```

**What to Check**:
- ✅ `deadline` matches what was set in modal
- ✅ `categoryData` has all 3 fields (name, color, icon)
- ✅ `categoryName` displays correctly
- ✅ `categoryColor` is the right hex value
- ❌ `deadline: undefined` (lost during data flow)
- ❌ `categoryData: null` (never made it through)
- ❌ `categoryColor: undefined` (category data incomplete)

---

## Data Flow Trace

```
Modal Input (User selects time & category)
    ↓
EnhancedSmallWinModal.handleSave() 
    🔵 Logs: actionName, deadline (ISO), categoryUuid
    ↓
onCompleteWin(winData, false) callback
    🟢 Logs: Full winData object with deadline and attribute_id
    ↓
AttributesScreen.handleActionCompleted() 
    Calls loadAllData()
    ↓
loadAllData() fetches actions and attributes from Supabase
    ↓
ActionsView receives props
    🟠 Logs: actions array and availableAttributes array
    ↓
For each action in render loop:
    🔷 Logs: Lookup attribute in availableAttributes
    - Matches action.attribute_id with availableAttributes[].id
    - Constructs categoryData from found attribute
    ↓
ActionCard receives action + categoryData
    🟣 & 🟡 Logs: Show what ActionCard receives
    ↓
ActionCard displays deadline using getDeadlineDisplay(action.deadline)
ActionCard displays category using categoryData
```

---

## Common Issues & Diagnosis

### Issue: Deadline shows wrong time
**Check logs for**:
1. 🔵 - Is deadline in ISO format?
2. 🟠 - Is deadline in the action?
3. 🔷 - Is deadline still there before ActionCard?
4. 🟡 - What deadline is ActionCard receiving?

**Likely causes**:
- Timezone conversion error in modal
- ISO format parsing issue
- Deadline lost in data flow

---

### Issue: Category not showing or wrong category
**Check logs for**:
1. 🟠 - Are availableAttributes populated?
2. 🔷 - `foundAttribute: true` or false?
3. 🟣 - Is `categoryData` null?
4. 🟡 - What's in `categoryData`?

**Likely causes**:
- `attribute_id` doesn't match any category UUID
- Category lookup failed
- availableAttributes not loading from database

---

### Issue: Time showing in 24-hour instead of 12-hour
**Check logs for**:
1. 🔵 - `deadline` format (should be ISO)
2. 🟡 - `deadline` value received in ActionCard
3. Look at `getDeadlineDisplay()` function in ActionCard.js

**Likely causes**:
- `getDeadlineDisplay()` function not converting correctly
- Hours aren't being parsed as integers
- Timezone offset causing wrong hours

---

## How to Use These Logs

### Step 1: Reproduce Issue
Create a new side mission with:
- A deadline time (e.g., 3:30 PM today)
- A specific category

### Step 2: Check Console Output
Look for all 4 log prefixes in order:
```
🟠 [ActionsView] Props received
🔵 [EnhancedSmallWinModal] Saving action data  (may have already run)
🟢 [EnhancedSmallWinModal] Passing to parent
🔷 [ActionsView] Rendering action
🟣 [ActionsView] ActionCard rendered
🟡 [ActionCard] Props received
```

### Step 3: Compare Values
At each stage, verify:
- 🔵 → 🟢: Is deadline/category preserved?
- 🟢 → 🟠: Did database return the data?
- 🟠 → 🔷: Did lookup find category?
- 🔷 → 🟣: Did ActionCard receive it?
- 🟣 → 🟡: Is it the same?

### Step 4: Identify Break Point
Find where data stops flowing correctly:
- If breaks between 🔵-🟢: Modal saving issue
- If breaks between 🟢-🟠: Database query issue
- If breaks between 🟠-🔷: Attribute lookup issue
- If breaks between 🔷-🟣: Category data construction issue
- If breaks between 🟣-🟡: Props not passing to child

---

## Log Color Guide

| Prefix | Meaning | When |
|--------|---------|------|
| 🔵 | Modal saving starts | Clicked save button |
| 🟢 | Modal sending data to parent | After DB insert/update |
| 🟠 | Component receives props | Initial mount or update |
| 🔷 | Per-action analysis | Each action in render loop |
| 🟣 | After ActionCard render | Each action card created |
| 🟡 | ActionCard lifecycle | Component mount/update |

---

## Example: Expected Log Sequence

When creating action "Study Math" with "Mental" category at "3:30 PM":

```
🟠 [ActionsView] Props received:
  actionsCount: 5,
  availableAttributesCount: 8,
  availableAttributesList: [
    { id: "uuid-mental", name: "MENTAL", color: "#3498db", icon: "brain" },
    ...
  ]

🔵 [EnhancedSmallWinModal] Saving action data:
  actionName: "Study Math",
  deadline: "2025-11-24T15:30:00.000Z",
  categoryUuid: "uuid-mental"

🟢 [EnhancedSmallWinModal] INSERT - DB returned:
  id: "new-action-uuid",
  name: "Study Math",
  deadline: "2025-11-24T15:30:00.000Z",
  attribute_id: "uuid-mental"

🔷 [ActionsView] Rendering action "Study Math":
  attributeId: "uuid-mental",
  foundAttribute: true,
  categoryData: {
    name: "MENTAL",
    color: "#3498db",
    icon: "brain"
  }

🟣 [ActionsView] ActionCard rendered for "Study Math" with:
  hasDeadline: true,
  hasCategoryData: true,
  categoryName: "MENTAL",
  categoryColor: "#3498db"

🟡 [ActionCard] Props received for "Study Math":
  deadline: "2025-11-24T15:30:00.000Z",
  categoryData: {
    name: "MENTAL",
    color: "#3498db",
    icon: "brain"
  }
```

---

## To Remove Logs Later

Search and remove all lines with these prefixes:
- `console.log('🟠` - ActionsView initial
- `console.log('🔵` - Modal saving
- `console.log('🟢` - Modal callback
- `console.log('🔷` - Action render analysis
- `console.log('🟣` - After ActionCard
- `console.log('🟡` - ActionCard lifecycle

Use: Cmd+Shift+H (Replace) → Find: `console.log('🟠` → Replace: (empty)

---

**Last Updated**: November 23, 2025
**Status**: Active Debugging
