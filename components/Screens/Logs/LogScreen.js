import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity } from 'react-native';
import { useBackground } from '../../BackgroundContext';
import DynamicBackgroundWrapper from '../../DynamicBackgroundWrapper';
import { useLog } from './LogContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

export default function LogScreen() {
  const { currentBackground } = useBackground();
  const [view, setView] = useState('main');
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [entryTitle, setEntryTitle] = useState('');
  const [entryText, setEntryText] = useState('');
  const [selectedAttribute, setSelectedAttribute] = useState('none');
  const [feelingText, setFeelingText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [userAttributes, setUserAttributes] = useState([]);

  const { 
    entries, 
    addEntry, 
    getTotalEntryCount,
    getRecentEntries 
  } = useLog();

  const defaultAttributes = [
    { name: 'ALL ENTRIES', id: 'all' },
    { name: 'REGULAR LOGS', id: 'none' }
  ];

  useEffect(() => {
    loadUserAttributes();
  }, []);

  const loadUserAttributes = async () => {
    try {
      const savedAttributes = await AsyncStorage.getItem('userAttributes');
      if (savedAttributes) {
        const parsed = JSON.parse(savedAttributes);
        if (parsed.selected && parsed.selected.length > 0) {
          setUserAttributes(parsed.selected);
        }
      }
    } catch (error) {
      console.error('Error loading user attributes:', error);
    }
  };

  const getFilterOptions = () => {
    return [
      ...defaultAttributes,
      ...userAttributes.map(attr => ({
        name: attr.name.toUpperCase(),
        id: attr.id
      }))
    ];
  };

  const getAttributeName = (attributeId) => {
    if (attributeId === 'none') return 'REGULAR LOG';
    const userAttr = userAttributes.find(a => a.id === attributeId);
    return userAttr ? userAttr.name.toUpperCase() : attributeId.toUpperCase();
  };

  const handleSubmitEntry = async () => {
    if (!entryText.trim()) return;

    await addEntry({
      title: entryTitle.trim(),
      attribute: selectedAttribute,
      action: entryText,
      feeling: feelingText
    });

    setEntryTitle('');
    setEntryText('');
    setFeelingText('');
    setSelectedAttribute('none');
    setView('main');
  };

  const filteredEntries = entries.filter(entry => {
    const matchesFilter = selectedFilter === 'all' || entry.attribute === selectedFilter;
    const matchesSearch = searchQuery === '' || 
      (entry.title && entry.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
      entry.action.toLowerCase().includes(searchQuery.toLowerCase()) || 
      (entry.feeling && entry.feeling.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesFilter && matchesSearch;
  });

  const formatTime = (entry) => {
    if (entry.time) {
      if (entry.time.includes('AM') || entry.time.includes('PM')) {
        return entry.time;
      }
      const [hours, minutes] = entry.time.split(':');
      const hour = parseInt(hours);
      const ampm = hour >= 12 ? 'PM' : 'AM';
      const displayHour = hour % 12 || 12;
      return `${displayHour}:${minutes} ${ampm}`;
    }
    return '';
  };

  // Detect light themes for better contrast
  const isLightTheme = currentBackground?.id === 'pastel' || currentBackground?.id === 'minimalWhite';
  const placeholderColor = isLightTheme ? '#555555' : (currentBackground?.accentColor + '30');
  const labelColor = isLightTheme ? '#444444' : (currentBackground?.accentColor + '80');

  return (
    <DynamicBackgroundWrapper>
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={styles.container}>
          <Text style={[styles.title, { color: currentBackground.accentColor }]}>
            {view === 'main' ? 'LOG BOOK' : view === 'entry' ? 'NEW ENTRY' : 'ENTRY LOG'}
          </Text>

          {view === 'main' && (
            <>
              <TouchableOpacity 
                style={[
                  styles.primaryButton,
                  { 
                    backgroundColor: currentBackground.accentColor + '30',
                    borderColor: currentBackground.accentColor
                  }
                ]} 
                onPress={() => setView('entry')}
              >
                <Text style={[styles.primaryText, { color: currentBackground.accentColor }]}>
                  + NEW ENTRY
                </Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[
                  styles.primaryButton,
                  { 
                    backgroundColor: currentBackground.accentColor + '20',
                    borderColor: currentBackground.accentColor + '80'
                  }
                ]} 
                onPress={() => setView('log')}
              >
                <Text style={[styles.primaryText, { color: currentBackground.accentColor }]}>
                  VIEW LOG
                </Text>
              </TouchableOpacity>

              <View style={[styles.statCard, { borderColor: currentBackground.accentColor + '60' }]}>
                <View style={styles.statContent}>
                  <Text style={[styles.statLabel, { color: currentBackground.accentColor + '80' }]}>
                    TOTAL ENTRIES
                  </Text>
                  <View style={styles.statNumberContainer}>
                    <Text style={[styles.statValue, { color: currentBackground.accentColor }]}>
                      {getTotalEntryCount()}
                    </Text>
                    <View style={[styles.statGlow, { backgroundColor: currentBackground.accentColor }]} />
                  </View>
                  <View style={[styles.statUnderline, { backgroundColor: currentBackground.accentColor + '40' }]} />
                  <Text style={[styles.statSubtext, { color: currentBackground.accentColor + '60' }]}>
                    LOGGED ACTIVITIES
                  </Text>
                </View>
              </View>

              {entries.length > 0 && (
                <View style={[styles.recentCard, { borderColor: currentBackground.accentColor + '60' }]}>
                  <Text style={[styles.recentTitle, { color: currentBackground.accentColor + '80' }]}>
                    RECENT ACTIVITY
                  </Text>
                  {getRecentEntries(3).map(entry => (
                    <View key={entry.id} style={styles.recentItem}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                        {entry.attribute !== 'none' && userAttributes.find(a => a.id === entry.attribute) && (
                          <Text style={{ marginRight: 6, fontSize: 14 }}>
                            {userAttributes.find(a => a.id === entry.attribute)?.icon}
                          </Text>
                        )}
                        <Text style={[styles.recentAttribute, { color: currentBackground.accentColor }]}>
                          {entry.title || getAttributeName(entry.attribute)}
                        </Text>
                      </View>
                      <Text style={[styles.recentDate, { color: currentBackground.accentColor + '60' }]}>
                        {entry.date}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </>
          )}

          {view === 'entry' && (
            <>
              <Text style={[styles.label, { color: labelColor }]}>
                TITLE (OPTIONAL)
              </Text>
              <TextInput 
                value={entryTitle} 
                onChangeText={setEntryTitle} 
                placeholder="Give your entry a title..." 
                placeholderTextColor={placeholderColor} 
                style={[
                  styles.titleInput,
                  { 
                    color: currentBackground.accentColor,
                    borderColor: currentBackground.accentColor + '40'
                  }
                ]} 
                maxLength={100}
              />

              <Text style={[styles.label, { color: labelColor }]}>
                ATTRIBUTE (OPTIONAL)
              </Text>
              <View style={styles.selectRow}>
                <TouchableOpacity 
                  onPress={() => setSelectedAttribute('none')} 
                  style={[
                    styles.filterButton,
                    { 
                      backgroundColor: selectedAttribute === 'none' 
                        ? currentBackground.accentColor + '30'
                        : 'rgba(0,30,60,0.5)',
                      borderColor: selectedAttribute === 'none'
                        ? currentBackground.accentColor
                        : currentBackground.accentColor + '40'
                    }
                  ]}
                >
                  <Text style={[styles.filterText, { color: currentBackground.accentColor }]}>NONE</Text>
                </TouchableOpacity>
                {userAttributes.map(attr => (
                  <TouchableOpacity 
                    key={attr.id} 
                    onPress={() => setSelectedAttribute(attr.id)} 
                    style={[
                      styles.filterButton,
                      { 
                        backgroundColor: selectedAttribute === attr.id 
                          ? currentBackground.accentColor + '30'
                          : 'rgba(0,30,60,0.5)',
                        borderColor: selectedAttribute === attr.id
                          ? currentBackground.accentColor
                          : currentBackground.accentColor + '40'
                      }
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={{ marginRight: 4 }}>{attr.icon}</Text>
                      <Text style={[styles.filterText, { color: currentBackground.accentColor }]}>
                        {attr.name.toUpperCase()}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.label, { color: labelColor }]}>
                WHAT DID YOU DO?
              </Text>
              <TextInput 
                value={entryText} 
                onChangeText={setEntryText} 
                placeholder="Describe your action..." 
                placeholderTextColor={placeholderColor} 
                style={[
                  styles.textarea,
                  { 
                    color: currentBackground.accentColor,
                    borderColor: currentBackground.accentColor + '40'
                  }
                ]} 
                multiline 
              />

              <Text style={[styles.label, { color: labelColor }]}>
                HOW DO YOU FEEL?
              </Text>
              <TextInput 
                value={feelingText} 
                onChangeText={setFeelingText} 
                placeholder="Describe your feelings..." 
                placeholderTextColor={placeholderColor} 
                style={[
                  styles.textarea,
                  { 
                    color: currentBackground.accentColor,
                    borderColor: currentBackground.accentColor + '40'
                  }
                ]} 
                multiline 
              />

              <TouchableOpacity 
                style={[
                  styles.primaryButton,
                  !entryText.trim() ? styles.disabled : null,
                  { 
                    backgroundColor: currentBackground.accentColor + '30',
                    borderColor: currentBackground.accentColor
                  }
                ]} 
                onPress={handleSubmitEntry} 
                disabled={!entryText.trim()}
              >
                <Text style={[styles.primaryText, { color: currentBackground.accentColor }]}>
                  SUBMIT ENTRY
                </Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                style={[styles.primaryButton, styles.danger]} 
                onPress={() => { 
                  setEntryTitle('');
                  setEntryText(''); 
                  setFeelingText(''); 
                  setSelectedAttribute('none'); 
                  setView('main'); 
                }}
              >
                <Text style={styles.primaryText}>CANCEL</Text>
              </TouchableOpacity>
            </>
          )}

          {view === 'log' && (
            <>
              <TextInput 
                value={searchQuery} 
                onChangeText={setSearchQuery} 
                placeholder="Search entries..." 
                placeholderTextColor={placeholderColor} 
                style={[
                  styles.search,
                  { 
                    color: currentBackground.accentColor,
                    borderColor: currentBackground.accentColor + '40',
                    backgroundColor: isLightTheme ? 'rgba(0,0,0,0.05)' : 'rgba(0,30,60,0.5)'
                  }
                ]} 
              />

              <ScrollView 
                horizontal 
                style={styles.filterScroll} 
                contentContainerStyle={{ paddingHorizontal: 8 }} 
                showsHorizontalScrollIndicator={false}
              >
                {getFilterOptions().map(attr => (
                  <TouchableOpacity 
                    key={attr.id} 
                    onPress={() => setSelectedFilter(attr.id)} 
                    style={[
                      styles.filterChip,
                      { 
                        backgroundColor: selectedFilter === attr.id 
                          ? currentBackground.accentColor + '30'
                          : 'rgba(0,30,60,0.5)',
                        borderColor: selectedFilter === attr.id
                          ? currentBackground.accentColor
                          : currentBackground.accentColor + '40'
                      }
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      {attr.id !== 'all' && attr.id !== 'none' && userAttributes.find(a => a.id === attr.id) && (
                        <Text style={{ marginRight: 4, fontSize: 12 }}>
                          {userAttributes.find(a => a.id === attr.id)?.icon}
                        </Text>
                      )}
                      <Text style={[styles.filterText, { color: currentBackground.accentColor }]}>
                        {attr.name}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {filteredEntries.length === 0 ? (
                <View style={styles.empty}>
                  <Text style={[styles.emptyText, { color: currentBackground.accentColor + '60' }]}>
                    No entries found
                  </Text>
                </View>
              ) : (
                <View style={styles.entriesList}>
                  {filteredEntries.map((item) => (
                    <View key={String(item.id)} style={[styles.entryCard, { borderColor: currentBackground.accentColor + '40' }]}>
                      <View style={styles.entryHeader}>
                        <Text style={[styles.entryDate, { color: currentBackground.accentColor + '80' }]}>
                          {item.date}
                        </Text>
                        <Text style={[styles.entryTime, { color: currentBackground.accentColor + '60' }]}>
                          {formatTime(item)}
                        </Text>
                      </View>
                      
                      {item.title && (
                        <Text style={[styles.entryTitle, { color: currentBackground.accentColor }]}>
                          {item.title}
                        </Text>
                      )}
                      
                      <View style={styles.tagWrap}>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          {item.attribute !== 'none' && userAttributes.find(a => a.id === item.attribute) && (
                            <Text style={{ marginRight: 6, fontSize: 14 }}>
                              {userAttributes.find(a => a.id === item.attribute)?.icon}
                            </Text>
                          )}
                          <Text style={[
                            styles.tag,
                            { 
                              backgroundColor: currentBackground.accentColor + '15',
                              color: currentBackground.accentColor,
                              borderColor: currentBackground.accentColor + '30'
                            }
                          ]}>
                            {getAttributeName(item.attribute)}
                          </Text>
                        </View>
                      </View>
                      
                      {item.condition && (
                        <View style={styles.conditionWrap}>
                          <Text style={[styles.conditionLabel, { color: currentBackground.accentColor + '60' }]}>
                            Completed: 
                          </Text>
                          <Text style={[styles.conditionText, { color: currentBackground.accentColor }]}>
                            {item.condition}
                          </Text>
                        </View>
                      )}
                      
                      <Text style={[styles.entryAction, { color: currentBackground.accentColor }]}>
                        {item.action}
                      </Text>
                      
                      {item.feeling && (
                        <Text style={[styles.entryFeeling, { color: currentBackground.accentColor + '70' }]}>
                          {item.feeling}
                        </Text>
                      )}
                    </View>
                  ))}
                </View>
              )}

              <TouchableOpacity 
                style={[
                  styles.primaryButton,
                  { 
                    backgroundColor: currentBackground.accentColor + '30',
                    borderColor: currentBackground.accentColor
                  }
                ]} 
                onPress={() => setView('main')}
              >
                <Text style={[styles.primaryText, { color: currentBackground.accentColor }]}>
                  BACK
                </Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </View>
    </DynamicBackgroundWrapper>
  );
}

const styles = StyleSheet.create({
  screen: { 
    flex: 1 
  },
  container: { 
    alignItems: 'center', 
    padding: 16, 
    paddingBottom: 60 
  },
  title: { 
    fontSize: 28, 
    fontWeight: '700', 
    marginVertical: 12 
  },
  primaryButton: { 
    width: '100%', 
    maxWidth: 720, 
    borderRadius: 8, 
    padding: 12, 
    borderWidth: 2, 
    alignItems: 'center', 
    marginTop: 8 
  },
  primaryText: { 
    fontWeight: '700' 
  },
  statCard: { 
    width: '100%', 
    maxWidth: 720, 
    backgroundColor: 'rgba(0,30,60,0.6)', 
    padding: 20, 
    borderRadius: 12, 
    borderWidth: 2, 
    marginTop: 16,
    alignItems: 'center'
  },
  statContent: {
    alignItems: 'center',
    width: '100%'
  },
  statLabel: { 
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 8
  },
  statNumberContainer: {
    position: 'relative',
    marginVertical: 12
  },
  statValue: { 
    fontSize: 48, 
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(0,217,255,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10
  },
  statGlow: {
    position: 'absolute',
    width: 100,
    height: 4,
    bottom: -10,
    left: '50%',
    marginLeft: -50,
    borderRadius: 2,
    opacity: 0.3
  },
  statUnderline: {
    width: 60,
    height: 2,
    borderRadius: 1,
    marginTop: 8,
    marginBottom: 8
  },
  statSubtext: {
    fontSize: 11,
    letterSpacing: 1,
    fontWeight: '600'
  },
  recentCard: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0,30,60,0.6)',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 16
  },
  recentTitle: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8
  },
  recentItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4
  },
  recentAttribute: {
    fontSize: 12,
    fontWeight: '600'
  },
  recentDate: {
    fontSize: 12
  },
  label: { 
    alignSelf: 'flex-start', 
    marginTop: 16, 
    marginBottom: 8, 
    maxWidth: 720, 
    width: '100%' 
  },
  titleInput: {
    width: '100%',
    maxWidth: 720,
    backgroundColor: 'rgba(0,20,40,0.8)',
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    marginTop: 8,
    fontSize: 16,
    fontWeight: '600'
  },
  selectRow: { 
    flexDirection: 'row', 
    flexWrap: 'wrap', 
    gap: 8 
  },
  filterButton: { 
    padding: 8, 
    borderRadius: 6, 
    borderWidth: 1, 
    marginRight: 8, 
    marginBottom: 8 
  },
  filterText: { 
    fontWeight: '700', 
    fontSize: 12 
  },
  textarea: { 
    width: '100%', 
    maxWidth: 720, 
    minHeight: 100, 
    backgroundColor: 'rgba(0,20,40,0.8)', 
    padding: 12, 
    borderRadius: 8, 
    borderWidth: 2, 
    marginTop: 8, 
    textAlignVertical: 'top' 
  },
  disabled: { 
    opacity: 0.6 
  },
  danger: { 
    backgroundColor: 'rgba(255,50,50,0.3)', 
    borderColor: 'rgba(255,80,80,0.6)' 
  },
  search: { 
    width: '100%', 
    maxWidth: 720, 
    padding: 8, 
    borderRadius: 8, 
    borderWidth: 1, 
    marginBottom: 12 
  },
  filterScroll: { 
    width: '100%', 
    maxWidth: 720, 
    marginBottom: 12 
  },
  filterChip: { 
    padding: 8, 
    borderRadius: 6, 
    borderWidth: 1, 
    marginRight: 8 
  },
  empty: { 
    padding: 20 
  },
  emptyText: { 
    fontSize: 14
  },
  entriesList: {
    width: '100%',
    maxWidth: 720,
  },
  entryCard: { 
    width: '100%', 
    maxWidth: 720, 
    backgroundColor: 'rgba(0,30,60,0.5)', 
    borderRadius: 8, 
    padding: 12, 
    borderWidth: 1, 
    marginBottom: 12 
  },
  entryHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between', 
    marginBottom: 8 
  },
  entryDate: { 
    fontWeight: '700' 
  },
  entryTime: { 
    fontSize: 12 
  },
  entryTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8
  },
  tagWrap: { 
    marginBottom: 8 
  },
  tag: { 
    paddingHorizontal: 8, 
    paddingVertical: 4, 
    borderRadius: 4, 
    fontSize: 12, 
    alignSelf: 'flex-start',
    borderWidth: 1
  },
  conditionWrap: {
    flexDirection: 'row',
    marginBottom: 8,
    flexWrap: 'wrap'
  },
  conditionLabel: {
    fontSize: 12,
    fontStyle: 'italic'
  },
  conditionText: {
    fontSize: 12,
    fontStyle: 'italic',
    flex: 1
  },
  entryAction: { 
    marginBottom: 8 
  },
  entryFeeling: { 
    fontStyle: 'italic' 
  }
});