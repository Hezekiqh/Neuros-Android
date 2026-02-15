/**
 * RoutineAnalyticsView.js
 * 
 * Consolidated view for routine analytics.
 * Displays overview stats and insights.
 */

import React from 'react';
import { View, StyleSheet } from 'react-native';
import EnhancedRoutineStatsCard from '../Attributes/components/EnhancedRoutineStatsCard';
import { useBackground } from '../../BackgroundContext';

export default function RoutineAnalyticsView({ userId, neonColor }) {
  const { currentBackground } = useBackground();

  return (
    <View style={styles.container}>
      <EnhancedRoutineStatsCard
        userId={userId}
        currentBackground={currentBackground}
        showAllRoutines={true}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
