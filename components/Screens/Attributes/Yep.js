import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Modal, 
  TextInput, 
  TouchableOpacity, 
  ScrollView,
  Switch,
  Alert,
  ActivityIndicator,
  Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { supabase } from '../../Superbase/supabaseClient';

const DAYS_OF_WEEK = [
  { id: 'monday', short: 'M' },
  { id: 'tuesday', short: 'T' },
  { id: 'wednesday', short: 'W' },
  { id: 'thursday', short: 'T' },
  { id: 'friday', short: 'F' },
  { id: 'saturday', short: 'S' },
  { id: 'sunday', short: 'S' },
];

// Dopamine categories
const DOPAMINE_CATEGORIES = [
  { id: 'social_media', name: 'SOCIAL MEDIA', icon: 'logo-instagram', color: '#E1306C' },
  { id: 'dating_apps', name: 'DATING APPS', icon: 'heart', color: '#FF4458' },
  { id: 'texting', name: 'TEXTING', icon: 'chatbubbles', color: '#00D9FF' },
  { id: 'streaming', name: 'STREAMING', icon: 'tv', color: '#9146FF' },
  { id: 'partying', name: 'PARTYING', icon: 'beer', color: '#FF8C00' },
  { id: 'other', name: 'OTHER', icon: 'ellipsis-horizontal', color: '#808080' },
];

// Condition types
const CONDITION_TYPES = [
  { id: 'routines', name: 'Complete Routines', icon: 'checkmark-done' },
  { id: 'screentime', name: 'Screen Time Limit', icon: 'time' },
  { id: 'app_taps', name: 'App Tap Limit', icon: 'phone-portrait' },
];

export default function DopamineBuilder({ 
  visible, 
  onClose, 
  currentBackground,
  userId,
  editingDopamine = null,
  onSaveDopamine,
  availableRoutines = []
}) {
  // Basic info
  const [dopamineCategory, setDopamineCategory] = useState('social_media');
  const [startHour, setStartHour] = useState('6');
  const [startMinute, setStartMinute] = useState('00');
  const [startPeriod, setStartPeriod] = useState('PM');
  const [activeDays, setActiveDays] = useState(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']);
  
  // Condition
  const [conditionType, setConditionType] = useState('routines');
  const [selectedRoutines, setSelectedRoutines] = useState([]);
  const [screenTimeLimit, setScreenTimeLimit] = useState('120'); // minutes
  const [screenTimeDeadlineHour, setScreenTimeDeadlineHour] = useState('6');
  const [screenTimeDeadlinePeriod, setScreenTimeDeadlinePeriod] = useState('PM');
  const [appName, setAppName] = useState('');
  const [tapLimit, setTapLimit] = useState('10');
  const [tapDeadlineHour, setTapDeadlineHour] = useState('6');
  const [tapDeadlinePeriod, setTapDeadlinePeriod] = useState('PM');
  
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showStartTimePicker, setShowStartTimePicker] = useState(false);
  const [tempTime, setTempTime] = useState(new Date());

  // Populate form when editing
  useEffect(() => {
    if (editingDopamine) {
      setDopamineCategory(editingDopamine.dopamine_category || 'social_media');
      
      // Parse start time
      const startTimeStr = editingDopamine.start_time || '18:00';
      const [startH, startM] = startTimeStr.split(':');
      const startHourNum = parseInt(startH);
      setStartHour(startHourNum > 12 ? String(startHourNum - 12) : startHourNum === 0 ? '12' : String(startHourNum));
      setStartMinute(startM);
      setStartPeriod(startHourNum >= 12 ? 'PM' : 'AM');
      
      setActiveDays(editingDopamine.active_days || []);
      setIsActive(editingDopamine.is_active !== false);
      
      // Parse condition
      if (editingDopamine.condition) {
        setConditionType(editingDopamine.condition.type);
        if (editingDopamine.condition.type === 'routines') {
          setSelectedRoutines(editingDopamine.condition.routine_ids || []);
        } else if (editingDopamine.condition.type === 'screentime') {
          setScreenTimeLimit(String(editingDopamine.condition.limit_minutes || 120));
          const deadlineHour = parseInt(editingDopamine.condition.deadline_hour || 18);
          setScreenTimeDeadlineHour(deadlineHour > 12 ? String(deadlineHour - 12) : String(deadlineHour));
          setScreenTimeDeadlinePeriod(deadlineHour >= 12 ? 'PM' : 'AM');
        } else if (editingDopamine.condition.type === 'app_taps') {
          setAppName(editingDopamine.condition.app_name || '');
          setTapLimit(String(editingDopamine.condition.tap_limit || 10));
          const deadlineHour = parseInt(editingDopamine.condition.deadline_hour || 18);
          setTapDeadlineHour(deadlineHour > 12 ? String(deadlineHour - 12) : String(deadlineHour));
          setTapDeadlinePeriod(deadlineHour >= 12 ? 'PM' : 'AM');
        }
      }
    } else if (visible) {
      resetForm();
    }
  }, [editingDopamine, visible]);

  const resetForm = () => {
    setDopamineCategory('social_media');
    setStartHour('6');
    setStartMinute('00');
    setStartPeriod('PM');
    setActiveDays(['monday', 'tuesday', 'wednesday', 'thursday', 'friday']);
    setConditionType('routines');
    setSelectedRoutines([]);
    setScreenTimeLimit('120');
    setScreenTimeDeadlineHour('6');
    setScreenTimeDeadlinePeriod('PM');
    setAppName('');
    setTapLimit('10');
    setTapDeadlineHour('6');
    setTapDeadlinePeriod('PM');
    setIsActive(true);
  };

  const formatDisplayTime = (hour, minute, period) => {
    return `${hour}:${minute} ${period}`;
  };

  const handleStartTimeChange = (event, selectedTime) => {
    setShowStartTimePicker(false);
    if (selectedTime) {
      const hours = selectedTime.getHours();
      const minutes = selectedTime.getMinutes();
      const displayHour = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
      const period = hours >= 12 ? 'PM' : 'AM';
      
      setStartHour(String(displayHour));
      setStartMinute(String(minutes).padStart(2, '0'));
      setStartPeriod(period);
    }
  };

  const toggleDay = (dayId) => {
    if (activeDays.includes(dayId)) {
      setActiveDays(activeDays.filter(d => d !== dayId));
    } else {
      setActiveDays([...activeDays, dayId]);
    }
  };

  const toggleRoutine = (routineId) => {
    if (selectedRoutines.includes(routineId)) {
      setSelectedRoutines(selectedRoutines.filter(id => id !== routineId));
    } else {
      setSelectedRoutines([...selectedRoutines, routineId]);
    }
  };

  const handleSave = async () => {
    // Validation
    if (!dopamineCategory) {
      Alert.alert('Error', 'Please select a dopamine category');
      return;
    }

    if (activeDays.length === 0) {
      Alert.alert('Error', 'Please select at least one day');
      return;
    }

    // Validate condition
    if (conditionType === 'routines' && selectedRoutines.length === 0) {
      Alert.alert('Error', 'Please select at least one routine to complete');
      return;
    }

    if (conditionType === 'screentime' && !screenTimeLimit) {
      Alert.alert('Error', 'Please enter a screen time limit');
      return;
    }

    if (conditionType === 'app_taps' && (!appName.trim() || !tapLimit)) {
      Alert.alert('Error', 'Please enter app name and tap limit');
      return;
    }

    if (!userId) {
      Alert.alert('Error', 'User not authenticated. Please log in again.');
      return;
    }

    setSaving(true);

    try {
      const convertTo24Hour = (hour, minute, period) => {
        let h = parseInt(hour);
        if (period === 'PM' && h !== 12) h += 12;
        if (period === 'AM' && h === 12) h = 0;
        return `${String(h).padStart(2, '0')}:${minute}`;
      };

      const startTime24 = convertTo24Hour(startHour, startMinute, startPeriod);

      // Build condition object
      let condition = { type: conditionType };
      
      if (conditionType === 'routines') {
        condition.routine_ids = selectedRoutines;
      } else if (conditionType === 'screentime') {
        condition.limit_minutes = parseInt(screenTimeLimit);
        condition.deadline_hour = parseInt(convertTo24Hour(screenTimeDeadlineHour, '00', screenTimeDeadlinePeriod).split(':')[0]);
      } else if (conditionType === 'app_taps') {
        condition.app_name = appName.trim();
        condition.tap_limit = parseInt(tapLimit);
        condition.deadline_hour = parseInt(convertTo24Hour(tapDeadlineHour, '00', tapDeadlinePeriod).split(':')[0]);
      }

      const selectedCat = DOPAMINE_CATEGORIES.find(c => c.id === dopamineCategory);

      const dopamineData = {
        user_id: userId,
        name: selectedCat.name,
        dopamine_category: dopamineCategory,
        start_time: startTime24,
        active_days: activeDays,
        is_active: isActive,
        condition: condition,
        type: 'dopamine'
      };


      if (onSaveDopamine) {
        await onSaveDopamine(dopamineData);
        resetForm();
        onClose();
      } else {
        throw new Error('No save handler provided');
      }

    } catch (error) {
      console.error('❌ Error in handleSave:', error);
      
      let errorMessage = 'Failed to save dopamine';
      if (error.message) {
        errorMessage += ': ' + error.message;
      }
      
      Alert.alert('Error', errorMessage);
    } finally {
      setSaving(false);
    }
  };

  if (!currentBackground) return null;

  // Detect light themes for better contrast
  const isLightTheme = currentBackground?.id === 'pastel' || currentBackground?.id === 'minimalWhite';
  const placeholderColor = isLightTheme ? '#555555' : (currentBackground?.accentColor + '30');
  const labelColor = isLightTheme ? '#444444' : (currentBackground?.accentColor + '80');

  const selectedCategory = DOPAMINE_CATEGORIES.find(c => c.id === dopamineCategory);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={saving ? undefined : onClose}
    >
      <DynamicBackgroundWrapper>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={[styles.title, { color: currentBackground.accentColor }]}>
              {editingDopamine ? 'EDIT DOPAMINE' : 'NEW DOPAMINE'}
            </Text>
            <TouchableOpacity 
              onPress={saving ? undefined : onClose} 
              style={[styles.closeButton, { opacity: saving ? 0.5 : 1 }]}
              disabled={saving}
            >
              <Text style={[styles.closeX, { color: currentBackground.accentColor }]}>×</Text>
            </TouchableOpacity>
          </View>

          {/* Dopamine Category Selection */}
          <Text style={[styles.label, { color: currentBackground.accentColor }]}>
            DOPAMINE TYPE *
          </Text>
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoriesContainer}
          >
            {DOPAMINE_CATEGORIES.map((category) => (
              <TouchableOpacity
                key={category.id}
                style={[
                  styles.categoryCard,
                  {
                    borderColor: dopamineCategory === category.id ? category.color : currentBackground.accentColor + '30',
                    backgroundColor: dopamineCategory === category.id ? category.color + '20' : 'rgba(0,0,0,0.3)',
                  }
                ]}
                onPress={() => setDopamineCategory(category.id)}
                disabled={saving}
              >
                <View style={[
                  styles.categoryIconCircle,
                  { backgroundColor: dopamineCategory === category.id ? category.color + '30' : 'rgba(0,0,0,0.2)' }
                ]}>
                  <Ionicons 
                    name={category.icon} 
                    size={24} 
                    color={dopamineCategory === category.id ? category.color : currentBackground.accentColor + '60'}
                  />
                </View>
                <Text style={[styles.categoryName, { 
                  color: dopamineCategory === category.id ? category.color : currentBackground.accentColor + '80' 
                }]}>
                  {category.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Start Time */}
          <Text style={[styles.label, { color: currentBackground.accentColor }]}>
            AVAILABLE FROM *
          </Text>
          <TouchableOpacity
            style={[styles.timeButton, { 
              backgroundColor: 'rgba(0,0,0,0.3)',
              borderColor: currentBackground.accentColor + '40'
            }]}
            onPress={() => !saving && setShowStartTimePicker(true)}
            disabled={saving}
          >
            <Ionicons name="time-outline" size={20} color={currentBackground.accentColor} />
            <Text style={[styles.timeText, { color: currentBackground.accentColor }]}>
              {formatDisplayTime(startHour, startMinute, startPeriod)}
            </Text>
          </TouchableOpacity>

          {/* Active Days */}
          <Text style={[styles.label, { color: currentBackground.accentColor }]}>
            ACTIVE DAYS *
          </Text>
          <View style={styles.daysContainer}>
            {DAYS_OF_WEEK.map((day) => {
              const isSelected = activeDays.includes(day.id);
              return (
                <TouchableOpacity
                  key={day.id}
                  style={[
                    styles.dayCircle,
                    {
                      borderColor: isSelected ? currentBackground.accentColor : currentBackground.accentColor + '30',
                      backgroundColor: isSelected ? currentBackground.accentColor + '30' : 'rgba(0,0,0,0.3)',
                    }
                  ]}
                  onPress={() => toggleDay(day.id)}
                  disabled={saving}
                >
                  <Text style={[styles.dayLetter, { 
                    color: isSelected ? currentBackground.accentColor : currentBackground.accentColor + '50' 
                  }]}>
                    {day.short}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Unlock Condition */}
          <Text style={[styles.label, { color: currentBackground.accentColor }]}>
            UNLOCK CONDITION *
          </Text>
          <View style={styles.conditionTypeContainer}>
            {CONDITION_TYPES.map((type) => (
              <TouchableOpacity
                key={type.id}
                style={[
                  styles.conditionTypeButton,
                  {
                    borderColor: conditionType === type.id ? currentBackground.accentColor : currentBackground.accentColor + '30',
                    backgroundColor: conditionType === type.id ? currentBackground.accentColor + '20' : 'rgba(0,0,0,0.3)',
                  }
                ]}
                onPress={() => setConditionType(type.id)}
                disabled={saving}
              >
                <Ionicons 
                  name={type.icon} 
                  size={18} 
                  color={conditionType === type.id ? currentBackground.accentColor : currentBackground.accentColor + '60'}
                />
                <Text style={[styles.conditionTypeName, { 
                  color: conditionType === type.id ? currentBackground.accentColor : currentBackground.accentColor + '60' 
                }]}>
                  {type.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Condition Details */}
          {conditionType === 'routines' && (
            <View style={styles.conditionDetails}>
              <Text style={[styles.conditionLabel, { color: currentBackground.accentColor + '80' }]}>
                Select routines that must be completed:
              </Text>
              {availableRoutines.length === 0 ? (
                <Text style={[styles.noRoutinesText, { color: currentBackground.accentColor + '50' }]}>
                  No routines available. Create routines first.
                </Text>
              ) : (
                availableRoutines.map((routine) => (
                  <TouchableOpacity
                    key={routine.id}
                    style={[
                      styles.routineCheckbox,
                      {
                        borderColor: selectedRoutines.includes(routine.id) ? currentBackground.accentColor : currentBackground.accentColor + '30',
                        backgroundColor: selectedRoutines.includes(routine.id) ? currentBackground.accentColor + '20' : 'rgba(0,0,0,0.3)',
                      }
                    ]}
                    onPress={() => toggleRoutine(routine.id)}
                    disabled={saving}
                  >
                    <Ionicons 
                      name={selectedRoutines.includes(routine.id) ? 'checkbox' : 'square-outline'} 
                      size={20} 
                      color={currentBackground.accentColor}
                    />
                    <Text style={[styles.routineName, { color: currentBackground.accentColor }]}>
                      {routine.name}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}

          {conditionType === 'screentime' && (
            <View style={styles.conditionDetails}>
              <Text style={[styles.conditionLabel, { color: labelColor }]}>
                Maximum screen time allowed (minutes):
              </Text>
              <TextInput
                style={[styles.numberInput, { 
                  color: currentBackground.accentColor,
                  borderColor: currentBackground.accentColor + '40'
                }]}
                placeholder="120"
                placeholderTextColor={placeholderColor}
                keyboardType="number-pad"
                value={screenTimeLimit}
                onChangeText={setScreenTimeLimit}
                editable={!saving}
              />
              <Text style={[styles.conditionLabel, { color: labelColor, marginTop: 12 }]}>
                Must be under limit by:
              </Text>
              <View style={styles.deadlineRow}>
                <TextInput
                  style={[styles.hourInput, { 
                    color: currentBackground.accentColor,
                    borderColor: currentBackground.accentColor + '40'
                  }]}
                  placeholder="6"
                  placeholderTextColor={placeholderColor}
                  keyboardType="number-pad"
                  value={screenTimeDeadlineHour}
                  onChangeText={setScreenTimeDeadlineHour}
                  editable={!saving}
                  maxLength={2}
                />
                <TouchableOpacity
                  style={[styles.periodButton, { 
                    borderColor: currentBackground.accentColor + '40',
                    backgroundColor: currentBackground.accentColor + '20'
                  }]}
                  onPress={() => setScreenTimeDeadlinePeriod(screenTimeDeadlinePeriod === 'AM' ? 'PM' : 'AM')}
                  disabled={saving}
                >
                  <Text style={[styles.periodText, { color: currentBackground.accentColor }]}>
                    {screenTimeDeadlinePeriod}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {conditionType === 'app_taps' && (
            <View style={styles.conditionDetails}>
              <Text style={[styles.conditionLabel, { color: labelColor }]}>
                App name:
              </Text>
              <TextInput
                style={[styles.input, { 
                  color: currentBackground.accentColor,
                  borderColor: currentBackground.accentColor + '40'
                }]}
                placeholder="e.g., Instagram"
                placeholderTextColor={placeholderColor}
                value={appName}
                onChangeText={setAppName}
                editable={!saving}
              />
              <Text style={[styles.conditionLabel, { color: labelColor, marginTop: 12 }]}>
                Maximum taps allowed:
              </Text>
              <TextInput
                style={[styles.numberInput, { 
                  color: currentBackground.accentColor,
                  borderColor: currentBackground.accentColor + '40'
                }]}
                placeholder="10"
                placeholderTextColor={placeholderColor}
                keyboardType="number-pad"
                value={tapLimit}
                onChangeText={setTapLimit}
                editable={!saving}
              />
              <Text style={[styles.conditionLabel, { color: labelColor, marginTop: 12 }]}>
                Must be under limit by:
              </Text>
              <View style={styles.deadlineRow}>
                <TextInput
                  style={[styles.hourInput, { 
                    color: currentBackground.accentColor,
                    borderColor: currentBackground.accentColor + '40'
                  }]}
                  placeholder="6"
                  placeholderTextColor={placeholderColor}
                  keyboardType="number-pad"
                  value={tapDeadlineHour}
                  onChangeText={setTapDeadlineHour}
                  editable={!saving}
                  maxLength={2}
                />
                <TouchableOpacity
                  style={[styles.periodButton, { 
                    borderColor: currentBackground.accentColor + '40',
                    backgroundColor: currentBackground.accentColor + '20'
                  }]}
                  onPress={() => setTapDeadlinePeriod(tapDeadlinePeriod === 'AM' ? 'PM' : 'AM')}
                  disabled={saving}
                >
                  <Text style={[styles.periodText, { color: currentBackground.accentColor }]}>
                    {tapDeadlinePeriod}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Active Toggle */}
          <View style={[styles.activeContainer, { 
            borderColor: currentBackground.accentColor + '40'
          }]}>
            <View style={styles.activeLeft}>
              <Ionicons name="flash" size={20} color={currentBackground.accentColor} />
              <Text style={[styles.activeText, { color: currentBackground.accentColor }]}>
                ACTIVE DOPAMINE
              </Text>
            </View>
            <Switch
              value={isActive}
              onValueChange={setIsActive}
              trackColor={{ 
                false: currentBackground.accentColor + '30', 
                true: currentBackground.accentColor 
              }}
              thumbColor="#fff"
              disabled={saving}
            />
          </View>

          {/* Action Buttons */}
          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={[
                styles.button,
                styles.cancelButton,
                { borderColor: currentBackground.accentColor + '40' }
              ]}
              onPress={onClose}
              disabled={saving}
            >
              <Text style={[styles.buttonText, { 
                color: currentBackground.accentColor,
                opacity: saving ? 0.5 : 1 
              }]}>
                CANCEL
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.button,
                styles.saveButton,
                {
                  backgroundColor: currentBackground.accentColor,
                  borderColor: currentBackground.accentColor,
                  opacity: saving ? 0.6 : 1,
                },
              ]}
              onPress={handleSave}
              disabled={saving}
              activeOpacity={0.8}
            >
              {saving ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color="#000" />
                  <Text style={[styles.buttonText, { color: '#000' }]}>
                    SAVING...
                  </Text>
                </View>
              ) : (
                <Text style={[styles.buttonText, { color: '#000' }]}>
                  {editingDopamine ? 'UPDATE' : 'CREATE'}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* Time Picker */}
        {showStartTimePicker && (
          Platform.OS === 'ios' ? (
            <Modal
              visible={showStartTimePicker}
              transparent={true}
              animationType="slide"
            >
              <View style={styles.pickerModal}>
                <View style={[styles.pickerContainer, { 
                  backgroundColor: '#1a1a1a',
                  borderColor: currentBackground.accentColor 
                }]}>
                  <View style={styles.pickerHeader}>
                    <TouchableOpacity onPress={() => setShowStartTimePicker(false)}>
                      <Text style={[styles.pickerButton, { color: currentBackground.accentColor }]}>
                        Done
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <DateTimePicker
                    value={tempTime}
                    mode="time"
                    display="spinner"
                    onChange={handleStartTimeChange}
                    textColor={currentBackground.accentColor}
                    style={styles.picker}
                  />
                </View>
              </View>
            </Modal>
          ) : (
            <DateTimePicker
              value={tempTime}
              mode="time"
              display="default"
              onChange={(event, date) => {
                setShowStartTimePicker(false);
                handleStartTimeChange(event, date);
              }}
            />
          )
        )}
      </DynamicBackgroundWrapper>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 20,
    paddingTop: 60,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 1,
  },
  closeButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeX: {
    fontSize: 36,
    fontWeight: '300',
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 20,
    marginBottom: 10,
    letterSpacing: 1,
  },
  categoriesContainer: {
    gap: 12,
    paddingBottom: 4,
  },
  categoryCard: {
    width: 120,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    gap: 8,
  },
  categoryIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryName: {
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  timeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
  },
  timeText: {
    fontSize: 16,
    fontWeight: '600',
  },
  daysContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayLetter: {
    fontSize: 16,
    fontWeight: '600',
  },
  conditionTypeContainer: {
    gap: 8,
  },
  conditionTypeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 2,
    gap: 10,
  },
  conditionTypeName: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  conditionDetails: {
    marginTop: 16,
    padding: 16,
    backgroundColor: 'rgba(0,0,0,0.2)',
    borderRadius: 12,
  },
  conditionLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
  },
  noRoutinesText: {
    fontSize: 12,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 12,
  },
  routineCheckbox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    gap: 10,
    marginBottom: 8,
  },
  routineName: {
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    borderWidth: 2,
  },
  numberInput: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    borderWidth: 2,
    textAlign: 'center',
  },
  deadlineRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  hourInput: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    borderWidth: 2,
    textAlign: 'center',
  },
  periodButton: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 2,
  },
  periodText: {
    fontSize: 16,
    fontWeight: '700',
  },
  activeContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 12,
    padding: 16,
    marginTop: 20,
    borderWidth: 2,
  },
  activeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  activeText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 30,
  },
  button: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 2,
  },
  cancelButton: {
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  saveButton: {
    // Styles applied inline
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  pickerModal: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  pickerContainer: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 2,
    borderBottomWidth: 0,
    paddingBottom: 20,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.1)',
  },
  pickerButton: {
    fontSize: 17,
    fontWeight: '600',
  },
  picker: {
    backgroundColor: 'transparent',
  },
});