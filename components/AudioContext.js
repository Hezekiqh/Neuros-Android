import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Audio } from 'expo-av';
import AsyncStorage from '@react-native-async-storage/async-storage';

const AudioContext = createContext();

export const AudioProvider = ({ children }) => {
  const [isMuted, setIsMuted] = useState(false);
  const [isPaused, setIsPaused] = useState(false); // NEW: Track if music is paused forever
  const [isPlaying, setIsPlaying] = useState(false);
  const soundRef = useRef(null);
  const isInitializedRef = useRef(false);

  // Initialize audio when component mounts
  useEffect(() => {
    const initializeAudio = async () => {
      if (isInitializedRef.current) return;
      isInitializedRef.current = true;

      try {
        // Set audio mode
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          staysActiveInBackground: true,
          playsInSilentModeIOS: true,
          shouldDuckAndroid: true,
          playThroughEarpieceAndroid: false,
        });

        // Load muted preference
        const savedMutedState = await AsyncStorage.getItem('audioMuted');
        if (savedMutedState !== null) {
          setIsMuted(JSON.parse(savedMutedState));
        }

        // Load paused preference - default to true (paused/stopped)
        const savedPausedState = await AsyncStorage.getItem('audioPaused');
        if (savedPausedState !== null) {
          setIsPaused(JSON.parse(savedPausedState));
        } else {
          // Default to paused (music stopped) on first launch
          setIsPaused(true);
          await AsyncStorage.setItem('audioPaused', JSON.stringify(true));
        }

        // Start playing music only if explicitly enabled (not muted and not paused)
        const isMutedValue = JSON.parse(savedMutedState ?? 'false');
        const isPausedValue = JSON.parse(savedPausedState ?? 'true'); // Default to true
        
        if (!isMutedValue && !isPausedValue) {
          await playBackgroundMusic();
        }
      } catch (error) {
        console.error('Error initializing audio:', error);
      }
    };

    initializeAudio();

    return () => {
      // Cleanup
      if (soundRef.current) {
        soundRef.current.unloadAsync();
      }
    };
  }, []);

  const playBackgroundMusic = async () => {
    try {
      if (soundRef.current) {
        // If sound already loaded, just play it
        const status = await soundRef.current.getStatusAsync();
        if (status.isLoaded) {
          if (!status.isPlaying) {
            await soundRef.current.playAsync();
            setIsPlaying(true);
          }
          return;
        }
      }

      // Load the audio file using require
      const { sound } = await Audio.Sound.createAsync(
        require('../assets/music/BlueSky/I Will Wait For You .mp3'),
        {
          shouldPlay: true,
          isLooping: true,
          volume: 0.5,
        }
      );

      soundRef.current = sound;
      setIsPlaying(true);

      // Listen for sound finishing to restart it
      sound.setOnPlaybackStatusUpdate(async (status) => {
        if (status.didJustFinish && !status.isLooping) {
          await sound.replayAsync();
        }
      });
    } catch (error) {
      console.error('Error playing background music:', error);
    }
  };

  const toggleMute = async () => {
    try {
      const newMutedState = !isMuted;
      setIsMuted(newMutedState);
      await AsyncStorage.setItem('audioMuted', JSON.stringify(newMutedState));

      if (newMutedState) {
        // Mute - pause the sound
        if (soundRef.current) {
          await soundRef.current.pauseAsync();
          setIsPlaying(false);
        }
      } else {
        // Unmute - play the sound only if not paused forever
        if (!isPaused) {
          if (soundRef.current) {
            const status = await soundRef.current.getStatusAsync();
            if (status.isLoaded) {
              await soundRef.current.playAsync();
              setIsPlaying(true);
            }
          } else {
            // If sound wasn't created yet, create and play it
            await playBackgroundMusic();
          }
        }
      }
    } catch (error) {
      console.error('Error toggling mute:', error);
    }
  };

  // NEW: Toggle persistent pause state
  const togglePause = async () => {
    try {
      const newPausedState = !isPaused;
      setIsPaused(newPausedState);
      await AsyncStorage.setItem('audioPaused', JSON.stringify(newPausedState));

      if (newPausedState) {
        // Pause forever - stop the sound if it's loaded
        if (soundRef.current) {
          try {
            const status = await soundRef.current.getStatusAsync();
            if (status.isLoaded && status.isPlaying) {
              await soundRef.current.pauseAsync();
              setIsPlaying(false);
            }
          } catch (soundError) {
          }
        }
      } else {
        // Unpause - play the sound only if not muted
        if (!isMuted) {
          if (soundRef.current) {
            try {
              const status = await soundRef.current.getStatusAsync();
              if (status.isLoaded) {
                await soundRef.current.playAsync();
                setIsPlaying(true);
              } else {
                // Sound exists but not loaded, create and play it
                await playBackgroundMusic();
              }
            } catch (soundError) {
              // Sound wasn't created or loaded yet, create and play it
              await playBackgroundMusic();
            }
          } else {
            // If sound wasn't created yet, create and play it
            await playBackgroundMusic();
          }
        }
      }
    } catch (error) {
      console.error('Error toggling pause:', error);
    }
  };

  const value = {
    isMuted,
    isPaused,
    isPlaying,
    toggleMute,
    togglePause,
    playBackgroundMusic,
  };

  return (
    <AudioContext.Provider value={value}>
      {children}
    </AudioContext.Provider>
  );
};

export const useAudio = () => {
  const context = useContext(AudioContext);
  if (!context) {
    throw new Error('useAudio must be used within an AudioProvider');
  }
  return context;
};
