import React, { useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet, Animated, Dimensions, Easing } from 'react-native';
import Svg, { Path, G } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Video } from 'expo-av';
import { useBackground } from './BackgroundContext';

const { width, height } = Dimensions.get('window');

const DynamicBackgroundWrapper = ({ children, style }) => {
  const { currentBackground } = useBackground();

  // Determine particle type and count based on background
  const getParticleConfig = () => {
    if (!currentBackground) {
      return { type: 'none', count: 0 };
    }
    const id = currentBackground.id;
    
    if (id === 'cloudscape') {
      return { type: 'cloud', count: 3 };
    } else if (id === 'hyrule' || id === 'forest') {
      return { type: 'star', count: 20 };
    } else if (id === 'waves') {
      return { type: 'wave', count: 5 };
    } else if (id === 'sakura') {
      return { type: 'petal', count: 15 };
    } else if (id === 'alpine') {
      return { type: 'snow', count: 25 };
    } else if (id === 'oasis') {
      return { type: 'shimmer', count: 12 };
    } else if (id === 'sunset') {
      return { type: 'sunray', count: 8 };
    } else if (id === 'pixel') {
      return { type: 'pixel', count: 40 }; // 5 pixels per row for continuous coverage
    } else if (id === 'space') {
      return { type: 'space', count: 30 };
    } else if (id === 'goth') {
      return { type: 'goth', count: 12 };
    } else if (id === 'spacetime') {
      return { type: 'spacetime', count: 15 };
    } else if (id === 'pastel') {
      return { type: 'none', count: 0 }; // No particles for pastel - clean look
    } else if (id === 'cyberpunk') {
      return { type: 'particle', count: 15 };
    } else if (id === 'minimal') {
      return { type: 'none', count: 0 };
    }
    
    return { type: 'particle', count: 15 }; // default
  };

  const config = getParticleConfig();
  const shouldHideParticles = currentBackground?.hideParticles || config.type === 'none';

  // Create animations based on particle type - memoized to prevent recreation
  const particleAnimations = useMemo(() => {
    return Array.from({ length: shouldHideParticles ? 0 : config.count }, (_, index) => {
      // For pixel type, distribute across 8 rows and stagger positions
      if (config.type === 'pixel') {
        const row = index % 8; // Distribute across 8 rows
        const rowHeight = height / 8;
        const yPosition = rowHeight * row + rowHeight * 0.5; // Center in each row
        
        // Stagger x positions across and beyond screen width for continuous presence
        const pixelsPerRow = Math.ceil(config.count / 8);
        const positionInRow = Math.floor(index / 8);
        const staggeredX = (positionInRow / pixelsPerRow) * width * 1.6 - width * 0.3;
        
        return {
          x: new Animated.Value(staggeredX),
          y: new Animated.Value(yPosition + (Math.random() - 0.5) * rowHeight * 0.4), // Some variance within row
          opacity: new Animated.Value(0),
          scale: new Animated.Value(1),
          rotate: new Animated.Value(0),
        };
      }
      
      // Default for other particle types
      return {
        x: new Animated.Value(-(width * 0.3) - (index * 100)), // Increased spacing for tranquil effect
        y: new Animated.Value(height * 0.2 + Math.random() * height * 0.6), // More centered vertically
        opacity: new Animated.Value(config.type === 'pixel' ? 0 : Math.random() * 0.3 + 0.4), // Start pixels invisible
        scale: new Animated.Value(1),
        rotate: new Animated.Value(0),
      };
    });
  }, [currentBackground?.id]); // Only recreate when background changes

  useEffect(() => {
    if (shouldHideParticles) return;
    
    // Animate based on particle type
    particleAnimations.forEach((particle, index) => {
      const duration = 15000 + Math.random() * 10000;
      const delay = index * 200;

      if (config.type === 'cloud') {
        // Clouds - slow horizontal drift across entire screen
        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.x, {
              toValue: width * 1.2, // Move completely off screen to the right
              duration: duration * 2, // Slower, more relaxed drift
              delay,
              useNativeDriver: true,
            }),
            // Reset to left side instantly
            Animated.timing(particle.x, {
              toValue: -width * 0.3, // Start off-screen to the left
              duration: 0,
              useNativeDriver: true,
            }),
          ])
        ).start();

        // Very gentle vertical float
        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.y, {
              toValue: 15,
              duration: duration / 2,
              useNativeDriver: true,
            }),
            Animated.timing(particle.y, {
              toValue: -15,
              duration: duration / 2,
              useNativeDriver: true,
            }),
          ])
        ).start();

      } else if (config.type === 'star') {
        // Stars - twinkling in place
        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.opacity, {
              toValue: 1,
              duration: 1000 + Math.random() * 2000,
              useNativeDriver: true,
            }),
            Animated.timing(particle.opacity, {
              toValue: 0.2,
              duration: 1000 + Math.random() * 2000,
              useNativeDriver: true,
            }),
          ])
        ).start();

        // Subtle pulse
        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.scale, {
              toValue: 1.3,
              duration: 1500 + Math.random() * 1000,
              useNativeDriver: true,
            }),
            Animated.timing(particle.scale, {
              toValue: 0.8,
              duration: 1500 + Math.random() * 1000,
              useNativeDriver: true,
            }),
          ])
        ).start();

      } else if (config.type === 'wave') {
        // Waves - undulating motion
        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.y, {
              toValue: 20,
              duration: 3000 + index * 500,
              delay: index * 1000,
              useNativeDriver: true,
            }),
            Animated.timing(particle.y, {
              toValue: -20,
              duration: 3000 + index * 500,
              useNativeDriver: true,
            }),
          ])
        ).start();

      } else if (config.type === 'petal') {
        // Petals - falling and swaying
        Animated.loop(
          Animated.sequence([
            Animated.parallel([
              Animated.timing(particle.y, {
                toValue: height * 0.5,
                duration: duration,
                delay,
                useNativeDriver: true,
              }),
              Animated.sequence([
                Animated.timing(particle.x, {
                  toValue: 30,
                  duration: duration / 4,
                  useNativeDriver: true,
                }),
                Animated.timing(particle.x, {
                  toValue: -30,
                  duration: duration / 4,
                  useNativeDriver: true,
                }),
                Animated.timing(particle.x, {
                  toValue: 30,
                  duration: duration / 4,
                  useNativeDriver: true,
                }),
                Animated.timing(particle.x, {
                  toValue: 0,
                  duration: duration / 4,
                  useNativeDriver: true,
                }),
              ]),
              Animated.sequence([
                Animated.timing(particle.rotate, {
                  toValue: 1,
                  duration: duration / 2,
                  useNativeDriver: true,
                }),
                Animated.timing(particle.rotate, {
                  toValue: 0,
                  duration: duration / 2,
                  useNativeDriver: true,
                }),
              ]),
            ]),
            Animated.timing(particle.y, {
              toValue: 0,
              duration: 0,
              useNativeDriver: true,
            }),
          ])
        ).start();

      } else if (config.type === 'snow') {
        // Snow - falling with drift
        Animated.loop(
          Animated.sequence([
            Animated.parallel([
              Animated.timing(particle.y, {
                toValue: height * 0.4,
                duration: duration / 1.5,
                delay,
                useNativeDriver: true,
              }),
              Animated.sequence([
                Animated.timing(particle.x, {
                  toValue: 20,
                  duration: duration / 6,
                  useNativeDriver: true,
                }),
                Animated.timing(particle.x, {
                  toValue: -20,
                  duration: duration / 6,
                  useNativeDriver: true,
                }),
                Animated.timing(particle.x, {
                  toValue: 0,
                  duration: duration / 6,
                  useNativeDriver: true,
                }),
              ]),
            ]),
            Animated.timing(particle.y, {
              toValue: 0,
              duration: 0,
              useNativeDriver: true,
            }),
          ])
        ).start();

      } else if (config.type === 'shimmer') {
        // Shimmer - heat wave effect
        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.y, {
              toValue: -height * 0.1,
              duration: duration / 2,
              delay,
              useNativeDriver: true,
            }),
            Animated.timing(particle.y, {
              toValue: 0,
              duration: duration / 2,
              useNativeDriver: true,
            }),
          ])
        ).start();

        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.opacity, {
              toValue: 0.8,
              duration: 2000,
              useNativeDriver: true,
            }),
            Animated.timing(particle.opacity, {
              toValue: 0.2,
              duration: 2000,
              useNativeDriver: true,
            }),
          ])
        ).start();

      } else if (config.type === 'sunray') {
        // Sun rays - radiant beams
        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.opacity, {
              toValue: 0.6,
              duration: 3000 + Math.random() * 2000,
              delay,
              useNativeDriver: true,
            }),
            Animated.timing(particle.opacity, {
              toValue: 0.1,
              duration: 3000 + Math.random() * 2000,
              useNativeDriver: true,
            }),
          ])
        ).start();

        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.scale, {
              toValue: 1.5,
              duration: 4000,
              useNativeDriver: true,
            }),
            Animated.timing(particle.scale, {
              toValue: 1,
              duration: 4000,
              useNativeDriver: true,
            }),
          ])
        ).start();

      } else if (config.type === 'pixel') {
        // Pixel Arcade - Continuous slow-moving pixels across 8 rows
        
        // Calculate row position for this particle
        const row = index % 8;
        const rowHeight = height / 8;
        const baseY = rowHeight * row + rowHeight * 0.5;
        
        // Much slower for peaceful floating
const pixelDuration = 25000 + Math.random() * 10000; // 25-35 seconds per cycle (2x faster)
        
        // Stagger the start delay to ensure continuous coverage
        // First set of pixels (one per row) starts immediately
        const pixelsPerRow = Math.ceil(config.count / 8);
        const positionInRow = Math.floor(index / 8);
        const startDelay = positionInRow * (pixelDuration / pixelsPerRow);
        
        // Continuous horizontal drift
        Animated.loop(
          Animated.sequence([
            Animated.delay(startDelay), // Staggered start for continuous presence
            
            Animated.parallel([
              // Slow drift across entire screen width
              Animated.timing(particle.x, {
                toValue: width * 1.3,
                duration: pixelDuration,
                easing: Easing.linear, // Constant speed for predictable coverage
                useNativeDriver: true,
              }),
              // Fade in quickly and stay visible
              Animated.sequence([
                Animated.timing(particle.opacity, {
                  toValue: 0.8 + Math.random() * 0.2, // 80-100% opacity
                  duration: 1500,
                  easing: Easing.in(Easing.ease),
                  useNativeDriver: true,
                }),
                Animated.delay(pixelDuration - 3000), // Stay visible almost entire time
                Animated.timing(particle.opacity, {
                  toValue: 0,
                  duration: 1500,
                  easing: Easing.out(Easing.ease),
                  useNativeDriver: true,
                }),
              ]),
            ]),
            
            // Reset position to start from left again
            Animated.parallel([
              Animated.timing(particle.x, {
                toValue: -width * 0.2,
                duration: 0,
                useNativeDriver: true,
              }),
              Animated.timing(particle.opacity, {
                toValue: 0,
                duration: 0,
                useNativeDriver: true,
              }),
            ]),
          ])
        ).start();
        
        // Very gentle vertical floating within row
        const yDrift = rowHeight * 0.25; // Drift within 25% of row height
        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.y, {
              toValue: baseY + yDrift,
              duration: 15000 + Math.random() * 5000, // 15-20 seconds
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(particle.y, {
              toValue: baseY - yDrift,
              duration: 15000 + Math.random() * 5000,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ])
        ).start();
        
        // Subtle pulsing effect
        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.scale, {
              toValue: 1.15,
              duration: 7000 + Math.random() * 3000,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
            Animated.timing(particle.scale, {
              toValue: 0.95,
              duration: 7000 + Math.random() * 3000,
              easing: Easing.inOut(Easing.ease),
              useNativeDriver: true,
            }),
          ])
        ).start();

      } else if (config.type === 'space') {
        // Space particles - drifting stars/cosmic dust
        Animated.loop(
          Animated.sequence([
            Animated.parallel([
              Animated.timing(particle.x, {
                toValue: width * 1.2,
                duration: duration * 2,
                delay,
                useNativeDriver: true,
              }),
              Animated.timing(particle.y, {
                toValue: Math.random() * height,
                duration: duration * 2,
                useNativeDriver: true,
              }),
            ]),
            Animated.parallel([
              Animated.timing(particle.x, {
                toValue: -width * 0.2,
                duration: 0,
                useNativeDriver: true,
              }),
              Animated.timing(particle.y, {
                toValue: Math.random() * height,
                duration: 0,
                useNativeDriver: true,
              }),
            ]),
          ])
        ).start();

        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.opacity, {
              toValue: 1,
              duration: 2000 + Math.random() * 1000,
              useNativeDriver: true,
            }),
            Animated.timing(particle.opacity, {
              toValue: 0.3,
              duration: 2000 + Math.random() * 1000,
              useNativeDriver: true,
            }),
          ])
        ).start();

      } else if (config.type === 'goth') {
        // Gothic rose petals - dramatic swirling
        const swirlingDuration = 20000 + Math.random() * 10000;
        
        // Circular/spiral motion
        let angle = 0;
        const radius = 50 + Math.random() * 100;
        const centerX = Math.random() * width;
        const centerY = Math.random() * height;
        
        const animateSpiral = () => {
          angle += 0.05;
          const x = centerX + Math.cos(angle) * radius;
          const y = centerY + Math.sin(angle) * radius * 1.5;
          
          Animated.parallel([
            Animated.timing(particle.x, {
              toValue: x,
              duration: 100,
              useNativeDriver: true,
            }),
            Animated.timing(particle.y, {
              toValue: y,
              duration: 100,
              useNativeDriver: true,
            }),
          ]).start(() => {
            if (angle < Math.PI * 4) {
              animateSpiral();
            } else {
              angle = 0;
              animateSpiral();
            }
          });
        };
        
        animateSpiral();

        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.opacity, {
              toValue: 0.9,
              duration: 3000,
              useNativeDriver: true,
            }),
            Animated.timing(particle.opacity, {
              toValue: 0.3,
              duration: 3000,
              useNativeDriver: true,
            }),
          ])
        ).start();

      } else if (config.type === 'spacetime') {
        // Spacetime distortion - warping particles
        const warpDuration = 15000 + Math.random() * 10000;
        
        Animated.loop(
          Animated.sequence([
            Animated.parallel([
              Animated.sequence([
                Animated.timing(particle.x, {
                  toValue: width * 0.5 + (Math.random() - 0.5) * width * 0.3,
                  duration: warpDuration / 3,
                  easing: Easing.inOut(Easing.quad),
                  useNativeDriver: true,
                }),
                Animated.timing(particle.x, {
                  toValue: Math.random() * width,
                  duration: warpDuration / 3,
                  easing: Easing.inOut(Easing.quad),
                  useNativeDriver: true,
                }),
              ]),
              Animated.sequence([
                Animated.timing(particle.y, {
                  toValue: height * 0.5 + (Math.random() - 0.5) * height * 0.3,
                  duration: warpDuration / 3,
                  easing: Easing.inOut(Easing.quad),
                  useNativeDriver: true,
                }),
                Animated.timing(particle.y, {
                  toValue: Math.random() * height,
                  duration: warpDuration / 3,
                  easing: Easing.inOut(Easing.quad),
                  useNativeDriver: true,
                }),
              ]),
              Animated.sequence([
                Animated.timing(particle.scale, {
                  toValue: 0.2,
                  duration: warpDuration / 2,
                  easing: Easing.in(Easing.quad),
                  useNativeDriver: true,
                }),
                Animated.timing(particle.scale, {
                  toValue: 1.5,
                  duration: warpDuration / 2,
                  easing: Easing.out(Easing.quad),
                  useNativeDriver: true,
                }),
              ]),
            ]),
          ])
        ).start();

      } else if (config.type === 'pastel') {
        // Instagram Aesthetic - simple smooth floating bubbles
        const floatDuration = 25000 + index * 3000; // Staggered durations (25-50+ seconds)
        const startDelay = index * 1500; // Stagger starts so bubbles are always visible
        
        const isSparkle = index % 4 === 0; // Every fourth particle is a sparkle
        
        if (isSparkle) {
          // Sparkle particles - gentle twinkling in place
          Animated.loop(
            Animated.sequence([
              Animated.timing(particle.opacity, {
                toValue: 0.7,
                duration: 3000,
                easing: Easing.inOut(Easing.quad),
                useNativeDriver: true,
              }),
              Animated.timing(particle.opacity, {
                toValue: 0.2,
                duration: 3000,
                easing: Easing.inOut(Easing.quad),
                useNativeDriver: true,
              }),
            ])
          ).start();
        } else {
          // Bubble particles - SIMPLE continuous upward float
          // Just one smooth animation: float up, reset, repeat
          Animated.loop(
            Animated.sequence([
              // Start invisible at bottom
              Animated.timing(particle.opacity, {
                toValue: 0.5,
                duration: 2000,
                delay: startDelay,
                easing: Easing.out(Easing.quad),
                useNativeDriver: true,
              }),
              // Float up smoothly (the main animation)
              Animated.timing(particle.y, {
                toValue: -height * 0.5,
                duration: floatDuration,
                easing: Easing.linear,
                useNativeDriver: true,
              }),
              // Fade out at top
              Animated.timing(particle.opacity, {
                toValue: 0,
                duration: 2000,
                easing: Easing.in(Easing.quad),
                useNativeDriver: true,
              }),
              // Reset to bottom instantly
              Animated.timing(particle.y, {
                toValue: height * 0.3,
                duration: 0,
                useNativeDriver: true,
              }),
            ])
          ).start();
        }

      } else {
        // Default cyberpunk particles - energetic movement
        Animated.loop(
          Animated.sequence([
            Animated.parallel([
              Animated.timing(particle.x, {
                toValue: width * 1.1,
                duration: duration,
                delay,
                useNativeDriver: true,
              }),
              Animated.sequence([
                Animated.timing(particle.y, {
                  toValue: Math.random() * 50 - 25,
                  duration: duration / 4,
                  useNativeDriver: true,
                }),
                Animated.timing(particle.y, {
                  toValue: Math.random() * -50 + 25,
                  duration: duration / 4,
                  useNativeDriver: true,
                }),
                Animated.timing(particle.y, {
                  toValue: 0,
                  duration: duration / 2,
                  useNativeDriver: true,
                }),
              ]),
            ]),
            Animated.timing(particle.x, {
              toValue: -width * 0.1,
              duration: 0,
              useNativeDriver: true,
            }),
          ])
        ).start();

        Animated.loop(
          Animated.sequence([
            Animated.timing(particle.opacity, {
              toValue: 1,
              duration: 1000,
              useNativeDriver: true,
            }),
            Animated.timing(particle.opacity, {
              toValue: 0.3,
              duration: 1000,
              useNativeDriver: true,
            }),
          ])
        ).start();
      }
    });

    return () => {
      particleAnimations.forEach(particle => {
        particle.x.stopAnimation();
        particle.y.stopAnimation();
        particle.opacity.stopAnimation();
        particle.scale.stopAnimation();
        particle.rotate.stopAnimation();
      });
    };
  }, [currentBackground?.id, shouldHideParticles]);

  const renderParticle = (particle, index) => {
    const baseStyle = {
      position: 'absolute',
      transform: [
        { translateX: particle.x },
        { translateY: particle.y },
        { scale: particle.scale },
        { rotate: particle.rotate.interpolate({
          inputRange: [0, 1],
          outputRange: ['0deg', '360deg'],
        })},
      ],
      opacity: particle.opacity,
    };

    if (config.type === 'cloud') {
      // Cloud shapes
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: 0,
              top: `${20 + index * 25}%`,
              width: 150 + index * 30,
              height: 60 + index * 10,
              backgroundColor: currentBackground?.particleColor || 'rgba(255,255,255,0.1)',
              borderRadius: 100,
              shadowColor: '#fff',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.3,
              shadowRadius: 20,
            },
          ]}
        />
      );
    } else if (config.type === 'star') {
      // Star shapes
      const starSize = 3 + Math.random() * 5;
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 60}%`,
              width: starSize,
              height: starSize,
              backgroundColor: currentBackground?.particleColor || '#fff',
              borderRadius: starSize / 2,
              shadowColor: currentBackground?.particleColor || '#fff',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 1,
              shadowRadius: 5,
            },
          ]}
        >
          <View style={[styles.star, { backgroundColor: currentBackground?.particleColor || '#fff' }]} />
        </Animated.View>
      );
    } else if (config.type === 'wave') {
      // Wave lines
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: 0,
              top: `${30 + index * 10}%`,
              width: '100%',
              height: 2,
              backgroundColor: currentBackground?.particleColor || 'rgba(100,200,255,0.3)',
            },
          ]}
        />
      );
    } else if (config.type === 'petal') {
      // Cherry blossom petals
      const petalSize = 10 + Math.random() * 8;
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: `${Math.random() * 100}%`,
              top: -20,
              width: petalSize,
              height: petalSize * 1.5,
              backgroundColor: currentBackground?.particleColor || '#ffb7c5',
              borderTopLeftRadius: petalSize / 2,
              borderTopRightRadius: petalSize / 2,
              borderBottomLeftRadius: petalSize / 2,
              borderBottomRightRadius: 0,
              transform: [
                ...baseStyle.transform,
                { rotate: '45deg' },
              ],
            },
          ]}
        />
      );
    } else if (config.type === 'snow') {
      // Snowflakes
      const snowSize = 3 + Math.random() * 5;
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: `${Math.random() * 100}%`,
              top: -10,
              width: snowSize,
              height: snowSize,
              backgroundColor: currentBackground?.particleColor || 'rgba(255,255,255,0.8)',
              borderRadius: snowSize / 2,
              shadowColor: '#fff',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.5,
              shadowRadius: 3,
            },
          ]}
        />
      );
    } else if (config.type === 'shimmer') {
      // Heat shimmer waves
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: `${10 + index * 8}%`,
              bottom: 0,
              width: 2,
              height: `${30 + Math.random() * 20}%`,
              backgroundColor: currentBackground?.particleColor || 'rgba(255,200,100,0.1)',
            },
          ]}
        />
      );
    } else if (config.type === 'sunray') {
      // Sun rays
      const rayLength = 200 + Math.random() * 200;
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: -50,
              top: -50,
              width: rayLength,
              height: 3,
              backgroundColor: currentBackground?.particleColor || 'rgba(255,220,100,0.3)',
              transform: [
                ...baseStyle.transform,
                { rotate: `${index * 22.5}deg` },
              ],
            },
          ]}
        />
      );
    } else if (config.type === 'pixel') {
      // Pixel arcade - ONLY SQUARES, bigger size, neon white colors
      const size = 10 + Math.random() * 8; // Bigger size range: 10-18 pixels
      
      // Array of colors: white variations (neon white theme)
      const pixelColors = ['#ffffff', '#f0f0f0', '#e8e8ff', '#fff8f0'];
      // Better color distribution - mix of cycling and randomization
      const colorIndex = Math.floor(index / 8) + (index % 8); // Ensures color variety per row
      const pixelColor = pixelColors[colorIndex % pixelColors.length];
      
      // Calculate which row this pixel belongs to
      const row = index % 8;
      const rowHeight = height / 8;
      const rowPosition = `${(row * 12.5)}%`; // Position based on 8 rows
      
      // Only render squares
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: 0, // Controlled by animation
              top: rowPosition, // Fixed row position
              width: size,
              height: size,
              backgroundColor: pixelColor,
              shadowColor: pixelColor,
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.9,
              shadowRadius: 12,
              elevation: 5,
            },
          ]}
        />
      );
    } else if (config.type === 'space') {
      // Space particles - stars and cosmic dust
      const particleSize = 2 + Math.random() * 4;
      const isGlowing = Math.random() > 0.7;
      
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              width: particleSize,
              height: particleSize,
              backgroundColor: currentBackground?.particleColor || '#ffffff',
              borderRadius: particleSize / 2,
              shadowColor: isGlowing ? (currentBackground?.particleColor || '#ffffff') : 'transparent',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: isGlowing ? 1 : 0,
              shadowRadius: isGlowing ? 10 : 0,
            },
          ]}
        />
      );
    } else if (config.type === 'goth') {
      // Gothic rose petals
      const petalSize = 12 + Math.random() * 8;
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              width: petalSize,
              height: petalSize * 1.2,
              backgroundColor: currentBackground?.particleColor || '#8b0000',
              borderRadius: petalSize / 2,
              transform: [
                ...baseStyle.transform,
                { skewY: '10deg' },
              ],
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.8,
              shadowRadius: 4,
            },
          ]}
        />
      );
    } else if (config.type === 'spacetime') {
      // Spacetime distortion particles
      const particleSize = 4 + Math.random() * 8;
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            {
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              width: particleSize,
              height: particleSize,
              borderRadius: particleSize / 2,
              borderWidth: 1,
              borderColor: currentBackground?.particleColor || '#9400d3',
              backgroundColor: 'transparent',
              shadowColor: currentBackground?.particleColor || '#9400d3',
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.8,
              shadowRadius: 10,
            },
          ]}
        />
      );
    } else if (config.type === 'pastel') {
      // Instagram aesthetic - soft bubbles and sparkles
      const isSparkle = index % 3 === 0;
      
      if (isSparkle) {
        // Four-pointed sparkle
        const sparkleSize = 8 + Math.random() * 6;
        const sparkleColors = ['#ffc2d4', '#e0bfff', '#b4d4ff', '#ffe5ec', '#ffb7c5'];
        const sparkleColor = sparkleColors[index % sparkleColors.length];
        
        return (
          <Animated.View
            key={index}
            style={[
              baseStyle,
              {
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                width: sparkleSize,
                height: sparkleSize,
              },
            ]}
          >
            {/* Vertical beam */}
            <View
              style={{
                position: 'absolute',
                left: sparkleSize / 2 - 1,
                top: 0,
                width: 2,
                height: sparkleSize,
                backgroundColor: sparkleColor,
                shadowColor: sparkleColor,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.9,
                shadowRadius: 8,
              }}
            />
            {/* Horizontal beam */}
            <View
              style={{
                position: 'absolute',
                left: 0,
                top: sparkleSize / 2 - 1,
                width: sparkleSize,
                height: 2,
                backgroundColor: sparkleColor,
                shadowColor: sparkleColor,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.9,
                shadowRadius: 8,
              }}
            />
            {/* Center dot */}
            <View
              style={{
                position: 'absolute',
                left: sparkleSize / 2 - 2,
                top: sparkleSize / 2 - 2,
                width: 4,
                height: 4,
                borderRadius: 2,
                backgroundColor: sparkleColor,
                shadowColor: sparkleColor,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 1,
                shadowRadius: 10,
              }}
            />
          </Animated.View>
        );
      } else {
        // Soft gradient bubbles
        const bubbleSize = 25 + Math.random() * 35;
        const bubbleColors = [
          ['#ffc2d4', '#ffe5ec'], // Pink gradient
          ['#e0bfff', '#f0e5ff'], // Lavender gradient
          ['#b4d4ff', '#d4e5ff'], // Blue gradient
          ['#ffe5ec', '#fff5f7'], // Light pink gradient
          ['#ffb7c5', '#ffd1dc'], // Rose gradient
        ];
        const gradientColors = bubbleColors[index % bubbleColors.length];
        
        return (
          <Animated.View
            key={index}
            style={[
              baseStyle,
              {
                left: `${Math.random() * 100}%`,
                bottom: -bubbleSize,
                width: bubbleSize,
                height: bubbleSize,
                borderRadius: bubbleSize / 2,
                overflow: 'hidden',
              },
            ]}
          >
            <LinearGradient
              colors={gradientColors}
              style={{
                width: '100%',
                height: '100%',
                borderRadius: bubbleSize / 2,
              }}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            />
            {/* Glossy highlight */}
            <View
              style={{
                position: 'absolute',
                top: bubbleSize * 0.15,
                left: bubbleSize * 0.2,
                width: bubbleSize * 0.3,
                height: bubbleSize * 0.3,
                borderRadius: (bubbleSize * 0.3) / 2,
                backgroundColor: 'rgba(255, 255, 255, 0.6)',
              }}
            />
            {/* Outer glow */}
            <View
              style={{
                position: 'absolute',
                top: -5,
                left: -5,
                right: -5,
                bottom: -5,
                borderRadius: (bubbleSize + 10) / 2,
                backgroundColor: 'transparent',
                borderWidth: 2,
                borderColor: gradientColors[0] + '40',
              }}
            />
          </Animated.View>
        );
      }
    } else {
      // Default particle (cyberpunk dots)
      const particleSize = 6 + Math.random() * 4; // Varied sizes
      return (
        <Animated.View
          key={index}
          style={[
            baseStyle,
            styles.particle,
            {
              width: particleSize,
              height: particleSize,
              borderRadius: particleSize / 2,
              backgroundColor: currentBackground?.particleColor || '#00d9ff',
              shadowColor: currentBackground?.particleColor || '#00d9ff',
            },
          ]}
        />
      );
    }
  };

  return (
    <View style={[styles.container, style]}>
      {/* Video background or gradient background */}
      {currentBackground?.type === 'video' && currentBackground?.videoUrl ? (
        <Video
          source={{ uri: currentBackground.videoUrl }}
          style={styles.videoBackground}
          resizeMode="cover"
          shouldPlay
          isLooping
          isMuted
          rate={1.0}
        />
      ) : (
        <LinearGradient
          colors={
            Array.isArray(currentBackground?.colors) && currentBackground.colors.length >= 2
              ? currentBackground.colors 
              : ['#000', '#0a192f']
          }
          style={styles.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        />
      )}


      {/* Grid pattern overlay */}
      {!currentBackground?.hideGrid && (
        <View style={styles.gridOverlay} pointerEvents="none">
          {Array.from({ length: 20 }, (_, i) => (
            <View 
              key={`h-${i}`} 
              style={[
                styles.gridLineHorizontal, 
                { 
                  top: `${i * 5}%`,
                  backgroundColor: currentBackground?.gridColor || 'rgba(0,180,255,0.03)'
                }
              ]} 
            />
          ))}
          {Array.from({ length: 20 }, (_, i) => (
            <View 
              key={`v-${i}`} 
              style={[
                styles.gridLineVertical, 
                { 
                  left: `${i * 5}%`,
                  backgroundColor: currentBackground?.gridColor || 'rgba(0,180,255,0.03)'
                }
              ]} 
            />
          ))}
        </View>
      )}

      {/* Custom animated particles */}
      {!shouldHideParticles && (
        <View style={styles.particlesContainer} pointerEvents="none">
          {particleAnimations.map((particle, index) => renderParticle(particle, index))}
        </View>
      )}

      {/* Corner accents */}
      <View 
        style={[
          styles.cornerAccentTopLeft, 
          { borderColor: currentBackground?.cornerColor || 'rgba(0,217,255,0.15)' }
        ]} 
        pointerEvents="none" 
      />
      <View 
        style={[
          styles.cornerAccentTopRight, 
          { borderColor: currentBackground?.cornerColor || 'rgba(0,217,255,0.15)' }
        ]} 
        pointerEvents="none" 
      />
      <View 
        style={[
          styles.cornerAccentBottomLeft, 
          { borderColor: currentBackground?.cornerColor || 'rgba(0,217,255,0.15)' }
        ]} 
        pointerEvents="none" 
      />
      <View 
        style={[
          styles.cornerAccentBottomRight, 
          { borderColor: currentBackground?.cornerColor || 'rgba(0,217,255,0.15)' }
        ]} 
        pointerEvents="none" 
      />

      {/* Scanline effect (only for cyberpunk) */}
      {currentBackground?.id === 'cyberpunk' && (
        <View style={styles.scanlineContainer} pointerEvents="none">
          <LinearGradient
            colors={[
              'transparent', 
              ((currentBackground?.accentColor || '#00d9ff') + '08'), 
              'transparent'
            ]}
            style={styles.scanline}
          />
        </View>
      )}

      {/* Children content */}
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(20, 25, 35, 0.98)',
    shadowColor: '#fff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 5,
  },
  gradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  videoBackground: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  gridOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  gridLineHorizontal: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
  },
  gridLineVertical: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
  },
  particlesContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  particle: {
    position: 'absolute',
    left: 0,
    top: 0,
    shadowOffset: {
      width: 0,
      height: 0,
    },
    shadowOpacity: 1,
    shadowRadius: 20,
    elevation: 5,
  },
  star: {
    width: '100%',
    height: '100%',
    shadowOffset: {
      width: 0,
      height: 0,
    },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 5,
  },
  cornerAccentTopLeft: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 100,
    height: 100,
    borderTopWidth: 2,
    borderLeftWidth: 2,
    borderTopLeftRadius: 8,
  },
  cornerAccentTopRight: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 100,
    height: 100,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderTopRightRadius: 8,
  },
  cornerAccentBottomLeft: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    width: 100,
    height: 100,
    borderBottomWidth: 2,
    borderLeftWidth: 2,
    borderBottomLeftRadius: 8,
  },
  cornerAccentBottomRight: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 100,
    height: 100,
    borderBottomWidth: 2,
    borderRightWidth: 2,
    borderBottomRightRadius: 8,
  },
  scanlineContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    opacity: 0.5,
  },
  scanline: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 200,
    top: '30%',
  },
});

export default DynamicBackgroundWrapper;