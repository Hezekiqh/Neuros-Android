import { NativeModules, Platform } from 'react-native';

interface WidgetRoutine {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  isCompleted: boolean;
  type: string;
  location: string;
  tasks?: string[];
  completionCount?: number;
  maxCompletions?: number;
}

interface WidgetStats {
  totalXP: number;
  currentStreak: number;
  completedToday: number;
  totalToday: number;
}

interface WidgetData {
  routines: WidgetRoutine[];
  stats: WidgetStats;
  lastUpdate: string;
}

const { WidgetDataManager } = NativeModules;

export class WidgetDataBridge {
  static async updateWidgetData(data: WidgetData): Promise<void> {
    if (Platform.OS !== 'ios') {
      return;
    }

    try {
      if (WidgetDataManager) {
        await WidgetDataManager.updateSharedData(JSON.stringify(data));
      } else {
        console.warn('⚠️ WidgetDataManager not available');
      }
    } catch (error) {
      console.error('❌ Failed to update widget data:', error);
    }
  }

  static async refreshWidget(): Promise<void> {
    if (Platform.OS !== 'ios') {
      return;
    }

    try {
      if (WidgetDataManager) {
        await WidgetDataManager.reloadAllTimelines();
      }
    } catch (error) {
      console.error('❌ Failed to refresh widget:', error);
    }
  }
}

export type { WidgetData, WidgetRoutine, WidgetStats };
