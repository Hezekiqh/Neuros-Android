import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet,
  Modal,
  TextInput, 
  TouchableOpacity, 
  ScrollView,
  Alert,
  Switch,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { supabase } from '../../Superbase/supabaseClient';
import { LOCATIONS, PRIORITY_LEVELS, DEFAULT_CATEGORIES } from './constants';

// Icon library for custom categories (shared with RoutineBuilder)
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

export default function EnhancedSmallWinModal({ 
  visible, 
  onClose, 
  onCompleteWin, 
  currentBackground,
  attributes = [],
  editingAction = null,
  userId,
  onCategoriesChanged, // Callback to notify parent when categories are added/removed
}) {
  // Form state
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(false);
  const [displayedTitle, setDisplayedTitle] = useState('');
  const [availableCategories, setAvailableCategories] = useState([]);

  const [actionName, setActionName] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [location, setLocation] = useState(null);
  const [priority, setPriority] = useState(null);
  const [hasDeadline, setHasDeadline] = useState(false);
  const [deadline, setDeadline] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  
  // Custom category state
  const [userCategories, setUserCategories] = useState([]);
  const [showCreateCategory, setShowCreateCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryIcon, setNewCategoryIcon] = useState('star');
  const [newCategoryColor, setNewCategoryColor] = useState('#4DABF7');
  const [savingCategory, setSavingCategory] = useState(false);

  // Manage categories modal state
  const [showManageCategories, setShowManageCategories] = useState(false);
  const [hiddenCategories, setHiddenCategories] = useState([]);

  // Detect light themes for better contrast
  const isLightTheme = currentBackground?.id === 'pastel' || currentBackground?.id === 'minimalWhite';
  const textColor = isLightTheme ? '#333333' : currentBackground?.accentColor;
  const borderColorValue = isLightTheme ? '#333333' : currentBackground?.accentColor;
  const placeholderColor = isLightTheme ? '#555555' : (currentBackground?.accentColor + '60');

  const handleCancel = () => {
    onClose();
  };

  // Load user's custom categories from Supabase
  const loadUserCategories = async () => {
    if (!userId) return;
    try {
      const { data, error } = await supabase
        .from('user_attributes')
        .select('*')
        .eq('user_id', userId)
        .eq('is_custom', true);
      
      if (error) throw error;
      
      if (data && data.length > 0) {
        const customCategories = data.map(attr => ({
          id: attr.id,
          name: attr.name,
          icon: attr.icon || 'star',
          color: attr.color || '#4DABF7',
          isCustom: true
        }));
        setUserCategories(customCategories);
      }
    } catch (error) {
      console.error('Error loading custom categories:', error);
    }
  };

  // Save a new custom category to Supabase
  const saveCustomCategory = async () => {
    if (!newCategoryName.trim() || !userId) return;
    
    setSavingCategory(true);
    try {
      const { data, error } = await supabase
        .from('user_attributes')
        .insert({
          user_id: userId,
          name: newCategoryName.trim(),
          icon: newCategoryIcon,
          color: newCategoryColor,
          is_custom: true
        })
        .select()
        .single();
      
      if (error) throw error;
      
      // Add to local state
      const newCategory = {
        id: data.id,
        name: data.name,
        icon: data.icon,
        color: data.color,
        isCustom: true
      };
      setUserCategories(prev => [...prev, newCategory]);
      
      // Auto-select the new category
      setSelectedCategory(newCategory);
      
      // Reset modal state
      setShowCreateCategory(false);
      setNewCategoryName('');
      setNewCategoryIcon('star');
      setNewCategoryColor('#4DABF7');
    } catch (error) {
      console.error('Error saving custom category:', error);
      Alert.alert('Error', 'Failed to save custom category. Please try again.');
    } finally {
      setSavingCategory(false);
    }
  };

  // Load hidden categories from AsyncStorage
  const loadHiddenCategories = async () => {
    if (!userId) return;
    try {
      const stored = await AsyncStorage.getItem(`hiddenObjectiveCategories_${userId}`);
      if (stored) {
        setHiddenCategories(JSON.parse(stored));
      }
    } catch (error) {
      console.error('Error loading hidden categories:', error);
    }
  };

  // Toggle a category's visibility in the objectives view
  const toggleCategoryVisibility = async (categoryId) => {
    const isCurrentlyHidden = hiddenCategories.includes(categoryId);
    const newHidden = isCurrentlyHidden
      ? hiddenCategories.filter(c => c !== categoryId)
      : [...hiddenCategories, categoryId];
    
    setHiddenCategories(newHidden);

    // If hiding the currently selected category, deselect it
    if (!isCurrentlyHidden && selectedCategory?.id === categoryId) {
      setSelectedCategory(null);
    }

    try {
      await AsyncStorage.setItem(`hiddenObjectiveCategories_${userId}`, JSON.stringify(newHidden));
      // Notify parent so ActionsView can filter immediately
      if (onCategoriesChanged) {
        onCategoriesChanged(newHidden);
      }
    } catch (error) {
      console.error('Error saving hidden categories:', error);
    }
  };

  // Delete a custom category entirely
  const deleteCustomCategory = async (category) => {
    Alert.alert(
      'Remove Category',
      `Delete "${category.name}"? Objectives using this category will become uncategorized.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              // Delete from Supabase
              const { error } = await supabase
                .from('user_attributes')
                .delete()
                .eq('id', category.id);
              
              if (error) throw error;

              // Clear category from any actions that used it
              await supabase
                .from('actions')
                .update({ attribute_id: null, category_name: null, category_icon: null, category_color: null })
                .eq('attribute_id', category.id);

              // Remove from local state
              setUserCategories(prev => prev.filter(c => c.id !== category.id));
              
              // Remove from hidden list if it was hidden
              const newHidden = hiddenCategories.filter(c => c !== category.id);
              setHiddenCategories(newHidden);
              await AsyncStorage.setItem(`hiddenObjectiveCategories_${userId}`, JSON.stringify(newHidden));

              // If this was the selected category, deselect
              if (selectedCategory?.id === category.id) {
                setSelectedCategory(null);
              }

              // Notify parent
              if (onCategoriesChanged) {
                onCategoriesChanged(newHidden);
              }
            } catch (error) {
              console.error('Error deleting custom category:', error);
            }
          }
        }
      ]
    );
  };

  useEffect(() => {
    if (visible && editingAction) {
      setActionName(editingAction.name || '');
      setLocation(editingAction.location || 'home');
      setPriority(editingAction.priority || 2);
      
      if (editingAction.deadline) {
        setHasDeadline(true);
        setDeadline(new Date(editingAction.deadline));
      } else {
        setHasDeadline(false);
      }
    } else if (visible) {
      resetForm();
    }
  }, [editingAction, visible]);

  // Typewriter effect for title - Undertale style (matching OnboardingScreen)
  useEffect(() => {
    if (visible) {
      setDisplayedTitle(''); // Reset when modal opens
      let currentIndex = 0;
      const titleText = editingAction ? 'EDIT OBJECTIVE' : 'ADD OBJECTIVE';
      
      const typewriterInterval = setInterval(() => {
        if (currentIndex <= titleText.length) {
          setDisplayedTitle(titleText.substring(0, currentIndex));
          currentIndex++;
        } else {
          clearInterval(typewriterInterval);
        }
      }, 50); // 50ms per character for Undertale-like speed

      return () => clearInterval(typewriterInterval);
    }
  }, [visible, editingAction]);

  // Initialize categories - always use DEFAULT_CATEGORIES for consistency
  useEffect(() => {
    if (visible) {
      setLoading(true);
      // Always use DEFAULT_CATEGORIES for promises - this ensures consistency with the filter
      setAvailableCategories(DEFAULT_CATEGORIES);
      
      // Load user's custom categories
      loadUserCategories();

      // Load hidden categories preferences
      loadHiddenCategories();
      
      // Only set category when editing, not for new actions
      if (editingAction) {
        // First check if it's a custom category
        const customCategory = userCategories.find(cat => 
          cat.name.toUpperCase() === editingAction.category_name?.toUpperCase() ||
          cat.id === editingAction.attribute_id
        );
        
        if (customCategory) {
          setSelectedCategory(customCategory);
        } else {
          // Match by category_name (stored on action) or by id
          const categoryToSet = DEFAULT_CATEGORIES.find(cat => 
            cat.name.toUpperCase() === editingAction.category_name?.toUpperCase() ||
            cat.id === editingAction.category_name?.toLowerCase() ||
            cat.id === editingAction.attribute_id
          );
          if (categoryToSet) {
            setSelectedCategory(categoryToSet);
          } else {
            console.warn('⚠️ [EnhancedSmallWinModal] No category found for:', editingAction.category_name || editingAction.attribute_id);
          }
        }
      }
      // Don't reset selectedCategory for new actions - let user selection persist
      
      setLoading(false);
    }
  }, [visible, editingAction]); // Removed 'attributes' from dependencies

  const resetForm = () => {
    setActionName('');
    setSelectedCategory(null);
    setLocation(null);
    setPriority(null);
    setHasDeadline(false);
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(17, 0, 0, 0); // 5 PM tomorrow
    setDeadline(tomorrow);
  };

  const formatDeadline = () => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const deadlineDate = new Date(deadline.getFullYear(), deadline.getMonth(), deadline.getDate());
    
    let dateStr = '';
    if (deadlineDate.getTime() === today.getTime()) {
      dateStr = 'Today';
    } else if (deadlineDate.getTime() === tomorrow.getTime()) {
      dateStr = 'Tomorrow';
    } else {
      dateStr = deadline.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    }
    
    const timeStr = deadline.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
    return `${dateStr} at ${timeStr}`;
  };

  const handleDateChange = (event, selectedDate) => {
    if (Platform.OS !== 'ios') setShowDatePicker(false);
    if (selectedDate) {
      const newDeadline = new Date(deadline);
      newDeadline.setFullYear(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate());
      setDeadline(newDeadline);
    }
  };

  const handleTimeChange = (event, selectedTime) => {
    if (Platform.OS !== 'ios') setShowTimePicker(false);
    if (selectedTime) {
      const newDeadline = new Date(deadline);
      newDeadline.setHours(selectedTime.getHours(), selectedTime.getMinutes());
      setDeadline(newDeadline);
    }
  };

  const handleSave = async () => {
    if (!actionName.trim()) {
      Alert.alert('Error', 'Please enter a mission name');
      return;
    }
    
    // Check action limit only for new actions (not edits)
    if (!editingAction?.id) {
      try {
        const { data: existingActions, error: countError } = await supabase
          .from('actions')
          .select('id', { count: 'exact' })
          .eq('user_id', userId)
          .eq('is_active', true)
          .eq('is_completed', false);
        
        if (countError) {
          console.error('Error checking action count:', countError);
          // Continue anyway - don't block on count check error
        } else {
          const currentCount = existingActions?.length || 0;
          if (currentCount >= 12) {
            Alert.alert(
              'Limit Reached',
              'You can only have 12 active objectives at a time.\n\nComplete or delete existing objectives to add more.'
            );
            return;
          }
        }
      } catch (error) {
        console.error('Error checking action limit:', error);
        // Continue anyway - don't block on error
      }
    }
    
    setSaving(true);
    try {
      let categoryUuid = null;
      let categoryName = null;
      let categoryIcon = null;
      let categoryColor = null;

      // Only lookup category if one is selected
      if (selectedCategory) {
        // Check if this is a real UUID (user attribute) or a default category string ID
        // Default categories have simple string IDs like 'cleaning', 'health', etc.
        // Real user attributes have UUIDs (36 character strings with dashes)
        const isRealUuid = selectedCategory.id && 
          typeof selectedCategory.id === 'string' && 
          selectedCategory.id.length === 36 && 
          selectedCategory.id.includes('-');
        
        // Only set attribute_id if it's a real UUID, otherwise leave as null
        categoryUuid = isRealUuid ? selectedCategory.id : null;
        categoryName = selectedCategory.name;
        categoryIcon = selectedCategory.icon;
        categoryColor = selectedCategory.color;
      }

      const winData = {
        user_id: userId,
        name: actionName.trim(),
        location: location,
        priority: priority,
        deadline: hasDeadline ? deadline.toISOString() : null,
        attribute_id: categoryUuid, // Keep for stats/tracking (null if no category)
        // Store category directly on action (like location/priority)
        category_name: categoryName,
        category_icon: categoryIcon,
        category_color: categoryColor,
      };

      if (editingAction?.id) {
        // UPDATE logic
        const { error } = await supabase
          .from('actions')
          .update(winData)
          .eq('id', editingAction.id);
        
        if (error) throw error;
        
        // 🟢 LOG: Show what is passed to parent callback (UPDATE)
        const updatedData = { ...winData, id: editingAction.id };
        onCompleteWin(updatedData, true); // Pass true for 'isEdit'
      } else {
        // INSERT logic
        const { data, error } = await supabase
          .from('actions')
          .insert(winData)
          .select()
          .single();

        if (error) throw error;

        onCompleteWin(data, false);
      }
      
      onClose();
    } catch (error) {
      console.error('Failed to save action:', error);
      Alert.alert('Error', `Failed to save action: ${error.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleCategorySelect = (category) => {
    if (saving) return;
    setSelectedCategory(category);
  };

  const handleDelete = () => {
    if (!editingAction?.id) return;
    
    Alert.alert(
      'Delete Objective',
      `Are you sure you want to delete "${actionName}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            setSaving(true);
            try {
              const { error } = await supabase
                .from('actions')
                .delete()
                .eq('id', editingAction.id);
              
              if (error) throw error;
              
              // Notify parent to refresh
              onCompleteWin(null, true);
              onClose();
            } catch (error) {
              console.error('Failed to delete action:', error);
              Alert.alert('Error', `Failed to delete action: ${error.message}`);
            } finally {
              setSaving(false);
            }
          }
        }
      ]
    );
  };

  if (!currentBackground) return null;
  // Use textColor and borderColorValue for light theme support instead of raw accentColor
  const accentColor = textColor || currentBackground.accentColor || '#00d9ff';
  const borderAccent = borderColorValue || currentBackground.accentColor || '#00d9ff';
  
  // Extract theme from currentBackground with fallback defaults
  const theme = currentBackground?.theme || {
    cardBg: 'rgba(0, 0, 0, 0.6)',
    cardBorder: 'rgba(255, 255, 255, 0.15)',
    cardShadow: '#000',
    textPrimary: '#ffffff',
    textSecondary: '#888888',
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={handleCancel}
    >
      <KeyboardAvoidingView 
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.container}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        <DynamicBackgroundWrapper>
          <ScrollView 
            contentContainerStyle={[styles.scrollContent, { backgroundColor: theme.cardBg }]}
            keyboardShouldPersistTaps="handled"
          >
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.titleContainer}>
                <Text style={[styles.title, { 
                  color: isLightTheme ? '#333333' : '#FFFFFF',
                  textShadowColor: isLightTheme ? 'transparent' : '#FFFFFF',
                  textShadowRadius: isLightTheme ? 0 : 10,
                }]}>{displayedTitle}</Text>
              </View>
              <TouchableOpacity 
                onPress={handleCancel} 
                style={[styles.closeButton, { opacity: saving ? 0.5 : 1 }]}
                disabled={saving}
              >
                <Ionicons name="close" size={32} color={accentColor} />
              </TouchableOpacity>
            </View>

            {loading ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={accentColor} />
                <Text style={[styles.loadingText, { color: accentColor }]}>
                  Loading...
                </Text>
              </View>
            ) : (
              <>
                {/* Action Name */}
                <Text style={[styles.label, { color: accentColor }]}>
                  OBJECTIVE NAME *
                </Text>
                <TextInput
                  style={[styles.input, { 
                    color: accentColor,
                    borderColor: borderAccent + '80'
                  }]}
                  placeholder="Commit to an action for yourself or someone else"
                  placeholderTextColor={placeholderColor}
                  value={actionName}
                  onChangeText={setActionName}
                  editable={!saving}
                />

                {/* Category Selection */}
                <Text style={[styles.label, { color: accentColor }]}>
                  CATEGORY
                </Text>
                <View style={styles.categoryGrid}>
                  {availableCategories.filter(cat => !hiddenCategories.includes(cat.id)).map((category) => (
                    <TouchableOpacity
                      key={category.id}
                      style={[
                        styles.categoryButton,
                        {
                          borderColor: selectedCategory?.id === category.id 
                            ? '#000' 
                            : category.color,
                          backgroundColor: selectedCategory?.id === category.id 
                            ? category.color 
                            : category.color + '50',
                          shadowColor: selectedCategory?.id === category.id ? category.color : 'transparent',
                          shadowRadius: selectedCategory?.id === category.id ? 8 : 0,
                        }
                      ]}
                      onPress={() => handleCategorySelect(category)}
                      disabled={saving}
                    >
                      <FontAwesome5 name={category.icon} size={14} color={'#000'} solid />
                      <Text style={[styles.categoryName, { 
                        color: '#000',
                      }]}>
                        {category.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  
                  {/* User Custom Categories */}
                  {userCategories.filter(cat => !hiddenCategories.includes(cat.id)).map((category) => (
                    <TouchableOpacity
                      key={`custom-${category.id}`}
                      style={[
                        styles.categoryButton,
                        {
                          borderColor: selectedCategory?.id === category.id 
                            ? '#000' 
                            : category.color,
                          backgroundColor: selectedCategory?.id === category.id 
                            ? category.color 
                            : category.color + '50',
                          shadowColor: selectedCategory?.id === category.id ? category.color : 'transparent',
                          shadowRadius: selectedCategory?.id === category.id ? 8 : 0,
                        }
                      ]}
                      onPress={() => handleCategorySelect(category)}
                      disabled={saving}
                    >
                      <FontAwesome5 name={category.icon} size={14} color={'#000'} solid />
                      <Text style={[styles.categoryName, { 
                        color: '#000',
                      }]}>
                        {category.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  
                  {/* Add New Category Button */}
                  <TouchableOpacity
                    style={[
                      styles.categoryButton,
                      {
                        borderColor: accentColor,
                        backgroundColor: 'rgba(0,0,0,0.3)',
                        borderStyle: 'dashed',
                      }
                    ]}
                    onPress={() => setShowCreateCategory(true)}
                    disabled={saving}
                  >
                    <FontAwesome5 name="plus" size={14} color={accentColor} />
                    <Text style={[styles.categoryName, { 
                      color: accentColor,
                    }]}>
                      NEW
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* Combined Options Row */}
                <View style={styles.optionsRow}>
                  {/* Location */}
                  <View style={styles.optionBlock}>
                    <Text style={[styles.label, { color: accentColor, marginTop: 0 }]}>
                      LOCATION
                    </Text>
                    <View style={styles.locationGrid}>
                      {LOCATIONS.map((loc) => (
                        <TouchableOpacity
                          key={loc.id}
                          style={[
                            styles.locationButton,
                            {
                              borderColor: location === loc.id 
                                ? borderAccent 
                                : borderAccent + '40',
                              backgroundColor: location === loc.id 
                                ? borderAccent + '20' 
                                : 'rgba(0,0,0,0.3)',
                            }
                          ]}
                          onPress={() => setLocation(loc.id)}
                          disabled={saving}
                        >
                          <FontAwesome5 name={loc.icon} size={16} color={location === loc.id ? accentColor : placeholderColor} />
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  {/* Priority */}
                  <View style={styles.optionBlock}>
                    <Text style={[styles.label, { color: accentColor, marginTop: 0 }]}>
                      PRIORITY
                    </Text>
                    <View style={styles.priorityGrid}>
                      {PRIORITY_LEVELS.map((p) => (
                        <TouchableOpacity
                          key={p.level}
                          style={[
                            styles.priorityButton,
                            {
                              borderColor: priority === p.level 
                                ? p.color 
                                : borderAccent + '40',
                              backgroundColor: priority === p.level 
                                ? p.color + '20' 
                                : 'rgba(0,0,0,0.3)',
                            }
                          ]}
                          onPress={() => setPriority(p.level)}
                          disabled={saving}
                        >
                          <Text style={[styles.priorityText, { color: p.color }]}>
                            {p.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>

                {/* Deadline Toggle */}
                <View style={[styles.toggleContainer, { borderColor: borderAccent + '80' }]}>
                  <FontAwesome5 name="calendar-check" size={16} color={accentColor} />
                  <Text style={[styles.toggleLabel, { color: accentColor }]}>
                    SET DEADLINE
                  </Text>
                  <Switch
                    value={hasDeadline}
                    onValueChange={setHasDeadline}
                    trackColor={{ 
                      false: borderAccent + '30', 
                      true: borderAccent 
                    }}
                    thumbColor="#fff"
                    disabled={saving}
                    style={styles.switch}
                  />
                </View>

                {/* Deadline Display & Pickers */}
                {hasDeadline && (
                  <View style={styles.deadlineContainer}>
                    {/* Quick Date Buttons */}
                    <View style={styles.quickDateButtons}>
                      <TouchableOpacity
                        style={[
                          styles.quickDateButton, 
                          { 
                            borderColor: borderAccent + '80',
                            backgroundColor: borderAccent + '10',
                          }
                        ]}
                        onPress={() => {
                          const today = new Date();
                          const newDeadline = new Date(deadline);
                          newDeadline.setFullYear(today.getFullYear(), today.getMonth(), today.getDate());
                          setDeadline(newDeadline);
                        }}
                        disabled={saving}
                      >
                        <FontAwesome5 name="calendar-day" size={14} color={accentColor} solid />
                        <Text style={[styles.quickDateButtonText, { color: accentColor }]}>
                          DUE TODAY
                        </Text>
                      </TouchableOpacity>
                      
                      <TouchableOpacity
                        style={[
                          styles.quickDateButton, 
                          { 
                            borderColor: borderAccent + '80',
                            backgroundColor: borderAccent + '10',
                          }
                        ]}
                        onPress={() => {
                          const tomorrow = new Date();
                          tomorrow.setDate(tomorrow.getDate() + 1);
                          const newDeadline = new Date(deadline);
                          newDeadline.setFullYear(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate());
                          setDeadline(newDeadline);
                        }}
                        disabled={saving}
                      >
                        <FontAwesome5 name="calendar-plus" size={14} color={accentColor} solid />
                        <Text style={[styles.quickDateButtonText, { color: accentColor }]}>
                          DUE TOMORROW
                        </Text>
                      </TouchableOpacity>
                    </View>

                    {/* Current Deadline Display */}
                    <TouchableOpacity
                      style={[styles.deadlineDisplay, { 
                        backgroundColor: borderAccent + '10',
                        borderColor: borderAccent + '80'
                      }]}
                      onPress={() => setShowTimePicker(true)}
                      disabled={saving}
                    >
                      <Text style={[styles.deadlineText, { color: accentColor }]}>
                        {formatDeadline()}
                      </Text>
                      <Text style={[styles.deadlineSubtext, { color: placeholderColor }]}>
                        Tap to change time
                      </Text>
                    </TouchableOpacity>

                    <View style={styles.dateTimeButtons}>
                      <TouchableOpacity
                        style={[styles.dateTimeButton, { borderColor: borderAccent + '80' }]}
                        onPress={() => setShowDatePicker(true)}
                        disabled={saving}
                      >
                        <Text style={[styles.dateTimeButtonText, { color: accentColor }]}>
                          CUSTOM DATE
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.dateTimeButton, { borderColor: borderAccent + '80' }]}
                        onPress={() => setShowTimePicker(true)}
                        disabled={saving}
                      >
                        <Text style={[styles.dateTimeButtonText, { color: accentColor }]}>
                          CHANGE TIME
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

                {/* Action Buttons */}
                <View style={styles.actionButtons}>
                  <TouchableOpacity
                    style={[styles.button, { borderColor: borderAccent, borderWidth: 2 }]}
                    onPress={handleCancel}
                    disabled={saving}
                  >
                    <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.buttonText, { color: accentColor, opacity: saving ? 0.5 : 1 }]}>
                      CANCEL
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.button, { 
                      borderColor: borderAccent, 
                      borderWidth: 2,
                      backgroundColor: borderAccent + '15',
                    }]}
                    onPress={() => setShowManageCategories(true)}
                    disabled={saving}
                  >
                    <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.buttonText, { color: accentColor, opacity: saving ? 0.5 : 1 }]}>
                      CATEGORIES
                    </Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    style={[
                      styles.button,
                      styles.saveButton,
                      { 
                        backgroundColor: isLightTheme ? '#333333' : '#FFFFFF', 
                        borderColor: isLightTheme ? '#333333' : '#FFFFFF',
                        borderWidth: 2,
                        opacity: saving ? 0.6 : 1,
                      }
                    ]}
                    onPress={handleSave}
                    disabled={saving}
                  >
                    {saving ? (
                      <ActivityIndicator size="small" color={isLightTheme ? '#FFFFFF' : '#000'} />
                    ) : (
                      <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.buttonText, { color: isLightTheme ? '#FFFFFF' : '#000' }]}>
                        {editingAction ? 'UPDATE' : 'ADD OBJECTIVE'}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>

                {/* Delete Button (only when editing) */}
                {editingAction && (
                  <TouchableOpacity
                    style={[styles.deleteButton, { 
                      borderColor: '#ff4757',
                      opacity: saving ? 0.5 : 1,
                    }]}
                    onPress={handleDelete}
                    disabled={saving}
                  >
                    <FontAwesome5 name="trash" size={16} color="#ff4757" />
                    <Text style={[styles.deleteButtonText, { color: '#ff4757' }]}>
                      DELETE OBJECTIVE
                    </Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </ScrollView>
        </DynamicBackgroundWrapper>
      </KeyboardAvoidingView>

      {/* Native Date Picker */}
      {showDatePicker && (
        Platform.OS === 'ios' ? (
          <Modal visible={showDatePicker} transparent={true} animationType="slide">
            <View style={styles.pickerModalOverlay}>
              <View style={[styles.pickerModalContainer, { backgroundColor: currentBackground.secondaryColor || '#1a1a1a' }]}>
                <View style={[styles.pickerHeader, { borderBottomColor: borderAccent + '40' }]}>
                  <Text style={[styles.pickerTitle, { color: accentColor }]}>SELECT DATE</Text>
                  <TouchableOpacity style={[styles.doneButton, { backgroundColor: borderAccent }]} onPress={() => setShowDatePicker(false)}>
                    <Text style={styles.doneButtonText}>DONE</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={deadline}
                  mode="date"
                  display="spinner"
                  onChange={handleDateChange}
                  minimumDate={new Date()}
                  textColor={accentColor}
                />
              </View>
            </View>
          </Modal>
        ) : (
          <DateTimePicker
            value={deadline}
            mode="date"
            display="default"
            onChange={handleDateChange}
            minimumDate={new Date()}
          />
        )
      )}

      {/* Native Time Picker */}
      {showTimePicker && (
        Platform.OS === 'ios' ? (
          <Modal visible={showTimePicker} transparent={true} animationType="slide">
            <View style={styles.pickerModalOverlay}>
              <View style={[styles.pickerModalContainer, { backgroundColor: currentBackground.secondaryColor || '#1a1a1a' }]}>
                <View style={[styles.pickerHeader, { borderBottomColor: borderAccent + '40' }]}>
                  <Text style={[styles.pickerTitle, { color: accentColor }]}>SELECT TIME</Text>
                  <TouchableOpacity style={[styles.doneButton, { backgroundColor: borderAccent }]} onPress={() => setShowTimePicker(false)}>
                    <Text style={styles.doneButtonText}>DONE</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={deadline}
                  mode="time"
                  display="spinner"
                  onChange={handleTimeChange}
                  textColor={accentColor}
                />
              </View>
            </View>
          </Modal>
        ) : (
          <DateTimePicker
            value={deadline}
            mode="time"
            display="default"
            onChange={handleTimeChange}
          />
        )
      )}

      {/* Create Category Modal */}
      <Modal
        visible={showCreateCategory}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowCreateCategory(false)}
      >
        <View style={styles.createCategoryOverlay}>
          <View style={[styles.createCategoryContainer, { backgroundColor: currentBackground?.secondaryColor || '#1a1a1a' }]}>
            <Text style={[styles.createCategoryTitle, { color: accentColor }]}>CREATE CATEGORY</Text>
            
            {/* Category Name Input */}
            <TextInput
              style={[styles.createCategoryInput, { 
                borderColor: borderAccent,
                color: accentColor
              }]}
              placeholder="Category Name"
              placeholderTextColor={placeholderColor}
              value={newCategoryName}
              onChangeText={setNewCategoryName}
              maxLength={20}
            />
            
            {/* Icon Selection */}
            <Text style={[styles.createCategoryLabel, { color: accentColor }]}>SELECT ICON</Text>
            <ScrollView style={styles.iconScrollView} horizontal={false} nestedScrollEnabled={true}>
              <View style={styles.iconGrid}>
                {ICON_LIBRARY.map((icon) => (
                  <TouchableOpacity
                    key={icon.name}
                    style={[
                      styles.iconOption,
                      {
                        borderColor: newCategoryIcon === icon.name ? newCategoryColor : borderAccent + '40',
                        backgroundColor: newCategoryIcon === icon.name ? newCategoryColor + '30' : 'transparent',
                      }
                    ]}
                    onPress={() => setNewCategoryIcon(icon.name)}
                  >
                    <FontAwesome5 name={icon.name} size={18} color={newCategoryIcon === icon.name ? newCategoryColor : accentColor} solid />
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            
            {/* Color Selection */}
            <Text style={[styles.createCategoryLabel, { color: accentColor }]}>SELECT COLOR</Text>
            <View style={styles.colorGrid}>
              {COLOR_PALETTE.map((color) => (
                <TouchableOpacity
                  key={color}
                  style={[
                    styles.colorOption,
                    {
                      backgroundColor: color,
                      borderColor: newCategoryColor === color ? '#FFFFFF' : 'transparent',
                      borderWidth: newCategoryColor === color ? 3 : 0,
                    }
                  ]}
                  onPress={() => setNewCategoryColor(color)}
                />
              ))}
            </View>
            
            {/* Preview */}
            <View style={styles.categoryPreviewContainer}>
              <Text style={[styles.createCategoryLabel, { color: accentColor }]}>PREVIEW</Text>
              <View style={[styles.categoryPreview, { backgroundColor: newCategoryColor + '50', borderColor: newCategoryColor }]}>
                <FontAwesome5 name={newCategoryIcon} size={14} color={'#000'} solid />
                <Text style={[styles.categoryPreviewText, { color: '#000' }]}>
                  {newCategoryName || 'Category'}
                </Text>
              </View>
            </View>
            
            {/* Action Buttons */}
            <View style={styles.createCategoryButtons}>
              <TouchableOpacity
                style={[styles.createCategoryButton, { borderColor: borderAccent }]}
                onPress={() => {
                  setShowCreateCategory(false);
                  setNewCategoryName('');
                  setNewCategoryIcon('star');
                  setNewCategoryColor('#4DABF7');
                }}
              >
                <Text style={[styles.createCategoryButtonText, { color: accentColor }]}>CANCEL</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.createCategoryButton, { 
                  backgroundColor: newCategoryColor,
                  borderColor: newCategoryColor,
                  opacity: (!newCategoryName.trim() || savingCategory) ? 0.5 : 1
                }]}
                onPress={saveCustomCategory}
                disabled={!newCategoryName.trim() || savingCategory}
              >
                {savingCategory ? (
                  <ActivityIndicator size="small" color="#000" />
                ) : (
                  <Text style={[styles.createCategoryButtonText, { color: '#000' }]}>CREATE</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Manage Categories Modal */}
      <Modal
        visible={showManageCategories}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowManageCategories(false)}
      >
        <View style={styles.createCategoryOverlay}>
          <View style={[styles.manageCategoriesContainer, { backgroundColor: currentBackground?.secondaryColor || '#1a1a1a' }]}>
            <Text style={[styles.createCategoryTitle, { color: accentColor }]}>MANAGE CATEGORIES</Text>
            <Text style={[styles.manageCategoriesSubtitle, { color: accentColor + '80' }]}>
              Toggle categories to show or hide them in your objectives view. Delete custom categories with the trash icon.
            </Text>

            <ScrollView style={styles.manageCategoriesScroll} nestedScrollEnabled={true}>
              {/* Default Categories */}
              <Text style={[styles.manageSectionLabel, { color: accentColor + '90' }]}>DEFAULT CATEGORIES</Text>
              {DEFAULT_CATEGORIES.map((category) => {
                const isHidden = hiddenCategories.includes(category.id);
                return (
                  <TouchableOpacity
                    key={category.id}
                    style={[styles.manageCategoryRow, {
                      borderColor: isHidden ? borderAccent + '20' : category.color + '60',
                      backgroundColor: isHidden ? 'rgba(0,0,0,0.2)' : category.color + '15',
                      opacity: isHidden ? 0.5 : 1,
                    }]}
                    onPress={() => toggleCategoryVisibility(category.id)}
                    activeOpacity={0.7}
                  >
                    <View style={styles.manageCategoryLeft}>
                      <View style={[styles.manageCategoryIcon, { 
                        backgroundColor: category.color + '30',
                        borderColor: category.color + '50',
                      }]}>
                        <FontAwesome5 name={category.icon} size={14} color={category.color} solid />
                      </View>
                      <Text style={[styles.manageCategoryName, { 
                        color: isHidden ? (accentColor + '60') : accentColor,
                      }]}>
                        {category.name}
                      </Text>
                    </View>
                    <View style={[styles.manageCategoryToggle, {
                      backgroundColor: isHidden ? 'rgba(255,255,255,0.1)' : category.color + '30',
                      borderColor: isHidden ? borderAccent + '30' : category.color,
                    }]}>
                      <FontAwesome5 
                        name={isHidden ? 'eye-slash' : 'eye'} 
                        size={12} 
                        color={isHidden ? (accentColor + '50') : category.color} 
                      />
                    </View>
                  </TouchableOpacity>
                );
              })}

              {/* Custom Categories */}
              {userCategories.length > 0 && (
                <>
                  <Text style={[styles.manageSectionLabel, { color: accentColor + '90', marginTop: 16 }]}>CUSTOM CATEGORIES</Text>
                  {userCategories.map((category) => {
                    const isHidden = hiddenCategories.includes(category.id);
                    return (
                      <View key={`manage-custom-${category.id}`} style={[styles.manageCategoryRow, {
                        borderColor: isHidden ? borderAccent + '20' : category.color + '60',
                        backgroundColor: isHidden ? 'rgba(0,0,0,0.2)' : category.color + '15',
                        opacity: isHidden ? 0.5 : 1,
                      }]}>
                        <TouchableOpacity
                          style={styles.manageCategoryLeft}
                          onPress={() => toggleCategoryVisibility(category.id)}
                          activeOpacity={0.7}
                        >
                          <View style={[styles.manageCategoryIcon, { 
                            backgroundColor: category.color + '30',
                            borderColor: category.color + '50',
                          }]}>
                            <FontAwesome5 name={category.icon} size={14} color={category.color} solid />
                          </View>
                          <Text style={[styles.manageCategoryName, { 
                            color: isHidden ? (accentColor + '60') : accentColor,
                          }]}>
                            {category.name}
                          </Text>
                        </TouchableOpacity>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <TouchableOpacity
                            style={[styles.manageCategoryToggle, {
                              backgroundColor: isHidden ? 'rgba(255,255,255,0.1)' : category.color + '30',
                              borderColor: isHidden ? borderAccent + '30' : category.color,
                            }]}
                            onPress={() => toggleCategoryVisibility(category.id)}
                          >
                            <FontAwesome5 
                              name={isHidden ? 'eye-slash' : 'eye'} 
                              size={12} 
                              color={isHidden ? (accentColor + '50') : category.color} 
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.manageCategoryToggle, {
                              backgroundColor: '#ff475720',
                              borderColor: '#ff475750',
                            }]}
                            onPress={() => deleteCustomCategory(category)}
                          >
                            <FontAwesome5 name="trash" size={11} color="#ff4757" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </>
              )}

              {/* Add New Category shortcut */}
              <TouchableOpacity
                style={[styles.manageCategoryRow, {
                  borderColor: accentColor + '40',
                  borderStyle: 'dashed',
                  backgroundColor: 'rgba(0,0,0,0.2)',
                  marginTop: 12,
                }]}
                onPress={() => {
                  setShowManageCategories(false);
                  setTimeout(() => setShowCreateCategory(true), 300);
                }}
              >
                <View style={styles.manageCategoryLeft}>
                  <View style={[styles.manageCategoryIcon, { 
                    backgroundColor: accentColor + '15',
                    borderColor: accentColor + '30',
                  }]}>
                    <FontAwesome5 name="plus" size={14} color={accentColor} />
                  </View>
                  <Text style={[styles.manageCategoryName, { color: accentColor }]}>
                    CREATE NEW CATEGORY
                  </Text>
                </View>
              </TouchableOpacity>
            </ScrollView>

            {/* Hidden count indicator */}
            {hiddenCategories.length > 0 && (
              <Text style={[styles.manageCategoriesHiddenCount, { color: '#ff9800' }]}>
                {hiddenCategories.length} {hiddenCategories.length === 1 ? 'CATEGORY' : 'CATEGORIES'} HIDDEN
              </Text>
            )}

            {/* Done Button */}
            <TouchableOpacity
              style={[styles.manageCategoriesDoneButton, { 
                backgroundColor: borderAccent,
                borderColor: borderAccent,
              }]}
              onPress={() => setShowManageCategories(false)}
            >
              <Text style={[styles.createCategoryButtonText, { color: '#000' }]}>DONE</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 40,
    flex: 1,
    width: '100%',
    backgroundColor: '#000',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    marginTop: 40,
    position: 'relative',
    width: '100%',
  },
  titleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.5,
    color: '#FFFFFF',
    textShadowColor: '#FFFFFF',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  closeButton: {
    position: 'absolute',
    right: 0,
    top: 0,
    padding: 8,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
    minHeight: 200,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 15,
    fontWeight: '700',
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    marginTop: 12,
    marginBottom: 6,
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    fontWeight: '500',
    backgroundColor: 'rgba(0,0,0,0.25)',
    textAlign: 'center',
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 5,
    marginBottom: 8,
  },
  categoryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1.5,
    backgroundColor: 'rgba(0,0,0,0.25)',
    gap: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.6,
    elevation: 4,
  },
  categoryName: {
    fontSize: 9,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  optionsRow: {
    flexDirection: 'column',
    justifyContent: 'flex-start',
    gap: 10,
    marginTop: 4,
    marginBottom: 4,
  },
  optionBlock: {
    alignItems: 'center',
  },
  locationGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginBottom: 4,
    gap: 6,
  },
  locationButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  priorityGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  priorityButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 44,
    height: 44,
    borderWidth: 2,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  priorityText: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0,
  },
  toggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  toggleLabel: {
    fontSize: 12,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.8,
    flex: 1,
  },
  switch: {
    transform: [{ scaleX: 0.85 }, { scaleY: 0.85 }]
  },
  deadlineContainer: {
    marginTop: 8,
    gap: 8,
    alignItems: 'center',
  },
  quickDateButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  quickDateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1.5,
    gap: 6,
  },
  quickDateButtonText: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  deadlineDisplay: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  deadlineText: {
    fontSize: 13,
    fontWeight: '800',
    fontFamily: 'Orbitron_900Black',
    letterSpacing: 1,
    textAlign: 'center',
  },
  deadlineSubtext: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 3,
  },
  dateTimeButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dateTimeButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1.5,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  dateTimeButtonText: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.4,
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
  },
  button: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  saveButton: {
    shadowColor: '#FFFFFF',
    shadowRadius: 8,
    shadowOpacity: 0.7,
  },
  buttonText: {
    fontSize: 9,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1.5,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  deleteButtonText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.8,
  },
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
  // Create Category Modal Styles
  createCategoryOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  createCategoryContainer: {
    width: '90%',
    maxHeight: '85%',
    borderRadius: 16,
    padding: 20,
  },
  createCategoryTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1.5,
    textAlign: 'center',
    marginBottom: 20,
  },
  createCategoryInput: {
    borderWidth: 2,
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 16,
  },
  createCategoryLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 8,
    marginTop: 8,
  },
  iconScrollView: {
    maxHeight: 150,
    marginBottom: 8,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconOption: {
    width: 44,
    height: 44,
    borderRadius: 8,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  colorOption: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  categoryPreviewContainer: {
    marginBottom: 20,
  },
  categoryPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 2,
    alignSelf: 'flex-start',
  },
  categoryPreviewText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  createCategoryButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  createCategoryButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createCategoryButtonText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1,
  },
  // Manage Categories Modal Styles
  manageCategoriesContainer: {
    width: '92%',
    maxHeight: '85%',
    borderRadius: 16,
    padding: 20,
  },
  manageCategoriesSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 16,
  },
  manageCategoriesScroll: {
    maxHeight: 400,
    marginBottom: 12,
  },
  manageSectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  manageCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    marginBottom: 6,
  },
  manageCategoryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  manageCategoryIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manageCategoryName: {
    fontSize: 11,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.8,
  },
  manageCategoryToggle: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  manageCategoriesHiddenCount: {
    fontSize: 10,
    fontWeight: '800',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    textAlign: 'center',
    marginBottom: 10,
  },
  manageCategoriesDoneButton: {
    paddingVertical: 14,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
