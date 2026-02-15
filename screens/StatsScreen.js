
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, FlatList, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { useUser } from '../components/UserContext';
import { supabase } from '../components/Superbase/supabaseClient';

// Vibrant icons for top 3, then a lightning bolt for others
const rankIcon = (rank) => {
  if (rank === 0) {
    return (
      <View style={[styles.rankIconWrap, { backgroundColor: '#ffd700', shadowColor: '#ffd700' }]}> 
        <FontAwesome5 name="crown" size={22} color="#0a0e27" />
      </View>
    );
  }
  if (rank === 1) {
    return (
      <View style={[styles.rankIconWrap, { backgroundColor: '#c0c0c0', shadowColor: '#c0c0c0' }]}> 
        <FontAwesome5 name="medal" size={20} color="#0a0e27" />
      </View>
    );
  }
  if (rank === 2) {
    return (
      <View style={[styles.rankIconWrap, { backgroundColor: '#cd7f32', shadowColor: '#cd7f32' }]}> 
        <FontAwesome5 name="award" size={18} color="#0a0e27" />
      </View>
    );
  }
  // Lightning bolt for all others
  return (
    <View style={[styles.rankIconWrap, { backgroundColor: '#00d9ff', shadowColor: '#00d9ff' }]}> 
      <Ionicons name="flash" size={18} color="#0a0e27" />
    </View>
  );
};


export default function StatsScreen() {
  const { user } = useUser ? useUser() : { user: null };
  const flatListRef = useRef(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userIndex, setUserIndex] = useState(0);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      setLoading(true);
      try {
        // Get top 20 users by card_score
        const { data: leaderboardData, error } = await supabase
          .from('profiles')
          .select('id, username, card_score')
          .order('card_score', { ascending: false })
          .limit(20);

        if (error) throw error;

        let lb = (leaderboardData || []).map((u, idx) => ({
          id: u.id,
          name: u.username || 'Anonymous',
          score: u.card_score || 0,
          rank: idx + 1,
          isUser: user && (u.id === user.id)
        }));

        let idx = lb.findIndex((entry) => entry.isUser);
        let userRow = null;
        if (user) {
          // Always fetch user's actual rank and info
          const { data: userProfile, error: userError } = await supabase
            .from('profiles')
            .select('card_score, username')
            .eq('id', user.id)
            .single();
          if (userError) throw userError;
          const { count: betterPlayers, error: countError } = await supabase
            .from('profiles')
            .select('*', { count: 'exact', head: true })
            .gt('card_score', userProfile?.card_score || 0);
          if (countError) throw countError;
          const userRank = (betterPlayers || 0) + 1;
          userRow = {
            id: user.id,
            name: userProfile?.username || 'You',
            score: userProfile?.card_score || 0,
            rank: userRank,
            isUser: true
          };
          // If not in top 20, append a separator and the user's row
          if (idx === -1) {
            lb = [
              ...lb,
              { id: 'separator', separator: true },
              userRow
            ];
            idx = lb.length - 1;
          } else {
            // If in top 20, update the row to ensure isUser is true
            lb = lb.map((entry) =>
              entry.id === user.id ? { ...entry, isUser: true } : entry
            );
          }
        }
        setLeaderboard(lb);
        setUserIndex(idx >= 0 ? idx : 0);
      } catch (e) {
        console.error('Leaderboard error:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchLeaderboard();
  }, [user]);

  useEffect(() => {
    if (flatListRef.current && userIndex >= 0 && leaderboard.length > 0) {
      flatListRef.current.scrollToIndex({ index: userIndex, animated: true, viewPosition: 0.5 });
    }
  }, [userIndex, leaderboard]);

  const renderItem = ({ item, index }) => {
    if (item.separator) {
      return (
        <View style={{ alignItems: 'center', marginVertical: 8 }}>
          <Text style={{ color: '#888', fontSize: 13 }}>...</Text>
        </View>
      );
    }
    return (
      <View style={[styles.card, item.isUser && styles.userCard]}>        
        {rankIcon(item.rank - 1)}
        <View style={styles.info}>
          <Text style={[styles.name, item.isUser && styles.userName]}>{item.name}</Text>
          <Text style={styles.score}>{item.score} pts</Text>
        </View>
        {item.isUser && <Text style={styles.youBadge}>YOU</Text>}
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#00d9ff" />
        <Text style={{ color: '#00d9ff', marginTop: 10 }}>Loading Leaderboard...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Leaderboard</Text>
      <FlatList
        ref={flatListRef}
        data={leaderboard}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        getItemLayout={(_data, index) => (
          { length: 70, offset: 70 * index, index }
        )}
        initialScrollIndex={userIndex > 0 ? userIndex : 0}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0e27',
    paddingTop: 40,
  },
  title: {
    color: '#fff',
    fontSize: 28,
    fontWeight: 'bold',
    alignSelf: 'center',
    marginBottom: 20,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 40,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#181c3a',
    borderRadius: 16,
    marginBottom: 14,
    padding: 16,
    elevation: 2,
  },
  userCard: {
    borderWidth: 2,
    borderColor: '#00d9ff',
    backgroundColor: '#112244',
  },
  rankIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 18,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 4,
  },
  info: {
    flex: 1,
  },
  name: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  userName: {
    color: '#00d9ff',
    fontWeight: 'bold',
  },
  score: {
    color: '#aaa',
    fontSize: 15,
    marginTop: 2,
  },
  youBadge: {
    backgroundColor: '#00d9ff',
    color: '#fff',
    fontWeight: 'bold',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 2,
    marginLeft: 10,
    fontSize: 13,
    overflow: 'hidden',
  },
});
