import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Modal, 
  TextInput, 
  TouchableOpacity, 
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  Alert
} from 'react-native';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import DateTimePicker from '@react-native-community/datetimepicker';
import CustomAlert from '../../CustomAlert';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { notificationService } from '../../services/NotificationService';
import { ROUTINE_CATEGORIES, DAYS_OF_WEEK } from './constants';
import { supabase } from '../../Superbase/supabaseClient';

// Icon library for custom categories
const ICON_LIBRARY = [
  // Lifestyle
  { name: 'sun', label: 'Sun' },
  { name: 'moon', label: 'Moon' },
  { name: 'star', label: 'Star' },
  { name: 'heart', label: 'Heart' },
  { name: 'home', label: 'Home' },
  { name: 'bed', label: 'Bed' },
  { name: 'coffee', label: 'Coffee' },
  { name: 'utensils', label: 'Food' },
  { name: 'apple-alt', label: 'Apple' },
  { name: 'carrot', label: 'Carrot' },
  // Fitness & Health
  { name: 'dumbbell', label: 'Gym' },
  { name: 'running', label: 'Running' },
  { name: 'walking', label: 'Walking' },
  { name: 'biking', label: 'Biking' },
  { name: 'swimming-pool', label: 'Swimming' },
  { name: 'heartbeat', label: 'Health' },
  { name: 'medkit', label: 'Medical' },
  { name: 'brain', label: 'Mind' },
  { name: 'spa', label: 'Spa' },
  // Work & Productivity
  { name: 'briefcase', label: 'Work' },
  { name: 'laptop', label: 'Laptop' },
  { name: 'tasks', label: 'Tasks' },
  { name: 'clipboard-list', label: 'List' },
  { name: 'chart-line', label: 'Growth' },
  { name: 'lightbulb', label: 'Ideas' },
  { name: 'bullseye', label: 'Goals' },
  { name: 'trophy', label: 'Trophy' },
  // Learning & Creative
  { name: 'book', label: 'Book' },
  { name: 'book-open', label: 'Reading' },
  { name: 'graduation-cap', label: 'Study' },
  { name: 'pencil-alt', label: 'Writing' },
  { name: 'paint-brush', label: 'Art' },
  { name: 'palette', label: 'Palette' },
  { name: 'music', label: 'Music' },
  { name: 'guitar', label: 'Guitar' },
  { name: 'camera', label: 'Photo' },
  // Social & Communication
  { name: 'users', label: 'Friends' },
  { name: 'user-friends', label: 'Social' },
  { name: 'comments', label: 'Chat' },
  { name: 'phone', label: 'Phone' },
  { name: 'envelope', label: 'Email' },
  { name: 'hands-helping', label: 'Help' },
  // Finance & Shopping
  { name: 'dollar-sign', label: 'Money' },
  { name: 'piggy-bank', label: 'Savings' },
  { name: 'shopping-cart', label: 'Shopping' },
  { name: 'shopping-bag', label: 'Bag' },
  // Nature & Outdoors
  { name: 'tree', label: 'Nature' },
  { name: 'leaf', label: 'Leaf' },
  { name: 'seedling', label: 'Plant' },
  { name: 'mountain', label: 'Mountain' },
  { name: 'water', label: 'Water' },
  { name: 'paw', label: 'Pets' },
  // Transportation
  { name: 'car', label: 'Car' },
  { name: 'bus', label: 'Bus' },
  { name: 'plane', label: 'Travel' },
  // Tech & Gaming
  { name: 'gamepad', label: 'Gaming' },
  { name: 'code', label: 'Code' },
  { name: 'robot', label: 'Robot' },
  // Household
  { name: 'broom', label: 'Clean' },
  { name: 'soap', label: 'Wash' },
  { name: 'tshirt', label: 'Laundry' },
  { name: 'tools', label: 'Tools' },
  // Misc
  { name: 'pray', label: 'Pray' },
  { name: 'bolt', label: 'Energy' },
  { name: 'fire', label: 'Fire' },
  { name: 'gem', label: 'Gem' },
  { name: 'magic', label: 'Magic' },
  { name: 'rocket', label: 'Rocket' },
  { name: 'flag', label: 'Flag' },
  { name: 'check-circle', label: 'Check' },
];

// Color palette for custom categories
const COLOR_PALETTE = [
  '#FF6B6B', // Red
  '#FF8E72', // Coral
  '#FFA94D', // Orange
  '#FFD43B', // Yellow
  '#A9E34B', // Lime
  '#69DB7C', // Green
  '#38D9A9', // Teal
  '#3BC9DB', // Cyan
  '#4DABF7', // Blue
  '#748FFC', // Indigo
  '#9775FA', // Purple
  '#DA77F2', // Violet
  '#F783AC', // Pink
  '#868E96', // Gray
];

// Alias for backward compatibility within this file
const CATEGORIES = ROUTINE_CATEGORIES;
const DAYS = DAYS_OF_WEEK;

// Map activity type names/emojis to Ionicon or FontAwesome5 names
const getActivityIcon = (icon, name) => {
  // If there's already an icon and it's not an emoji (only contains letters, numbers, and hyphens)
  if (icon && /^[a-z0-9-]+$/.test(icon)) {
    return icon;
  }
  
  // If it's an emoji, return it directly
  if (icon && !/^[a-z0-9-]+$/.test(icon)) {
    return icon;
  }
  
  // Otherwise, map based on the category name or common emojis
  const nameUpper = (name || '').toUpperCase();
  const iconStr = String(icon || '');
  
  // Map by name
  if (nameUpper.includes('FITNESS') || nameUpper.includes('WORKOUT') || nameUpper.includes('EXERCISE')) return 'fitness';
  if (nameUpper.includes('WORK') || nameUpper.includes('CAREER') || nameUpper.includes('JOB')) return 'briefcase';
  if (nameUpper.includes('HEALTH') || nameUpper.includes('MEDICAL')) return 'medical';
  if (nameUpper.includes('FOOD') || nameUpper.includes('NUTRITION') || nameUpper.includes('MEAL')) return 'restaurant';
  if (nameUpper.includes('SLEEP') || nameUpper.includes('REST')) return 'moon';
  if (nameUpper.includes('SOCIAL') || nameUpper.includes('FRIEND') || nameUpper.includes('FAMILY')) return 'people';
  if (nameUpper.includes('LEARN') || nameUpper.includes('STUDY') || nameUpper.includes('EDUCATION')) return 'school';
  if (nameUpper.includes('CREATIVE') || nameUpper.includes('ART') || nameUpper.includes('MUSIC')) return 'color-palette';
  if (nameUpper.includes('FINANCE') || nameUpper.includes('MONEY') || nameUpper.includes('BUDGET')) return 'cash';
  if (nameUpper.includes('HOME') || nameUpper.includes('HOUSE') || nameUpper.includes('CHORE')) return 'home';
  if (nameUpper.includes('MIND') || nameUpper.includes('MENTAL') || nameUpper.includes('MEDITATION')) return 'brain';
  if (nameUpper.includes('HOBBY') || nameUpper.includes('FUN') || nameUpper.includes('PLAY')) return 'game-controller';
  if (nameUpper.includes('NATURE') || nameUpper.includes('OUTDOOR')) return 'leaf';
  if (nameUpper.includes('TECH') || nameUpper.includes('DIGITAL') || nameUpper.includes('CODE')) return 'code-slash';
  if (nameUpper.includes('SHOP') || nameUpper.includes('PURCHASE')) return 'cart';
  if (nameUpper.includes('TRAVEL') || nameUpper.includes('TRIP')) return 'airplane';
  if (nameUpper.includes('READ') || nameUpper.includes('BOOK')) return 'book';
  if (nameUpper.includes('WRITE') || nameUpper.includes('JOURNAL')) return 'create';
  if (nameUpper.includes('COMMUTE') || nameUpper.includes('TRANSPORT')) return 'car';
  if (nameUpper.includes('CLEAN') || nameUpper.includes('TIDY')) return 'sparkles';
  
  // Map by common emojis (if they're in the icon string)
  if (iconStr.includes('💪') || iconStr.includes('🏃') || iconStr.includes('⚽')) return 'fitness';
  if (iconStr.includes('💼') || iconStr.includes('👔')) return 'briefcase';
  if (iconStr.includes('❤') || iconStr.includes('🏥') || iconStr.includes('💊')) return 'medical';
  if (iconStr.includes('🍎') || iconStr.includes('🥗') || iconStr.includes('🍽')) return 'restaurant';
  if (iconStr.includes('😴') || iconStr.includes('🛏') || iconStr.includes('🌙')) return 'moon';
  if (iconStr.includes('👥') || iconStr.includes('👨') || iconStr.includes('👪')) return 'people';
  if (iconStr.includes('📚') || iconStr.includes('🎓') || iconStr.includes('✏')) return 'school';
  if (iconStr.includes('🎨') || iconStr.includes('🎭') || iconStr.includes('🎵')) return 'color-palette';
  if (iconStr.includes('💰') || iconStr.includes('💵') || iconStr.includes('💳')) return 'cash';
  if (iconStr.includes('🏠') || iconStr.includes('🏡')) return 'home';
  if (iconStr.includes('🧠') || iconStr.includes('🧘') || iconStr.includes('🕉')) return 'brain';
  if (iconStr.includes('🎮') || iconStr.includes('🎯') || iconStr.includes('🎲')) return 'game-controller';
  if (iconStr.includes('🌳') || iconStr.includes('🌲') || iconStr.includes('🍃')) return 'leaf';
  if (iconStr.includes('💻') || iconStr.includes('⌨') || iconStr.includes('🖥')) return 'code-slash';
  if (iconStr.includes('🛒') || iconStr.includes('🛍')) return 'cart';
  if (iconStr.includes('✈') || iconStr.includes('🧳') || iconStr.includes('🗺')) return 'airplane';
  if (iconStr.includes('📖') || iconStr.includes('📕') || iconStr.includes('📗')) return 'book';
  if (iconStr.includes('✍') || iconStr.includes('📝')) return 'create';
  if (iconStr.includes('🚗') || iconStr.includes('🚙') || iconStr.includes('🚕')) return 'car';
  if (iconStr.includes('✨') || iconStr.includes('🧹') || iconStr.includes('🧽')) return 'sparkles';
  
  // Default fallback
  return 'star';
};

// Using imported DAYS_OF_WEEK and ROUTINE_CATEGORIES from constants.js
// Aliased as DAYS and CATEGORIES for backward compatibility

// Routine Templates - Complete routines users can apply with one tap
const ROUTINE_TEMPLATES = [
  {
    id: 'morning-energizer',
    name: 'MORNING ENERGIZER',
    icon: 'sunny',
    emoji: '☀️',
    description: 'Start your day with energy',
    tasks: [
      'Wake up alarm',
      'Drink 16oz water',
      'Make bed',
      '5 min stretching',
      'Cold shower (2 min)',
      'Healthy breakfast',
      'Review today\'s goals'
    ],
    time: { start: '6:00 AM', end: '7:30 AM' }
  },
  {
    id: 'night-wind-down',
    name: 'NIGHT WIND DOWN',
    icon: 'moon',
    emoji: '🌙',
    description: 'Peaceful evening routine',
    tasks: [
      'Set devices aside',
      'Dim all lights',
      'Light dinner or snack',
      '15 min walk/stretch',
      'Journal 3 wins today',
      'Prepare tomorrow\'s outfit',
      'Skincare routine',
      'Read 10 pages',
      'Lights out by 10 PM'
    ],
    time: { start: '8:00 PM', end: '10:00 PM' }
  },
  {
    id: 'after-school',
    name: 'AFTER SCHOOL',
    icon: 'school',
    emoji: '🎒',
    description: 'Productive afternoon flow',
    tasks: [
      'Arrive home',
      'Change into comfy clothes',
      'Healthy snack + water',
      'Review homework list',
      '45 min focused study',
      '15 min break/walk',
      '30 min homework/projects',
      'Free time activities'
    ],
    time: { start: '3:00 PM', end: '6:00 PM' }
  },
  {
    id: 'after-work',
    name: 'AFTER WORK',
    icon: 'briefcase',
    emoji: '💼',
    description: 'Decompress and recharge',
    tasks: [
      'Leave office/sign off',
      'Change out of work clothes',
      '10 min decompression walk',
      'Healthy snack',
      'Review personal goals',
      '30 min workout/exercise',
      'Shower and refresh',
      'Plan evening activities'
    ],
    time: { start: '5:00 PM', end: '8:00 PM' }
  },
  {
    id: 'average-school-day',
    name: 'SCHOOL DAY',
    icon: 'book',
    emoji: '📚',
    description: 'Full day school routine',
    tasks: [
      'Morning alarm',
      'Quick breakfast',
      'Pack lunch & backpack',
      'Review class schedule',
      'Attend all classes',
      'Lunch break',
      'After-school activities',
      'Study session',
      'Family dinner',
      'Prep for tomorrow'
    ],
    time: { start: '7:00 AM', end: '9:00 PM' }
  },
  {
    id: 'average-workday',
    name: 'WORKDAY',
    icon: 'laptop',
    emoji: '💻',
    description: 'Productive work day flow',
    tasks: [
      'Morning coffee ritual',
      'Review daily priorities',
      'Commute/workspace setup',
      '2hr deep work block',
      'Lunch & short walk',
      'Meetings & collaboration',
      'Email & admin tasks',
      'End-of-day review',
      'Shutdown routine'
    ],
    time: { start: '7:00 AM', end: '6:00 PM' }
  },
  {
    id: 'workout-routine',
    name: 'WORKOUT',
    icon: 'fitness',
    emoji: '💪',
    description: 'Complete fitness session',
    tasks: [
      'Pre-workout snack',
      'Workout playlist ready',
      '5 min dynamic warmup',
      '15 min cardio',
      '30 min strength training',
      '10 min core exercises',
      '5 min cooldown stretch',
      'Protein shake/recovery',
      'Log workout progress'
    ],
    time: { start: '6:00 AM', end: '7:30 AM' }
  },
  {
    id: 'study-session',
    name: 'STUDY SESSION',
    icon: 'book-outline',
    emoji: '✏️',
    description: 'Focused learning time',
    tasks: [
      'Clear desk space',
      'Gather all materials',
      'Review learning objectives',
      '25 min focused study',
      '5 min break/walk',
      '25 min deep work',
      '5 min break',
      'Practice problems/review',
      'Summarize key points',
      'Plan next session'
    ],
    time: { start: '4:00 PM', end: '6:00 PM' }
  }
];

const MORNING_TASK_SUGGESTIONS = [
  'Brush Teeth',
  'Make Bed',
  'Meditate',
  'Journal',
  'Drink Water',
  'Coffee / Tea',
  'Stretch',
  'Quick Workout',
  'Plan Day',
  'Read 5 Pages',
  'Gratitude List',
  'Shower'
];
const MIDDAY1_TASK_SUGGESTIONS = [
  'Healthy Snack',
  'Walk Break',
  'Inbox Zero',
  'Top Priority Task',
  'Deep Work 30m',
  'Stand & Stretch',
  'Hydrate',
  'Mindful Breathing',
  'Check Calendar',
  'Quick Cleanup'
];
const MIDDAY2_TASK_SUGGESTIONS = [
  'Light Lunch Prep',
  'Focus Sprint',
  'Review Goals',
  'Learning Session',
  'Reply Messages',
  'Short Walk',
  'Brainstorm Ideas',
  'Tidy Workspace',
  'Hydrate Again'
];
const EVENING_TASK_SUGGESTIONS = [
  'Prepare Tomorrow Clothes',
  'Light Dinner',
  'Family Time',
  'Read / Audiobook',
  'Reflection Journal',
  'Plan Tomorrow 3 Tasks',
  'Stretch / Mobility',
  'Skincare',
  'Digital Detox',
  'Sleep Prep'
];

const SUGGESTIONS_BY_SLOT = {
  morning: MORNING_TASK_SUGGESTIONS,
  midday1: MIDDAY1_TASK_SUGGESTIONS,
  midday2: MIDDAY2_TASK_SUGGESTIONS,
  evening: EVENING_TASK_SUGGESTIONS,
};

const getDefaultRoutineSlot = (routineName='') => {
  const n = routineName.toUpperCase();
  if (n.includes('MORNING')) return 'morning';
  if (n.includes('MID DAY 1')) return 'midday1';
  if (n.includes('MID DAY 2')) return 'midday2';
  if (n.includes('EVENING')) return 'evening';
  return null;
};

const isMorningRoutineContext = (routineName) => {
  if (!routineName) return false;
  const upper = routineName.toUpperCase();
  return upper.includes('MORNING');
};

// Convert 12-hour time to 24-hour format
const convertTo24Hour = (hour, minute, period) => {
  let hour24 = parseInt(hour);
  
  if (period === 'PM' && hour24 !== 12) {
    hour24 += 12;
  } else if (period === 'AM' && hour24 === 12) {
    hour24 = 0;
  }
  
  return `${String(hour24).padStart(2, '0')}:${minute}`;
};

// Task Item Component with Reorder Buttons
const TaskItem = ({ 
  task, 
  index, 
  currentBackground, 
  updateTask, 
  removeTask, 
  moveTaskUp,
  moveTaskDown,
  saving,
  totalTasks,
  isFirst,
  isLast,
  textColor,
  borderColor,
  placeholderColor
}) => {
  return (
    <View style={styles.taskRow}>
      {/* Reorder Buttons */}
      <View style={styles.reorderButtons}>
        <TouchableOpacity 
          style={[styles.reorderButton, { opacity: isFirst ? 0.3 : 1 }]}
          onPress={() => !isFirst && moveTaskUp(index)}
          disabled={saving || isFirst}
        >
          <Ionicons 
            name="chevron-up" 
            size={18} 
            color={textColor}
          />
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.reorderButton, { opacity: isLast ? 0.3 : 1 }]}
          onPress={() => !isLast && moveTaskDown(index)}
          disabled={saving || isLast}
        >
          <Ionicons 
            name="chevron-down" 
            size={18} 
            color={textColor}
          />
        </TouchableOpacity>
      </View>

      {/* Task Input */}
      <TextInput
        style={[styles.taskInput, { 
          color: textColor,
          borderColor: borderColor + '80',
          backgroundColor: 'transparent'
        }]}
        placeholder={`Step ${index + 1}`}
        placeholderTextColor={placeholderColor}
        value={task}
        onChangeText={(value) => updateTask(index, value)}
        editable={!saving}
      />

      {/* Remove Button */}
      {totalTasks > 1 && (
        <TouchableOpacity 
          onPress={() => removeTask(index)} 
          style={styles.removeButton}
          disabled={saving}
        >
          <Ionicons 
            name="close-circle" 
            size={24} 
            color={placeholderColor}
          />
        </TouchableOpacity>
      )}
    </View>
  );
};

export default function RoutineBuilder({ 
  visible, 
  onClose, 
  currentBackground,
  userId,
  editingRoutine = null,
  onSaveRoutine
}) {
  // Form state
  const [currentStep, setCurrentStep] = useState(0); // 0 What, 1 When & Where
  const STEPS = [
    { key: 'what', title: 'WHAT' },
    { key: 'when', title: 'WHEN & WHERE' }
  ];
  const [showTemplateSheet, setShowTemplateSheet] = useState(false); // Templates bottom sheet
  const MIN_VISIBLE_TASK_ROWS = 5;
  const [routineName, setRoutineName] = useState('');
  const [category, setCategory] = useState(null); // No default selection
  const [why, setWhy] = useState('');
  const [tasks, setTasks] = useState(['']);
  const [stepsText, setStepsText] = useState(''); // NEW: Text area for steps
  const [startHour, setStartHour] = useState('8');
  const [startMinute, setStartMinute] = useState('00');
  const [startPeriod, setStartPeriod] = useState('AM');
  const [endHour, setEndHour] = useState('9');
  const [endMinute, setEndMinute] = useState('00');
  const [endPeriod, setEndPeriod] = useState('AM');
  const [activeDays, setActiveDays] = useState(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']); // Default to every day
  const [saving, setSaving] = useState(false);
  const [showStartTimePicker, setShowStartTimePicker] = useState(false);
  const [isStartTimeSet, setIsStartTimeSet] = useState(false);
  const [displayedTitle, setDisplayedTitle] = useState('');
  // REMOVED: screenTimeReward
  const [showEndTimePicker, setShowEndTimePicker] = useState(false);
  const [tempTime, setTempTime] = useState(new Date());
  const [isDirty, setIsDirty] = useState(false);
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertConfig, setAlertConfig] = useState({ title: '', message: '', buttons: [] });
  const [isRepeatable, setIsRepeatable] = useState(false);
  const [enableReminder, setEnableReminder] = useState(false); // NEW: Notification reminder toggle
  
  const [loading, setLoading] = useState(true);
  
  // Custom category state
  const [userCategories, setUserCategories] = useState([]); // User's custom categories from DB
  const [showCreateCategory, setShowCreateCategory] = useState(false); // Show create category modal
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('star');
  const [newCategoryColor, setNewCategoryColor] = useState('#4DABF7');
  const [savingCategory, setSavingCategory] = useState(false);

  // Detect light themes for better contrast
  const isLightTheme = currentBackground?.id === 'pastel' || currentBackground?.id === 'minimalWhite';
  const textColor = isLightTheme ? '#333333' : currentBackground?.accentColor;
  const borderColor = isLightTheme ? '#333333' : currentBackground?.accentColor;
  const placeholderColor = isLightTheme ? '#555555' : (currentBackground?.accentColor + '60');

  // Typewriter effect for the title - Undertale style (matching OnboardingScreen)
  useEffect(() => {
    setDisplayedTitle(''); // Reset when title changes
    let currentIndex = 0;
    const titleText = editingRoutine ? 'EDIT ROUTINE' : 'CREATE ROUTINE';
    
    const typewriterInterval = setInterval(() => {
      if (currentIndex <= titleText.length) {
        setDisplayedTitle(titleText.substring(0, currentIndex));
        currentIndex++;
      } else {
        clearInterval(typewriterInterval);
      }
    }, 50); // 50ms per character for Undertale-like speed

    return () => clearInterval(typewriterInterval);
  }, [visible, editingRoutine]);

  // Load user's custom categories from database
  const loadUserCategories = async () => {
    if (!userId) return;
    try {
      const { data, error } = await supabase
        .from('user_attributes')
        .select('*')
        .eq('user_id', userId)
        .order('name', { ascending: true });
      
      if (error) {
        console.error('Error loading user categories:', error);
        return;
      }
      
      // Transform to category format
      const customCategories = (data || []).map(attr => ({
        id: `custom_${attr.id}`,
        name: attr.name,
        icon: attr.icon || 'star',
        color: attr.color || '#4DABF7',
        isCustom: true,
        dbId: attr.id, // Keep reference to DB id
      }));
      
      setUserCategories(customCategories);
    } catch (error) {
      console.error('Error loading user categories:', error);
    }
  };
  
  // Save new custom category to database
  const saveCustomCategory = async () => {
    if (!newCategoryName.trim()) {
      Alert.alert('Name Required', 'Please enter a name for your category.');
      return;
    }
    
    if (!userId) {
      Alert.alert('Error', 'User not found. Please try again.');
      return;
    }
    
    setSavingCategory(true);
    
    try {
      const { data, error } = await supabase
        .from('user_attributes')
        .insert({
          user_id: userId,
          name: newCategoryName.trim().toUpperCase(),
          icon: newCategoryIcon,
          color: newCategoryColor,
        })
        .select()
        .single();
      
      if (error) {
        console.error('Error saving category:', error);
        Alert.alert('Error', 'Failed to create category. Please try again.');
        return;
      }
      
      // Add to local state
      const newCategory = {
        id: `custom_${data.id}`,
        name: data.name,
        icon: data.icon,
        color: data.color,
        isCustom: true,
        dbId: data.id,
      };
      
      setUserCategories(prev => [...prev, newCategory]);
      
      // Auto-select the new category
      setCategory(newCategory.id);
      
      // Reset form and close modal
      setNewCategoryName('');
      setNewCategoryIcon('star');
      setNewCategoryColor('#4DABF7');
      setShowCreateCategory(false);
      
      Alert.alert('Success!', `Category "${data.name}" created!`);
      
    } catch (error) {
      console.error('Error saving category:', error);
      Alert.alert('Error', 'Failed to create category. Please try again.');
    } finally {
      setSavingCategory(false);
    }
  };

  // Initialize form on open
  useEffect(() => {
    if (visible) {
      setLoading(true);
      setCurrentStep(0); // reset wizard on open
      loadUserCategories(); // Load user's custom categories
      setLoading(false);
    }
  }, [visible, editingRoutine]);

  // Populate form when editing
  useEffect(() => {
    if (editingRoutine) {
      setRoutineName(editingRoutine.name);
      setCategory(editingRoutine.category || editingRoutine.location || null); // Support both old and new
      setWhy(editingRoutine.why || '');
      const routineTasks = editingRoutine.tasks || [''];
      setTasks(routineTasks);
      // Convert tasks array to text for the text area
      setStepsText(routineTasks.filter(t => t.trim() !== '').join('\n'));
      
      // Parse start time
      const startTimeStr = editingRoutine.start_time || editingRoutine.startTime || '08:00';
      const [startH, startM] = startTimeStr.split(':');
      const startHourNum = parseInt(startH);
      setStartHour(startHourNum > 12 ? String(startHourNum - 12) : startHourNum === 0 ? '12' : String(startHourNum));
      setStartMinute(startM);
      setStartPeriod(startHourNum >= 12 ? 'PM' : 'AM');
      
      // Parse end time
      const endTimeStr = editingRoutine.end_time || editingRoutine.endTime || '09:00';
      const [endH, endM] = endTimeStr.split(':');
      const endHourNum = parseInt(endH);
      setEndHour(endHourNum > 12 ? String(endHourNum - 12) : endHourNum === 0 ? '12' : String(endHourNum));
      setEndMinute(endM);
      setEndPeriod(endHourNum >= 12 ? 'PM' : 'AM');
      
      setActiveDays(editingRoutine.active_days || editingRoutine.activeDays || []);
      setIsStartTimeSet(true); // For existing routines, start time is already set
      // REMOVED: screen time reward population logic
      setIsRepeatable(editingRoutine.is_repeatable || false);
      setEnableReminder(editingRoutine.enable_reminder || false); // Load reminder setting
      
    } else if (visible) {
      // This is a NEW routine, reset the form
      resetForm();
    }
    setIsDirty(false); // Reset dirty state when form is populated or reset
  }, [editingRoutine, visible]);

  const resetForm = () => {
    setRoutineName('');
    setCategory(null); // No default selection
    setWhy('');
    setTasks(['']);
    setStepsText(''); // Reset steps text area
    // Default start time to 12:00 PM for new routines
    setStartHour('12');
    setStartMinute('00');
    setStartPeriod('PM');
    // Set a default end time as well, e.g., 4 hours later
    setEndHour('4');
    setEndMinute('00');
    setEndPeriod('PM');
    setActiveDays(['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']); // Default to every day
    setIsStartTimeSet(false); // For new routines, user must set start time
    setIsRepeatable(false);
    setEnableReminder(false); // Reset reminder
    setIsDirty(false);
  };

  const addTask = () => {
    setTasks([...tasks, '']);
    setIsDirty(true);
  };

  const updateTask = (index, value) => {
    const newTasks = [...tasks];
    newTasks[index] = value;
    setTasks(newTasks);
    setIsDirty(true);
  };

  const removeTask = (index) => {
    const newTasks = tasks.filter((_, i) => i !== index);
    setTasks(newTasks.length > 0 ? newTasks : ['']);
    setIsDirty(true);
  };

  const moveTaskUp = (index) => {
    if (index > 0) {
      const newTasks = [...tasks];
      [newTasks[index - 1], newTasks[index]] = [newTasks[index], newTasks[index - 1]];
      setTasks(newTasks);
      setIsDirty(true);
    }
  };

  const moveTaskDown = (index) => {
    if (index < tasks.length - 1) {
      const newTasks = [...tasks];
      [newTasks[index], newTasks[index + 1]] = [newTasks[index + 1], newTasks[index]];
      setTasks(newTasks);
      setIsDirty(true);
    }
  };

  const reorderTasks = (fromIndex, toIndex) => {
    const newTasks = [...tasks];
    const [movedTask] = newTasks.splice(fromIndex, 1);
    newTasks.splice(toIndex, 0, movedTask);
    setTasks(newTasks);
    setIsDirty(true);
  };

  const formatDisplayTime = (hour, minute, period) => {
    return `${hour}:${minute} ${period}`;
  };

  const handleStartTimeChange = (event, selectedTime) => {
    // On Android, close picker after selection. On iOS, keep it open for Done button
    if (Platform.OS !== 'ios') {
      setShowStartTimePicker(false);
    }
    if (selectedTime) {
      // Set Start Time
      const startHours = selectedTime.getHours();
      const startMinutes = selectedTime.getMinutes();
      const startDisplayHour = startHours === 0 ? 12 : startHours > 12 ? startHours - 12 : startHours;
      const startAmPm = startHours >= 12 ? 'PM' : 'AM';
      
      setStartHour(String(startDisplayHour));
      setStartMinute(String(startMinutes).padStart(2, '0'));
      setStartPeriod(startAmPm);
      setTempTime(selectedTime);

      // Automatically set End Time 4 hours later
      const endTime = new Date(selectedTime.getTime() + 4 * 60 * 60 * 1000);
      const endHours = endTime.getHours();
      const endMinutes = endTime.getMinutes();
      const endDisplayHour = endHours === 0 ? 12 : endHours > 12 ? endHours - 12 : endHours;
      const endAmPm = endHours >= 12 ? 'PM' : 'AM';

      setEndHour(String(endDisplayHour));
      setEndMinute(String(endMinutes).padStart(2, '0'));
      setEndPeriod(endAmPm);

      // Mark that the user has now set the start time
      setIsStartTimeSet(true);
      setIsDirty(true);
    }
  };

  const handleEndTimeChange = (event, selectedTime) => {
    // On Android, close picker after selection. On iOS, keep it open for Done button
    if (Platform.OS !== 'ios') {
      setShowEndTimePicker(false);
    }
    if (selectedTime) {
      const hours = selectedTime.getHours();
      const minutes = selectedTime.getMinutes();
      const displayHour = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
      const period = hours >= 12 ? 'PM' : 'AM';
      
      setEndHour(String(displayHour));
      setEndMinute(String(minutes).padStart(2, '0'));
      setEndPeriod(period);
      setIsDirty(true);
    }
  };

  const toggleDay = (dayId) => {
    if (activeDays.includes(dayId)) {
      setActiveDays(activeDays.filter(d => d !== dayId));
    } else {
      setActiveDays([...activeDays, dayId]);
    }
    setIsDirty(true);
  };

  // ============================================
  // FIXED handleSave function with hardcoded reward
  // ============================================
  const handleSave = async (newTasks) => {
    
    if (saving) {
      console.warn('🔵 [BUILDER] ⚠️ Already saving, ignoring duplicate call');
      return;
    }
    
    setSaving(true);
    
    // 1. Format data for Supabase - Convert stepsText to array
    const finalTasks = stepsText
      .split('\n')
      .map(line => line.trim())
      .filter(line => line !== '');
    
    // Validate: Require at least one step
    if (finalTasks.length === 0) {
      setAlertConfig({
        title: 'Steps Required',
        message: 'Please add at least one step to your routine. Steps help you stay focused and track your progress!',
        buttons: [{ text: 'OK' }]
      });
      setAlertVisible(true);
      setSaving(false);
      return;
    }
    
    const startTime24 = convertTo24Hour(startHour, startMinute, startPeriod);
    const endTime24 = convertTo24Hour(endHour, endMinute, endPeriod);

    const routineData = {
      id: editingRoutine?.id, // Keep ID for updates
      user_id: userId,
      name: routineName,
      type: 'routine', // Default type since categories removed
      category: category, // NEW: category field
      location: category, // Keep for backward compatibility
      tasks: finalTasks,
      start_time: startTime24,
      end_time: endTime24,
      active_days: activeDays,
      xp_reward: 100, // Hardcoded for now
      screen_time_reward: 15, // Hardcoded for now
      has_time_window: true, // Assuming true for now
      window_start_time: startTime24,
      window_end_time: endTime24,
      is_repeatable: isRepeatable,
      enable_reminder: enableReminder, // NEW: Save reminder setting
    };


    try {
      // 2. Call the parent save handler
      const savedRoutine = await onSaveRoutine(routineData, editingRoutine);
      
      
      // 3. Schedule or cancel routine reminder notifications
      const routineId = savedRoutine?.id || editingRoutine?.id || `temp_${Date.now()}`;
      
      if (enableReminder && routineName && activeDays.length > 0) {
        
        // Convert active days to weekday numbers (1=Sunday, 2=Monday, etc.)
        const dayToWeekday = {
          'sunday': 1,
          'monday': 2,
          'tuesday': 3,
          'wednesday': 4,
          'thursday': 5,
          'friday': 6,
          'saturday': 7,
        };
        
        const weekdays = activeDays.map(day => dayToWeekday[day]).filter(Boolean);
        
        // Parse hour for notification
        let notifHour = parseInt(startHour);
        if (startPeriod === 'PM' && notifHour !== 12) {
          notifHour += 12;
        } else if (startPeriod === 'AM' && notifHour === 12) {
          notifHour = 0;
        }
        
        await notificationService.scheduleRoutineReminder({
          routineName: routineName,
          routineId: routineId,
          hour: notifHour,
          minute: parseInt(startMinute),
          weekdays: weekdays,
        });
        
      } else {
        // Cancel any existing reminders for this routine
        await notificationService.cancelRoutineReminders(routineId);
      }
      
      
      // 4. Close the modal on success
      onClose();

    } catch (error) {
      console.error('❌ [BUILDER] Error saving routine:', error);
      console.error('❌ [BUILDER] Error details:', error.message, error.stack);
      setAlertConfig({
        title: 'Save Failed',
        message: 'Could not save the routine. Please try again.',
        buttons: [{ text: 'OK' }]
      });
      setAlertVisible(true);
    } finally {
      setSaving(false);
    }
  };

  // Clone function - creates a copy of the current routine as a new routine
  const handleClone = async () => {
    
    if (saving) {
      console.warn('🔵 [BUILDER] ⚠️ Already saving, ignoring duplicate call');
      return;
    }
    
    setSaving(true);
    
    // Format data for Supabase (same as save, but without ID) - use stepsText
    const finalTasks = stepsText
      .split('\n')
      .map(line => line.trim())
      .filter(line => line !== '');
    const startTime24 = convertTo24Hour(startHour, startMinute, startPeriod);
    const endTime24 = convertTo24Hour(endHour, endMinute, endPeriod);

    const routineData = {
      // NO ID - this will create a new routine
      user_id: userId,
      name: routineName + ' (Copy)', // Add " (Copy)" to distinguish
      type: 'routine', // Default type since categories removed
      category: category, // NEW: category field
      location: category, // Keep for backward compatibility
      tasks: finalTasks,
      start_time: startTime24,
      end_time: endTime24,
      active_days: activeDays,
      xp_reward: 100,
      screen_time_reward: 15,
      has_time_window: true,
      window_start_time: startTime24,
      window_end_time: endTime24,
      is_repeatable: isRepeatable,
      enable_reminder: enableReminder, // Include reminder in clone
    };


    try {
      // Call save handler without editingRoutine (creates new)
      await onSaveRoutine(routineData, null);
      
      
      // Close the modal on success
      onClose();

    } catch (error) {
      console.error('❌ [BUILDER] Error cloning routine:', error);
      console.error('❌ [BUILDER] Error details:', error.message, error.stack);
      setAlertConfig({
        title: 'Clone Failed',
        message: 'Could not clone the routine. Please try again.',
        buttons: [{ text: 'OK' }]
      });
      setAlertVisible(true);
    } finally {
      setSaving(false);
    }
  };

  const handleExit = () => {
    if (isDirty) {
      setAlertConfig({
        title: "Unsaved Changes",
        message: "You have unsaved changes. Would you like to save them?",
        buttons: [
          {
            text: "Save & Exit",
            onPress: async () => {
              setAlertVisible(false);
              await handleSave();
              // `onClose` is called inside `handleSave` on success
            },
          },
          {
            text: "Don't Save",
            onPress: () => {
              setAlertVisible(false);
              onClose();
            },
            style: 'destructive',
          },
          {
            text: "Cancel",
            onPress: () => setAlertVisible(false),
            style: 'cancel',
          },
        ]
      });
      setAlertVisible(true);
    } else {
      onClose();
    }
  };

  if (!currentBackground) return null;
  
  // Extract theme from currentBackground with fallback defaults
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };

  // Removed: Pad tasks list with blank rows - no longer needed without dedicated tasks step

  const DEFAULT_NAME_PATTERNS = ['MORNING','MID DAY 1','MID DAY 2','EVENING'];
const isDefaultRoutineName = (name) => {
  if (!name) return false; // Add this guard
  const upper = name.toUpperCase();
  return DEFAULT_NAME_PATTERNS.some(p => upper.includes(p));
};

  const addSuggestedTask = (text) => {
    // If the last task is empty, replace it. Otherwise, add a new one.
    const newTasks = [...tasks];
    if (tasks.length > 0 && tasks[tasks.length - 1] === '') {
      newTasks[tasks.length - 1] = text;
    } else {
      newTasks.push(text);
    }
    setTasks(newTasks);
    setIsDirty(true);
  };

  const applyTemplate = (template) => {
    // Populate form from template
    setRoutineName(template.name);
    setTasks(template.tasks);
    // Set stepsText from template tasks
    setStepsText(template.tasks.filter(t => t).join('\n'));

    // Parse time from template
    if (template.time && template.time.start && template.time.end) {
      const [start, startP] = template.time.start.split(' ');
      const [startH, startM] = start.split(':');
      setStartHour(startH);
      setStartMinute(startM);
      setStartPeriod(startP);
      setIsStartTimeSet(true);

      const [end, endP] = template.time.end.split(' ');
      const [endH, endM] = end.split(':');
      setEndHour(endH);
      setEndMinute(endM);
      setEndPeriod(endP);
    }

    setIsDirty(true);
    setShowTemplateSheet(false); // Close template sheet
    // Stay on step 0 (WHAT) to let user customize
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={saving ? undefined : onClose}
    >
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.container}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        <DynamicBackgroundWrapper style={styles.container}>
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              {
                backgroundColor: theme.cardBg,
                borderColor: borderColor || '#00fff7',
                shadowColor: borderColor || '#00fff7',
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.5,
                shadowRadius: 20,
                elevation: 10,
              }
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Header */}
            <View style={styles.header}>
            <View style={styles.titleContainer}>
              <Text style={[styles.title, { 
                color: isLightTheme ? '#333333' : '#FFFFFF',
                textShadowColor: isLightTheme ? 'transparent' : '#FFFFFF',
                textShadowOffset: { width: 0, height: 0 },
                textShadowRadius: isLightTheme ? 0 : 10,
              }]}>
                {displayedTitle}
                {displayedTitle.length < (editingRoutine ? 'EDIT ROUTINE' : 'CREATE ROUTINE').length && (
                  <Text style={styles.cursor}>_</Text>
                )}
              </Text>
            </View>
            <TouchableOpacity 
              onPress={saving ? undefined : onClose} 
              style={[styles.closeButton, { opacity: saving ? 0.5 : 1 }]}
              disabled={saving}
            >
              <Ionicons 
                name="close" 
                size={32} 
                color={textColor}
              />
            </TouchableOpacity>
            </View>

            {/* Step Progress Indicator */}
            <View style={styles.stepIndicatorRow}>
              {STEPS.map((s, idx) => {
                const active = idx === currentStep;
                return (
                  <View key={s.key} style={[styles.stepDotWrapper, { flex: 1 }]}>
                    <View
                      style={[
                        styles.stepDot,
                        { borderColor: borderColor + '80' },
                        active && { backgroundColor: borderColor }
                      ]}
                    />
                    <Text style={[styles.stepLabel, { color: active ? textColor : placeholderColor, textAlign: 'center' }]}>{s.title}</Text>
                  </View>
                );
              })}
            </View>

          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={textColor} />
              <Text style={[styles.loadingText, { color: textColor }]}>
                Loading categories...
              </Text>
            </View>
          ) : (
            <>
              {/* Step 0: WHAT (Name + Steps) */}
              {currentStep === 0 && (
                <View>
                  {/* Quick Template Button */}
                  {!editingRoutine && (
                    <TouchableOpacity 
                      style={[styles.templateQuickButton, { 
                        borderColor: borderColor + '60',
                        backgroundColor: borderColor + '15',
                      }]}
                      onPress={() => setShowTemplateSheet(true)}
                    >
                      <Ionicons name="flash" size={16} color={textColor} />
                      <Text style={[styles.templateQuickButtonText, { color: textColor }]}>
                        USE TEMPLATE
                      </Text>
                    </TouchableOpacity>
                  )}

                  <Text style={[styles.label, { color: textColor }]}>ROUTINE NAME *</Text>
                  <TextInput
                    style={[styles.input, { color: textColor, borderColor: borderColor + '80' }]}
                    placeholder="Name your Routine..."
                    placeholderTextColor={placeholderColor}
                    value={routineName}
                    onChangeText={value => {
                      setRoutineName(value);
                      setIsDirty(true);
                    }}
                    editable={!saving}
                  />

                  {/* Steps Text Area - Much simpler! */}
                  <Text style={[styles.label, { color: textColor }]}>
                    ROUTINE STEPS
                  </Text>
                  <Text style={[styles.sublabel, { color: placeholderColor }]}>
                    Enter each step on a new line
                  </Text>
                  <TextInput
                    style={[styles.stepsTextArea, { 
                      color: textColor,
                      borderColor: borderColor + '80',
                    }]}
                    placeholder={"Wake up\nDrink water\nExercise\nShower\nBreakfast"}
                    placeholderTextColor={placeholderColor}
                    value={stepsText}
                    onChangeText={value => {
                      setStepsText(value);
                      setIsDirty(true);
                    }}
                    multiline
                    numberOfLines={8}
                    textAlignVertical="top"
                    editable={!saving}
                  />
                  
                  {/* Step count indicator */}
                  <Text style={[styles.stepCountText, { color: placeholderColor }]}>
                    {stepsText.split('\n').filter(line => line.trim() !== '').length} steps
                  </Text>
                </View>
              )}

              {/* Step 1: WHEN & WHERE (Time + Days + Category) */}
              {currentStep === 1 && (
              <View>
                {/* Category Selection - Sleek grid with colors */}
                <Text style={[styles.label, { color: textColor }]}>CATEGORY</Text>
                <View style={styles.categoryGrid}>
                  {/* Default Categories */}
                  {CATEGORIES.map((cat) => {
                    const isSelected = category === cat.id;
                    const chipColor = cat.color;
                    return (
                      <TouchableOpacity 
                        key={cat.id} 
                        style={[
                          styles.categoryChip, 
                          { 
                            borderColor: isSelected ? '#000' : chipColor,
                            backgroundColor: isSelected ? chipColor : chipColor + '50',
                            shadowColor: isSelected ? chipColor : 'transparent',
                            shadowRadius: isSelected ? 8 : 0,
                            shadowOpacity: isSelected ? 0.6 : 0,
                          }
                        ]} 
                        onPress={() => { setCategory(cat.id); setIsDirty(true); }} 
                        disabled={saving}
                      >
                        <FontAwesome5 
                          name={cat.icon} 
                          size={12} 
                          color={'#000'} 
                        />
                        <Text style={[
                          styles.categoryChipText, 
                          { color: '#000' }
                        ]}>
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  
                  {/* User's Custom Categories */}
                  {userCategories.map((cat) => {
                    const isSelected = category === cat.id;
                    const chipColor = cat.color;
                    return (
                      <TouchableOpacity 
                        key={cat.id} 
                        style={[
                          styles.categoryChip, 
                          { 
                            borderColor: isSelected ? '#000' : chipColor,
                            backgroundColor: isSelected ? chipColor : chipColor + '50',
                            shadowColor: isSelected ? chipColor : 'transparent',
                            shadowRadius: isSelected ? 8 : 0,
                            shadowOpacity: isSelected ? 0.6 : 0,
                          }
                        ]} 
                        onPress={() => { setCategory(cat.id); setIsDirty(true); }} 
                        disabled={saving}
                      >
                        <FontAwesome5 
                          name={cat.icon} 
                          size={12} 
                          color={'#000'} 
                        />
                        <Text style={[
                          styles.categoryChipText, 
                          { color: '#000' }
                        ]}>
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  
                  {/* Create New Category Button */}
                  <TouchableOpacity 
                    style={[
                      styles.categoryChip, 
                      styles.createCategoryChip,
                      { 
                        borderColor: borderColor,
                        borderStyle: 'dashed',
                        backgroundColor: 'transparent',
                      }
                    ]} 
                    onPress={() => setShowCreateCategory(true)} 
                    disabled={saving}
                  >
                    <FontAwesome5 
                      name="plus" 
                      size={12} 
                      color={textColor} 
                    />
                    <Text style={[
                      styles.categoryChipText, 
                      { color: textColor }
                    ]}>
                      NEW
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Time & Days Row - More compact */}
                <View style={styles.timeAndDaysSection}>
                  {/* Time Range */}
                  <View style={styles.timeSection}>
                    <Text style={[styles.sectionLabel, { color: placeholderColor }]}>TIME</Text>
                    <View style={styles.timeRangeRowCompact}>
                      <TouchableOpacity 
                        style={[styles.timeChip, { borderColor: borderColor + '80' }]} 
                        onPress={() => {
                          if (!saving) {
                            const defaultTime = new Date();
                            defaultTime.setHours(12, 0, 0, 0);
                            setTempTime(defaultTime);
                            setShowStartTimePicker(true);
                          }
                        }} 
                        disabled={saving}
                      >
                        <Text style={[styles.timeChipText, { color: textColor }]}>
                          {formatDisplayTime(startHour, startMinute, startPeriod)}
                        </Text>
                      </TouchableOpacity>
                      <Text style={[styles.timeArrow, { color: placeholderColor }]}>→</Text>
                      <TouchableOpacity 
                        style={[
                          styles.timeChip, 
                          { 
                            borderColor: borderColor + '80',
                            opacity: isStartTimeSet ? 1 : 0.5
                          }
                        ]} 
                        onPress={() => {
                          if (!saving && isStartTimeSet) {
                            const defaultTime = new Date();
                            defaultTime.setHours(12, 0, 0, 0);
                            setTempTime(defaultTime);
                            setShowEndTimePicker(true);
                          }
                        }} 
                        disabled={saving || !isStartTimeSet}
                      >
                        <Text style={[styles.timeChipText, { color: textColor }]}>
                          {formatDisplayTime(endHour, endMinute, endPeriod)}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Days */}
                  <View style={styles.daysSection}>
                    <Text style={[styles.sectionLabel, { color: placeholderColor }]}>DAYS</Text>
                    <View style={styles.daysRowCompact}>
                      {DAYS.map((day) => {
                        const isSelected = activeDays.includes(day.id);
                        return (
                          <TouchableOpacity 
                            key={day.id} 
                            style={[
                              styles.dayChip, 
                              { 
                                borderColor: isSelected ? borderColor : borderColor + '60',
                                backgroundColor: isSelected ? borderColor + '30' : 'transparent',
                              }
                            ]} 
                            onPress={() => toggleDay(day.id)} 
                            disabled={saving}
                          >
                            <Text style={[
                              styles.dayChipText, 
                              { color: isSelected ? textColor : placeholderColor }
                            ]}>
                              {day.short}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                </View>

                {/* Options Row - Repeatable & Notifications */}
                <View style={styles.optionsRow}>
                  {/* Repeatable Toggle */}
                  <TouchableOpacity
                    style={[
                      styles.optionChip, 
                      { 
                        borderColor: isRepeatable ? borderColor : borderColor + '60',
                        backgroundColor: isRepeatable ? borderColor + '20' : 'transparent',
                      }
                    ]}
                    onPress={() => {
                      setIsRepeatable(!isRepeatable);
                      setIsDirty(true);
                    }}
                    disabled={saving}
                  >
                    <FontAwesome5
                      name="redo"
                      size={12}
                      color={isRepeatable ? textColor : placeholderColor}
                    />
                    <Text style={[
                      styles.optionChipText, 
                      { color: isRepeatable ? textColor : placeholderColor }
                    ]}>
                      REPEATABLE
                    </Text>
                  </TouchableOpacity>

                  {/* Notification Toggle */}
                  <TouchableOpacity
                    style={[
                      styles.optionChip, 
                      { 
                        borderColor: enableReminder ? borderColor : borderColor + '60',
                        backgroundColor: enableReminder ? borderColor + '20' : 'transparent',
                      }
                    ]}
                    onPress={() => {
                      setEnableReminder(!enableReminder);
                      setIsDirty(true);
                    }}
                    disabled={saving}
                  >
                    <Ionicons
                      name={enableReminder ? 'notifications' : 'notifications-outline'}
                      size={14}
                      color={enableReminder ? textColor : placeholderColor}
                    />
                    <Text style={[
                      styles.optionChipText, 
                      { color: enableReminder ? textColor : placeholderColor }
                    ]}>
                      REMINDER
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Option Explanations - Show when toggled */}
                {(isRepeatable || enableReminder) && (
                  <View style={styles.optionExplanationContainer}>
                    {isRepeatable && (
                      <View style={[styles.optionExplanation, { borderColor: borderColor + '60' }]}>
                        <FontAwesome5 name="redo" size={14} color={textColor} />
                        <Text style={[styles.optionExplanationText, { color: textColor }]}>
                          <Text style={{ fontWeight: '800', color: textColor }}>REPEATABLE: </Text>
                          Complete this routine multiple times per day. Each completion counts separately and resets daily.
                        </Text>
                      </View>
                    )}
                    {enableReminder && (
                      <View style={[styles.optionExplanation, { borderColor: borderColor + '60' }]}>
                        <Ionicons name="notifications" size={14} color={textColor} />
                        <Text style={[styles.optionExplanationText, { color: textColor }]}>
                          <Text style={{ fontWeight: '800', color: textColor }}>REMINDER: </Text>
                          Get a notification when it's time to start "{routineName || 'this routine'}". Sent at the start time on active days.
                        </Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            )}

            {/* Navigation Buttons */}
            <View style={styles.actionButtons}>
              {/* Single row of buttons */}
              <View style={styles.buttonRow}>
                {currentStep > 0 && (
                  <TouchableOpacity style={[styles.button, { borderColor: borderColor, borderWidth: 2 }]} onPress={() => setCurrentStep(currentStep - 1)} disabled={saving}>
                    <Text style={[styles.buttonText, { color: textColor }]}>BACK</Text>
                  </TouchableOpacity>
                )}
                {currentStep < STEPS.length - 1 && (
                  <TouchableOpacity style={[styles.button, { 
                    backgroundColor: isLightTheme ? '#333333' : '#FFFFFF', 
                    borderColor: isLightTheme ? '#333333' : '#FFFFFF',
                    borderWidth: 2,
                    shadowColor: isLightTheme ? '#333333' : '#FFFFFF',
                    shadowRadius: 10,
                    shadowOpacity: 0.7,
                  }]} onPress={() => setCurrentStep(currentStep + 1)} disabled={saving}>
                    <Text style={[styles.buttonText, { color: isLightTheme ? '#FFFFFF' : '#000' }]}>NEXT</Text>
                  </TouchableOpacity>
                )}
                {currentStep === STEPS.length - 1 && (
                  <>
                    {editingRoutine && (
                      <TouchableOpacity 
                        style={[styles.button, styles.cloneButton, { 
                          backgroundColor: borderColor + '30', 
                          borderColor: borderColor,
                          borderWidth: 2,
                          opacity: saving ? 0.6 : 1,
                        }]} 
                        onPress={() => {
                          handleClone();
                        }} 
                        disabled={saving} 
                        activeOpacity={0.8}
                      >
                        {saving ? (
                          <ActivityIndicator size="small" color={textColor} />
                        ) : (
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <FontAwesome5 name="copy" size={14} color={textColor} />
                            <Text style={[styles.buttonText, { color: textColor }]}>CLONE</Text>
                          </View>
                        )}
                      </TouchableOpacity>
                    )}
                    
                    <TouchableOpacity 
                      style={[styles.button, styles.saveButton, { 
                        backgroundColor: isLightTheme ? '#333333' : '#FFFFFF', 
                        borderColor: isLightTheme ? '#333333' : '#FFFFFF',
                        borderWidth: 2,
                        opacity: saving ? 0.6 : 1,
                        shadowColor: isLightTheme ? '#333333' : '#FFFFFF',
                        shadowRadius: 10,
                        shadowOpacity: 0.7,
                      }]} 
                      onPress={() => {
                        handleSave();
                      }} 
                      disabled={saving} 
                      activeOpacity={0.8}
                    >
                      {saving ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <ActivityIndicator size="small" color={isLightTheme ? '#FFFFFF' : '#000'} />
                          <Text style={[styles.buttonText, { color: isLightTheme ? '#FFFFFF' : '#000' }]}>SAVING...</Text>
                        </View>
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Ionicons name={editingRoutine ? 'checkmark-circle' : 'add-circle'} size={18} color={isLightTheme ? '#FFFFFF' : '#000'} />
                          <Text style={[styles.buttonText, { color: isLightTheme ? '#FFFFFF' : '#000' }]}>SAVE</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </>
                )}
              </View>
            </View>
            </>
          )}
        </ScrollView>
        
        {/* Time Pickers with Done Button */}
        {showStartTimePicker && Platform.OS === 'ios' && (
          <Modal
            transparent={true}
            animationType="slide"
            visible={showStartTimePicker}
          >
            <View style={styles.pickerModalOverlay}>
              <View style={[styles.pickerModalContainer, { backgroundColor: currentBackground.secondaryColor || '#1a1a1a' }]}>
                <View style={[styles.pickerHeader, { borderBottomColor: borderColor + '40' }]}>
                  <Text style={[styles.pickerTitle, { color: textColor }]}>
                    SELECT START TIME
                  </Text>
                  <TouchableOpacity 
                    style={[styles.doneButton, { backgroundColor: borderColor }]}
                    onPress={() => setShowStartTimePicker(false)}
                  >
                    <Text style={styles.doneButtonText}>DONE</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={tempTime}
                  mode="time"
                  display="spinner"
                  onChange={handleStartTimeChange}
                  is24Hour={false}
                  textColor={textColor}
                  style={styles.timePicker}
                />
              </View>
            </View>
          </Modal>
        )}
        {showStartTimePicker && Platform.OS !== 'ios' && (
          <DateTimePicker
            value={tempTime}
            mode="time"
            display="default"
            onChange={handleStartTimeChange}
            is24Hour={false}
          />
        )}
        
        {showEndTimePicker && Platform.OS === 'ios' && (
          <Modal
            transparent={true}
            animationType="slide"
            visible={showEndTimePicker}
          >
            <View style={styles.pickerModalOverlay}>
              <View style={[styles.pickerModalContainer, { backgroundColor: currentBackground.secondaryColor || '#1a1a1a' }]}>
                <View style={[styles.pickerHeader, { borderBottomColor: borderColor + '40' }]}>
                  <Text style={[styles.pickerTitle, { color: textColor }]}>
                    SELECT END TIME
                  </Text>
                  <TouchableOpacity 
                    style={[styles.doneButton, { backgroundColor: borderColor }]}
                    onPress={() => setShowEndTimePicker(false)}
                  >
                    <Text style={styles.doneButtonText}>DONE</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={tempTime}
                  mode="time"
                  display="spinner"
                  onChange={handleEndTimeChange}
                  is24Hour={false}
                  textColor={textColor}
                  style={styles.timePicker}
                />
              </View>
            </View>
          </Modal>
        )}
        {showEndTimePicker && Platform.OS !== 'ios' && (
          <DateTimePicker
            value={tempTime}
            mode="time"
            display="default"
            onChange={handleEndTimeChange}
            is24Hour={false}
          />
        )}
        
        {/* Template Bottom Sheet */}
        <Modal
          transparent={true}
          animationType="slide"
          visible={showTemplateSheet}
          onRequestClose={() => setShowTemplateSheet(false)}
        >
          <TouchableOpacity 
            style={styles.templateSheetOverlay}
            activeOpacity={1}
            onPress={() => setShowTemplateSheet(false)}
          >
            <View 
              style={[styles.templateSheetContainer, { backgroundColor: currentBackground.secondaryColor || '#1a1a1a' }]}
              onStartShouldSetResponder={() => true}
            >
              <View style={[styles.templateSheetHeader, { borderBottomColor: borderColor + '40' }]}>
                <Text style={[styles.templateSheetTitle, { color: textColor }]}>
                  QUICK START TEMPLATES
                </Text>
                <TouchableOpacity 
                  style={styles.templateSheetClose}
                  onPress={() => setShowTemplateSheet(false)}
                >
                  <Ionicons name="close" size={24} color={textColor} />
                </TouchableOpacity>
              </View>
              <ScrollView 
                style={styles.templateSheetScroll}
                showsVerticalScrollIndicator={false}
              >
                {ROUTINE_TEMPLATES.map(template => (
                  <TouchableOpacity 
                    key={template.id} 
                    style={[styles.templateSheetItem, { 
                      borderColor: borderColor + '60',
                    }]}
                    onPress={() => applyTemplate(template)}
                    activeOpacity={0.7}
                  >
                    <View style={[styles.templateSheetIcon, { 
                      backgroundColor: borderColor + '20', 
                    }]}>
                      <Ionicons name={template.icon} size={22} color={textColor} />
                    </View>
                    <View style={styles.templateSheetInfo}>
                      <Text style={[styles.templateSheetName, { color: textColor }]}>
                        {template.name}
                      </Text>
                      <Text style={[styles.templateSheetMeta, { color: placeholderColor }]}>
                        {template.tasks.length} steps • {template.time.start} - {template.time.end}
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={placeholderColor} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </TouchableOpacity>
        </Modal>
        
        {/* Create Custom Category Modal */}
        <Modal
          visible={showCreateCategory}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setShowCreateCategory(false)}
        >
          <View style={styles.createCategoryOverlay}>
            <View style={[styles.createCategoryModal, { backgroundColor: isLightTheme ? '#fff' : '#1a1a1a', borderColor: borderColor }]}>
              {/* Header */}
              <View style={styles.createCategoryHeader}>
                <Text style={[styles.createCategoryTitle, { color: textColor }]}>CREATE CATEGORY</Text>
                <TouchableOpacity onPress={() => setShowCreateCategory(false)}>
                  <Ionicons name="close" size={24} color={textColor} />
                </TouchableOpacity>
              </View>
              
              <ScrollView showsVerticalScrollIndicator={false}>
                {/* Category Name */}
                <Text style={[styles.createCategoryLabel, { color: textColor }]}>NAME</Text>
                <TextInput
                  style={[styles.createCategoryInput, { color: textColor, borderColor: borderColor + '80' }]}
                  placeholder="e.g., MEDITATION, READING..."
                  placeholderTextColor={placeholderColor}
                  value={newCategoryName}
                  onChangeText={setNewCategoryName}
                  autoCapitalize="characters"
                  maxLength={20}
                />
                
                {/* Icon Selection */}
                <Text style={[styles.createCategoryLabel, { color: textColor, marginTop: 16 }]}>ICON</Text>
                <View style={styles.iconGrid}>
                  {ICON_LIBRARY.map((icon) => {
                    const isSelected = newCategoryIcon === icon.name;
                    return (
                      <TouchableOpacity
                        key={icon.name}
                        style={[
                          styles.iconOption,
                          { 
                            borderColor: isSelected ? newCategoryColor : borderColor + '40',
                            backgroundColor: isSelected ? newCategoryColor + '30' : 'transparent',
                          }
                        ]}
                        onPress={() => setNewCategoryIcon(icon.name)}
                      >
                        <FontAwesome5 
                          name={icon.name} 
                          size={18} 
                          color={isSelected ? newCategoryColor : textColor} 
                        />
                      </TouchableOpacity>
                    );
                  })}
                </View>
                
                {/* Color Selection */}
                <Text style={[styles.createCategoryLabel, { color: textColor, marginTop: 16 }]}>COLOR</Text>
                <View style={styles.colorGrid}>
                  {COLOR_PALETTE.map((color) => {
                    const isSelected = newCategoryColor === color;
                    return (
                      <TouchableOpacity
                        key={color}
                        style={[
                          styles.colorOption,
                          { 
                            backgroundColor: color,
                            borderColor: isSelected ? '#fff' : 'transparent',
                            borderWidth: isSelected ? 3 : 0,
                            transform: isSelected ? [{ scale: 1.1 }] : [{ scale: 1 }],
                          }
                        ]}
                        onPress={() => setNewCategoryColor(color)}
                      >
                        {isSelected && (
                          <FontAwesome5 name="check" size={14} color="#fff" />
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
                
                {/* Preview */}
                <Text style={[styles.createCategoryLabel, { color: textColor, marginTop: 16 }]}>PREVIEW</Text>
                <View style={styles.previewContainer}>
                  <View style={[
                    styles.categoryChip,
                    { 
                      borderColor: newCategoryColor,
                      backgroundColor: newCategoryColor,
                      alignSelf: 'flex-start',
                    }
                  ]}>
                    <FontAwesome5 name={newCategoryIcon} size={12} color="#000" />
                    <Text style={[styles.categoryChipText, { color: '#000' }]}>
                      {newCategoryName.trim() || 'CATEGORY'}
                    </Text>
                  </View>
                </View>
                
                {/* Save Button */}
                <TouchableOpacity
                  style={[styles.createCategorySaveButton, { backgroundColor: newCategoryColor }]}
                  onPress={saveCustomCategory}
                  disabled={savingCategory}
                >
                  {savingCategory ? (
                    <ActivityIndicator size="small" color="#000" />
                  ) : (
                    <Text style={styles.createCategorySaveButtonText}>CREATE CATEGORY</Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>
        
        <CustomAlert
          visible={alertVisible}
          title={alertConfig.title}
          message={alertConfig.message}
          buttons={alertConfig.buttons}
          onClose={() => setAlertVisible(false)}
          accentColor={currentBackground?.accentColor}
          backgroundColor={isLightTheme ? '#f5f5f5' : '#0a0a0a'}
          isLightTheme={isLightTheme}
        />
        </DynamicBackgroundWrapper>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingHorizontal: 25,
    paddingTop: 60,
    paddingBottom: 120,
    flex: 1,
    width: '100%',
    // Full screen - no border, no margin, no border radius
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 25,
    marginTop: 40,
    position: 'relative',
    width: '100%',
  },
  stepIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    gap: 4,
  },
  stepDotWrapper: {
    alignItems: 'center',
  },
  stepDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    backgroundColor: 'transparent',
    marginBottom: 4,
  },
  stepLabel: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    // paddingLeft: 30, // This was pushing the title off-center
  },
  titleIcon: {
    marginRight: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.5,
  },
  cursor: {
    opacity: 0.8,
    color: '#ffffff',
  },
  closeButton: {
    position: 'absolute',
    right: 0,
    top: 0,
    padding: 8,
  },
  label: {
    fontSize: 12,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    marginTop: 18,
    marginBottom: 10,
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    fontWeight: '500',
    backgroundColor: 'rgba(0,0,0,0.25)',
    textAlign: 'center',
  },
  // --- Category Grid Styles ---
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 12,
  },
  categoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    backgroundColor: 'rgba(0,0,0,0.25)',
    gap: 5,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.6,
    elevation: 4,
  },
  categoryName: {
    fontSize: 10,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.6,
  },
  // --- Location Grid Styles ---
  locationGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginBottom: 18,
    gap: 8,
  },
  locationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  locationName: {
    marginLeft: 8,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  // --- Screen Time Options Grid Styles ---
  screenTimeOptionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
    alignSelf: 'center',
  },
  screenTimeOptionButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 70,
    height: 70,
    borderWidth: 2,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  screenTimeMinutes: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  screenTimeLabel: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
    letterSpacing: 0.5,
  },
  customScreenTimeContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  customScreenTimeInput: {
    borderWidth: 2,
    borderRadius: 12,
    padding: 14,
    fontSize: 18,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.25)',
    width: 150,
    textAlign: 'center',
    letterSpacing: 1,
  },
  customScreenTimeHint: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 8,
    letterSpacing: 0.3,
  },
  // --- Old Screen Time Grid Styles (Removed, kept for reference) ---
  screenTimeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    marginBottom: 10,
  },
  screenTimeButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 65,
    height: 65,
    borderWidth: 1,
    borderRadius: 12,
    marginRight: 10,
    marginBottom: 10,
  },
  screenTimeValue: {
    fontSize: 20,
    fontWeight: '700',
  },
  screenTimeLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },
  customInputContainer: {
    marginTop: 5,
    marginBottom: 10,
    alignItems: 'center',
  },
  customInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    fontWeight: '500',
    backgroundColor: 'rgba(0,0,0,0.25)',
    width: '50%',
    textAlign: 'center',
  },
  customHint: {
    fontSize: 11,
    marginTop: 5,
    textAlign: 'center',
  },
  // --- Time Input Styles ---
  timeSubLabel: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    marginTop: 12,
    marginBottom: 8,
    letterSpacing: 1,
    textAlign: 'center',
    opacity: 0.8,
  },
  timeInputButton: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  timeInputText: {
    fontSize: 16,
    fontWeight: '800',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 1.5,
  },
  // --- Compact Time Input Styles ---
  timeRangeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  timeSubLabelCompact: {
    fontSize: 9,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    marginBottom: 6,
    letterSpacing: 0.8,
    textAlign: 'center',
    opacity: 0.8,
  },
  timeInputButtonCompact: {
    borderWidth: 1.5,
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  timeInputTextCompact: {
    fontSize: 13,
    fontWeight: '800',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 1,
  },
  moreStepsText: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 8,
    fontStyle: 'italic',
  },
  // --- Repeatable Toggle Styles ---
  repeatableToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
  },
  repeatableToggleText: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  repeatableToggleSubText: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  // --- Compact Repeatable Toggle ---
  repeatableToggleCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 10,
    padding: 10,
  },
  repeatableToggleTextCompact: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    flex: 1,
  },
  // --- Days Styles ---
  daysContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginBottom: 18,
    alignSelf: 'center',
  },
  dayCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayLetter: {
    fontSize: 15,
    fontWeight: '800',
  },
  // --- Tasks Styles ---
  tasksHeader: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 12,
    position: 'relative',
  },
  addTaskButton: {
    position: 'absolute',
    right: 0,
    padding: 6,
  },
  addTaskText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  reorderButtons: {
    flexDirection: 'column',
    marginRight: 8,
    gap: 2,
  },
  reorderButton: {
    width: 28,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 4,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  taskNumber: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  taskNumberText: {
    fontSize: 15,
    fontWeight: '800',
  },
  taskInput: {
    flex: 1,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
    fontWeight: '500',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  removeButton: {
    marginLeft: 8,
    padding: 6,
  },
  // --- Action Button Styles ---
  actionButtons: {
    flexDirection: 'column',
    gap: 10,
    marginTop: 30,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
  },
  button: {
    flex: 1,
    maxWidth: 160,
    paddingVertical: 14,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 2,
  },
  cancelButton: {
    marginRight: 0,
  },
  saveButton: {
    marginLeft: 0,
  },
  cloneButton: {
    marginLeft: 0,
    marginRight: 0,
  },
  buttonText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    minHeight: 200,
  },
  loadingText: {
    marginTop: 15,
    fontSize: 15,
    fontWeight: '700',
  },
  sublabel: {
    fontSize: 10,
    fontWeight: '700',
    marginBottom: 10,
    marginTop: 4,
    letterSpacing: 0.8,
    textAlign: 'center',
  },
  divider: {
    height: 1.5,
    marginVertical: 22,
    marginHorizontal: 0,
    borderRadius: 1,
  },
  optionalTagsHeader: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 2,
    marginBottom: 15,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
    gap: 12,
    position: 'relative',
  },
  optionalTagsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionalTagsLabel: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  optionalSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 12,
    textAlign: 'center',
    letterSpacing: 2,
  },
  backgroundGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 18,
  },
  backgroundButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  backgroundName: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  // --- Time Picker Modal Styles ---
  pickerModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  pickerModalContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  pickerTitle: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  doneButton: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  doneButtonText: {
    color: '#000',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1,
  },
  timePicker: {
    height: 200,
  },
  suggestionsContainer: {
    marginTop: 24,
    marginBottom: 8,
    alignItems: 'center',
  },
  suggestionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 10,
  },
  suggestionChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  suggestionChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  suggestionChipText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing:  0.5,
  },
  // --- Template Card Styles ---
  templatesSection: {
    marginBottom: 20,
  },
  templateSubtext: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 15,
    letterSpacing: 0.5,
  },
  templatesScrollContent: {
    paddingHorizontal: 5,
    paddingVertical: 5,
  },
  templatesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 12,
  },
  templateCard: {
    width: 100,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    marginRight: 10,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  templateCardLarge: {
    width: '47%',
    padding: 16,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
    minHeight: 160,
  },
  templateIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  templateIconContainerLarge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  templateEmoji: {
    fontSize: 24,
  },
  templateName: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 4,
    textAlign: 'center',
    lineHeight: 12,
  },
  templateNameLarge: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
    textAlign: 'center',
    lineHeight: 14,
  },
  templateDescription: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 10,
    lineHeight: 14,
  },
  templateTasksPreview: {
    marginBottom: 12,
  },
  templateTaskCount: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  templateApplyButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
  },
  templateApplyText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  templateDivider: {
    height: 1,
    marginVertical: 20,
    marginHorizontal: 20,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  templateDividerText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.5,
    backgroundColor: '#000',
    paddingHorizontal: 12,
    position: 'absolute',
  },
  // --- Quick Add Section Styles ---
  quickAddSection: {
    marginTop: 20,
    paddingTop: 15,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  quickAddTitle: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 10,
    textAlign: 'center',
  },
  // --- Reminder Toggle Styles ---
  reminderToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  reminderToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
  },
  reminderToggleTextContainer: {
    flex: 1,
  },
  reminderToggleTitle: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  reminderToggleSubtext: {
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.3,
    fontStyle: 'italic',
  },
  // --- NEW: Steps Text Area Styles ---
  stepsTextArea: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    fontSize: 14,
    fontWeight: '500',
    minHeight: 180,
    backgroundColor: 'rgba(0,0,0,0.25)',
    textAlignVertical: 'top',
    lineHeight: 22,
  },
  stepCountText: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'right',
    marginTop: 6,
    letterSpacing: 0.5,
  },
  // --- NEW: Template Quick Button Styles ---
  templateQuickButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    marginBottom: 20,
    alignSelf: 'center',
  },
  templateQuickButtonText: {
    fontSize: 12,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  // --- NEW: Template Bottom Sheet Styles ---
  templateSheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  templateSheetContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 40,
    maxHeight: '70%',
  },
  templateSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  templateSheetTitle: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.2,
  },
  templateSheetClose: {
    padding: 4,
  },
  templateSheetScroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  templateSheetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  templateSheetIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  templateSheetInfo: {
    flex: 1,
  },
  templateSheetName: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    marginBottom: 3,
  },
  templateSheetMeta: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.3,
  },
  // --- NEW: Sleek Category & Options Styles ---
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 24,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  categoryChipText: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  timeAndDaysSection: {
    marginBottom: 20,
  },
  timeSection: {
    marginBottom: 16,
  },
  daysSection: {
    marginBottom: 0,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    marginBottom: 8,
    textAlign: 'center',
  },
  timeRangeRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  timeChip: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1.5,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  timeChipText: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  timeArrow: {
    fontSize: 16,
    fontWeight: '600',
  },
  daysRowCompact: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dayChip: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayChipText: {
    fontSize: 12,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
  },
  optionsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginTop: 8,
  },
  optionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  optionChipText: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  // --- Option Explanation Styles ---
  optionExplanationContainer: {
    marginTop: 16,
    gap: 10,
  },
  optionExplanation: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  optionExplanationText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 18,
    letterSpacing: 0.2,
  },
  // --- Create Category Modal Styles ---
  createCategoryChip: {
    borderWidth: 1.5,
  },
  createCategoryOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  createCategoryModal: {
    width: '100%',
    maxHeight: '85%',
    borderRadius: 20,
    borderWidth: 2,
    padding: 20,
  },
  createCategoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  createCategoryTitle: {
    fontSize: 18,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.5,
  },
  createCategoryLabel: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    marginBottom: 10,
  },
  createCategoryInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    fontSize: 14,
    fontWeight: '600',
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconOption: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorOption: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewContainer: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
  },
  createCategorySaveButton: {
    marginTop: 20,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  createCategorySaveButtonText: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    color: '#000',
    letterSpacing: 1,
  },
});