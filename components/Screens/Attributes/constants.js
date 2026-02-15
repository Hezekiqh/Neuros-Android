// Shared constants for Attributes screen components

export const LOCATIONS = [
  { id: 'home', name: 'HOME', icon: 'home' },
  { id: 'work', name: 'WORK', icon: 'briefcase' },
  { id: 'school', name: 'SCHOOL', icon: 'graduation-cap' },
  { id: 'out', name: 'OUT', icon: 'walking' },
  { id: 'gym', name: 'GYM', icon: 'dumbbell' },
  { id: 'other', name: 'OTHER', icon: 'map-marker-alt' },
];

// Locations with 'all' option for filter dropdowns
export const LOCATION_FILTER_OPTIONS = [
  { id: 'all', name: 'ALL', icon: 'globe' },
  ...LOCATIONS.filter(loc => loc.id !== 'school'), // ActionsView doesn't include school
];

export const PRIORITY_LEVELS = [
  { level: 1, label: '!!!', color: '#ff4757' },
  { level: 2, label: '!!', color: '#ff9800' },
  { level: 3, label: '!', color: '#4dd4ff' },
  { level: 4, label: '', color: '#00ff88' },
];

// Default categories for Actions/Promises when user has no custom attributes
export const DEFAULT_CATEGORIES = [
  { id: 'spiritual', name: 'SPIRITUAL', icon: 'praying-hands', color: '#9b59b6' },
  { id: 'mental', name: 'MENTAL', icon: 'brain', color: '#0097b2' },
  { id: 'health', name: 'HEALTH', icon: 'dumbbell', color: '#c0392b' },
  { id: 'work', name: 'WORK', icon: 'briefcase', color: '#2e6da4' },
  { id: 'learning', name: 'LEARNING', icon: 'star', color: '#d4a017' },
  { id: 'cleaning', name: 'CLEANING', icon: 'broom', color: '#1e8449' },
  { id: 'finances', name: 'FINANCES', icon: 'money-bill-wave', color: '#1d8348' },
  { id: 'relationships', name: 'RELATIONSHIPS', icon: 'heart', color: '#c0397e' },
  { id: 'hustle', name: 'HUSTLE', icon: 'running', color: '#c87f0a' },
  { id: 'self-care', name: 'SELF CARE', icon: 'spa', color: '#b5507a' },
  { id: 'other', name: 'OTHER', icon: 'question-circle', color: '#7f8c8d' },
];

// Routine categories (time-of-day and activity types)
export const ROUTINE_CATEGORIES = [
  { id: 'morning', name: 'MORNING', icon: 'sun', color: '#FFB347' },           // Warm orange
  { id: 'afternoon', name: 'AFTERNOON', icon: 'cloud-sun', color: '#87CEEB' }, // Sky blue
  { id: 'evening', name: 'EVENING', icon: 'cloud-moon', color: '#DDA0DD' },    // Soft purple
  { id: 'night', name: 'NIGHT', icon: 'moon', color: '#6B5B95' },              // Deep purple
  { id: 'school', name: 'SCHOOL', icon: 'graduation-cap', color: '#50C878' },  // Emerald green
  { id: 'gym', name: 'GYM', icon: 'dumbbell', color: '#FF6B6B' },              // Energy red
  { id: 'self-care', name: 'SELF-CARE', icon: 'spa', color: '#98D8C8' },       // Mint green
  { id: 'productivity', name: 'FOCUS', icon: 'brain', color: '#F7DC6F' },      // Golden yellow
  { id: 'health', name: 'HEALTH', icon: 'heartbeat', color: '#FF69B4' },       // Hot pink
];

// Days of the week for routine scheduling
export const DAYS_OF_WEEK = [
  { id: 'monday', short: 'M' },
  { id: 'tuesday', short: 'T' },
  { id: 'wednesday', short: 'W' },
  { id: 'thursday', short: 'T' },
  { id: 'friday', short: 'F' },
  { id: 'saturday', short: 'S' },
  { id: 'sunday', short: 'S' },
];

// Category filter options for dropdowns (different colors/icons than DEFAULT_CATEGORIES)
export const CATEGORY_FILTER_OPTIONS = [
  { id: 'spiritual', name: 'SPIRITUAL', icon: 'pray', color: '#9b59b6' },
  { id: 'mental', name: 'MENTAL', icon: 'brain', color: '#3498db' },
  { id: 'physical', name: 'PHYSICAL', icon: 'dumbbell', color: '#e74c3c' },
  { id: 'self-improvement', name: 'SELF-IMPROVEMENT', icon: 'star', color: '#f1c40f' },
  { id: 'cleaning', name: 'CLEANING', icon: 'broom', color: '#2ecc71' },
  { id: 'finances', name: 'FINANCES', icon: 'dollar-sign', color: '#27ae60' },
  { id: 'work', name: 'WORK', icon: 'briefcase', color: '#4a90d9' },
  { id: 'relationships', name: 'RELATIONSHIPS', icon: 'heart', color: '#e91e63' },
  { id: 'dopamine', name: 'DOPAMINE', icon: 'bolt', color: '#ff5722' },
  { id: 'hustle', name: 'HUSTLE', icon: 'running', color: '#ff9800' },
  { id: 'other', name: 'OTHER', icon: 'question-circle', color: '#95a5a6' },
];

// Gameplan/Sort modes
export const GAMEPLAN_MODES = [
  { id: 'all', name: 'ALL', icon: 'list-ul' },
  { id: 'priority', name: 'PRIORITY', icon: 'bolt' },
  { id: 'deadline', name: 'DEADLINE', icon: 'clock' },
  { id: 'combo', name: 'COMBO', icon: 'bullseye' },
  { id: 'date-oldest', name: 'DATE ADDED (OLDEST)', icon: 'sort-amount-up' },
  { id: 'date-newest', name: 'DATE ADDED (NEWEST)', icon: 'sort-amount-down' },
  { id: 'pastdue', name: 'LATE OBJECTIVES', icon: 'exclamation-triangle' },
];

// Location icons mapping (for ActionCard)
export const LOCATION_ICONS = {
  home: 'home',
  work: 'briefcase',
  school: 'graduation-cap',
  gym: 'dumbbell',
  out: 'walking',
  other: 'map-marker-alt',
};

// Priority colors mapping (for ActionCard)
// Priority 1 = Most urgent (!!!), Priority 3+ = Low urgency (!)
export const PRIORITY_COLORS = {
  1: { color: '#ff4757', label: '!!!' },
  2: { color: '#ff9800', label: '!!' },
  3: { color: '#4dd4ff', label: '!' },
  4: { color: '#00ff88', label: '' },
  5: { color: '#00ff88', label: '' },
};
