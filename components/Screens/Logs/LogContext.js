import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const LogContext = createContext();

export const LogProvider = ({ children }) => {
  const [entries, setEntries] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadEntries();
  }, []);

  const loadEntries = async () => {
    try {
      setIsLoading(true);
      const storedEntries = await AsyncStorage.getItem('logEntries');
      if (storedEntries) {
        const parsedEntries = JSON.parse(storedEntries);
        setEntries(parsedEntries);
      }
    } catch (error) {
      console.error('Error loading entries:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const addEntry = async (entryData) => {
    try {
      const now = new Date();
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const displayHours = hours % 12 || 12;
      const displayMinutes = minutes.toString().padStart(2, '0');
      const timeString = `${displayHours}:${displayMinutes} ${ampm}`;

      const newEntry = {
        id: Date.now(),
        date: now.toISOString().split('T')[0],
        time: timeString,
        title: entryData.title || '',
        attribute: entryData.attribute || 'none',
        action: entryData.action,
        feeling: entryData.feeling || '',
        condition: entryData.condition || '',
        timestamp: now.toISOString()
      };

      const updatedEntries = [newEntry, ...entries];
      setEntries(updatedEntries);
      await AsyncStorage.setItem('logEntries', JSON.stringify(updatedEntries));

      return { success: true, entry: newEntry };
    } catch (error) {
      console.error('Error adding entry:', error);
      return { success: false, error };
    }
  };

  const getEntriesByAttribute = (attributeId) => {
    if (attributeId === 'all') return entries;
    return entries.filter(entry => entry.attribute === attributeId);
  };

  const getRecentEntries = (count = 5) => {
    return entries.slice(0, count);
  };

  const getTotalEntryCount = () => entries.length;

  const value = {
    entries,
    isLoading,
    addEntry,
    loadEntries,
    getEntriesByAttribute,
    getRecentEntries,
    getTotalEntryCount
  };

  return (
    <LogContext.Provider value={value}>
      {children}
    </LogContext.Provider>
  );
};

export const useLog = () => {
  const context = useContext(LogContext);
  if (!context) {
    throw new Error('useLog must be used within a LogProvider');
  }
  return context;
};