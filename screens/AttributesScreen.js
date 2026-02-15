import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import ViewPager from 'react-native-pager-view';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CardSelectionModal from './CardSelectionModal'; // Import the modal

// Import child components
import ActionsView from './components/ActionsView';
import RoutinesView from './components/RoutinesView';
import DopamineScheduleView from './components/DopamineScheduleView';
import AddRoutineModal from './components/AddRoutineModal';
import AddDopamineModal from './components/AddDopamineModal';
import { useBackground } from '../../contexts/BackgroundContext';
import { useUser } from '../../contexts/UserContext';

const AttributesScreen = () => {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showCardSelectionModal, setShowCardSelectionModal] = useState(false);
  const [cardChoices, setCardChoices] = useState([]);

  const { userId } = useUser();
  const { currentBackground } = useBackground();
  const insets = useSafeAreaInsets();

  // --- TEMP: Level Up Handler ---
  const handleLevelUp = async () => {
    // In a real scenario, you'd fetch these from a server
    const mockCards = [
      { id: 'card1', name: 'Phoenix Fire', rarity: 5, image_url: 'https://via.placeholder.com/110x157.png/ff0000/000000?text=RARE' },
      { id: 'card2', name: 'Forest Spirit', rarity: 4, image_url: 'https://via.placeholder.com/110x157.png/00ff00/000000?text=UNCOMMON' },
      { id: 'card3', name: 'Water Serpent', rarity: 3, image_url: 'https://via.placeholder.com/110x157.png/0000ff/ffffff?text=COMMON' },
    ];
    setCardChoices(mockCards);
    setShowCardSelectionModal(true);
  };

  const handleKeepCard = () => {
    setShowCardSelectionModal(false);
    // Logic to add the selected card to the user's inventory would go here
  };

  const handleReroll = () => {
    // Fetch new cards and update state
    const mockCards = [
        { id: 'card4', name: 'Wind Glider', rarity: 4, image_url: 'https://via.placeholder.com/110x157.png/87ceeb/000000?text=UNCOMMON' },
        { id: 'card5', name: 'Earth Golem', rarity: 5, image_url: 'https://via.placeholder.com/110x157.png/saddlebrown/ffffff?text=RARE' },
        { id: 'card6', name: 'Shadow Sneak', rarity: 3, image_url: 'https://via.placeholder.com/110x157.png/808080/ffffff?text=COMMON' },
      ];
    setCardChoices(mockCards);
  };


  // Load all necessary data
  useEffect(() => {
    // Mock profile data
    const mockProfile = {
      id: 'user1',
      name: 'John Doe',
      level: 5,
      experience: 1200,
      routines: [],
      dopamineSchedules: [],
    };
    setProfile(mockProfile);
    setLoading(false);
  }, []);

  if (loading) {
    return null; // Or a loading spinner
  }

  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <ViewPager style={{ flex: 1 }} initialPage={0}>
        <ScrollView>
          <ActionsView
            profile={profile}
            onLevelUp={handleLevelUp} // Pass the handler down
          />
        </ScrollView>
      </ViewPager>

      <AddRoutineModal
        visible={addRoutineModalVisible}
        onClose={() => setAddRoutineModalVisible(false)}
        onRoutineAdded={loadRoutines}
        userId={userId}
      />

      <AddDopamineModal
        visible={addDopamineModalVisible}
        onClose={() => setAddDopamineModalVisible(false)}
        onDopamineAdded={loadDopamineSchedules}
        userId={userId}
      />

      <CardSelectionModal
        visible={showCardSelectionModal}
        cardChoices={cardChoices}
        onKeep={handleKeepCard}
        onReroll={handleReroll}
        onBuyReroll={() => Alert.alert("Purchase", "In-app purchases not yet implemented.")}
        currentBackground={currentBackground}
        rerollsRemaining={2} // Mock data
      />

    </View>
  );
};

export default AttributesScreen;