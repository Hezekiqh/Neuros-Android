// cleanup_activity_types.js
import { DatabaseService } from './components/services/databaseService.js';

// These are the activity types to KEEP, based on the UI.
const ACTIVITY_TYPES_TO_KEEP = [
  'spiritual',
  'mental',
  'physical',
  'self-improvement',
  'environment',
  'finances',
  'relationships',
  'dopamine',
];

// This is the full list of types from your database csv.
const ALL_ACTIVITY_TYPES = [
    'action', 'body', 'career', 'challenge', 'creativity', 'custom', 
    'daily_log', 'dopamine', 'emotional', 'environment', 'finances', 
    'health', 'hustle', 'mental', 'milestone', 'mind', 'physical', 
    'recreation', 'reflection', 'relationships', 'rest', 'routine', 
    'school', 'self-development', 'self-improvement', 'social', 
    'spiritual', 'work'
];

// We will delete any type that is NOT in the "keep" list.
const ACTIVITY_TYPES_TO_DELETE = ALL_ACTIVITY_TYPES.filter(
  type => !ACTIVITY_TYPES_TO_KEEP.includes(type)
);

async function cleanupActivityTypes() {

  if (ACTIVITY_TYPES_TO_DELETE.length === 0) {
    return;
  }

  try {
    const { data, error } = await DatabaseService.deleteActivityTypes(ACTIVITY_TYPES_TO_DELETE);

    if (error) {
      console.error('Error deleting activity types:', error.message);
      return;
    }

    if (data) {
    }

  } catch (err) {
    console.error('An unexpected error occurred:', err);
  }
}

cleanupActivityTypes();
