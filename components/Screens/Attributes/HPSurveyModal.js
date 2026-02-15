// HPSurveyModal.js - Daily Health Survey to determine starting HP
import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Animated,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { supabase } from '../../Superbase/supabaseClient';
import { useUser } from '../../UserContext';
import HPSurveySettings from './HPSurveySettings';

// Default questions if user has no custom questions
const DEFAULT_SURVEY_QUESTIONS = [
  {
    id: 'sleep',
    question: 'Did you meet your sleep goals?',
    icon: 'bed',
    positiveAnswer: 'Yes',
    negativeAnswer: 'No',
  },
  {
    id: 'food',
    question: 'Healthy food or fast food yesterday?',
    icon: 'utensils',
    positiveAnswer: 'Healthy',
    negativeAnswer: 'Fast Food',
  },
  {
    id: 'substances',
    question: 'Did you use substances yesterday?',
    icon: 'wine-bottle',
    positiveAnswer: 'No',
    negativeAnswer: 'Yes',
  },
  {
    id: 'exercise',
    question: 'Did you exercise yesterday?',
    icon: 'running',
    positiveAnswer: 'Yes',
    negativeAnswer: 'No',
  },
  {
    id: 'screentime',
    question: 'Did you meet your screen time goals?',
    icon: 'mobile-alt',
    positiveAnswer: 'Yes',
    negativeAnswer: 'No',
  },
  {
    id: 'guilty_pleasure',
    question: 'Did you indulge in a guilty pleasure?',
    icon: 'cookie-bite',
    positiveAnswer: 'No',
    negativeAnswer: 'Yes',
  },
  {
    id: 'meditation',
    question: 'Are you meditating today?',
    icon: 'brain',
    positiveAnswer: 'Yes',
    negativeAnswer: 'No',
  },
];

const MAX_HP = 100; // Starting HP before deductions
const HP_PENALTY = 7; // HP lost per negative answer

export default function HPSurveyModal({ visible, onComplete, currentBackground }) {
  const { profile: user } = useUser();
  const [answers, setAnswers] = useState({});
  const [showResults, setShowResults] = useState(false);
  const [calculatedHP, setCalculatedHP] = useState(MAX_HP);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [surveyQuestions, setSurveyQuestions] = useState(DEFAULT_SURVEY_QUESTIONS);
  const [showSettings, setShowSettings] = useState(false);
  const slideAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  const currentQuestion = surveyQuestions[currentQuestionIndex];

  // Load custom questions from database
  useEffect(() => {
    if (visible && user) {
      loadCustomQuestions();
    }
  }, [visible, user]);

  const loadCustomQuestions = async () => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('hp_survey_questions')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (error) throw error;

      if (data && data.length > 0) {
        // Transform database questions to component format
        const customQuestions = data.map(q => ({
          id: q.id,
          question: q.question_text,
          icon: q.icon,
          positiveAnswer: q.positive_answer,
          negativeAnswer: q.negative_answer,
        }));
        setSurveyQuestions(customQuestions);
      } else {
        // Use default questions if no custom ones
        setSurveyQuestions(DEFAULT_SURVEY_QUESTIONS);
      }
    } catch (error) {
      console.error('Error loading custom questions:', error);
      setSurveyQuestions(DEFAULT_SURVEY_QUESTIONS);
    }
  };

  useEffect(() => {
    if (visible) {
      // Reset and slide in the first question when the modal becomes visible
      resetSurvey();
      slideAnim.setValue(0); // Start at center
      
      // Start pulse animation - more intense pulsing for incomplete survey
      const pulseLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.5, // Increased from 1.3 for more intense pulse
            duration: 800, // Faster pulse
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 800,
            useNativeDriver: true,
          }),
        ])
      );
      pulseLoop.start();
      
      return () => pulseLoop.stop();
    }
  }, [visible]);

  const animateSlide = (toValue, callback) => {
    setIsAnimating(true);
    Animated.timing(slideAnim, {
      toValue,
      duration: 250,
      useNativeDriver: true,
    }).start(() => {
      callback();
      // After the state update, slide the new question in
      slideAnim.setValue(-toValue); // Position new question off-screen
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start(() => {
        setIsAnimating(false);
      });
    });
  };

  const handleNext = () => {
    if (isAnimating || currentQuestionIndex >= surveyQuestions.length - 1) return;
    animateSlide(1, () => {
      setCurrentQuestionIndex(prev => prev + 1);
    });
  };

  const handlePrevious = () => {
    if (isAnimating || currentQuestionIndex <= 0) return;
    animateSlide(-1, () => {
      setCurrentQuestionIndex(prev => prev - 1);
    });
  };

  const handleAnswer = (questionId, isPositive) => {
    
    setAnswers(prev => {
      const newAnswers = {
        ...prev,
        [questionId]: isPositive,
      };
      return newAnswers;
    });

    // Auto-advance to next question after a brief delay (only if not the last question)
    setTimeout(() => {
      if (currentQuestionIndex < surveyQuestions.length - 1) {
        handleNext();
      } else {
      }
    }, 300);
  };

  const handleExit = () => {
    onComplete(null, {}); // Pass null to indicate no HP was set
  };

  const handleSubmit = async () => {
    
    // Calculate HP based on answers
    let hp = MAX_HP;
    let negativeCount = 0;

    Object.values(answers).forEach(isPositive => {
      if (!isPositive) {
        hp -= HP_PENALTY;
        negativeCount++;
      }
    });

    // Ensure HP doesn't go below 0
    hp = Math.max(0, hp);


    // --- New Logic: Check for routine completions ---
    let routinesComplete = false;
    if (user) {
      const today = new Date();
      const startOfDay = new Date(today.setHours(0, 0, 0, 0)).toISOString();
      const endOfDay = new Date(today.setHours(23, 59, 59, 999)).toISOString();

      try {
        const { data, error } = await supabase
          .from('routine_instances') // Assuming this is the table for completions
          .select('id')
          .eq('user_id', user.id)
          .eq('status', 'completed')
          .gte('date', today.toISOString().split('T')[0])
          .limit(1);

        if (error) throw error;

        if (data && data.length > 0) {
          routinesComplete = true;
        }
      } catch (error) {
        console.error('Error checking routine completions:', error.message);
      }
    }
    // --- End of New Logic ---

    setCalculatedHP(hp);
    setShowResults(true);

    const surveyResults = {
      ...answers,
      completed_routines: routinesComplete,
    };

    // Auto-close after showing results and call onComplete
    setTimeout(() => {
      onComplete(hp, surveyResults);
    }, 2500);
  };

  const resetSurvey = () => {
    setAnswers({});
    setShowResults(false);
    setCalculatedHP(MAX_HP);
    setCurrentQuestionIndex(0);
    slideAnim.setValue(0);
    setIsAnimating(false);
  };

  const handleExitWithReset = () => {
    onComplete(null, {}); // Pass null to indicate no HP was set
    resetSurvey();
  };

  const allQuestionsAnswered = surveyQuestions.every(q => answers[q.id] !== undefined);
  const currentQuestionAnswered = currentQuestion && answers[currentQuestion.id] !== undefined;
  const isLastQuestion = currentQuestionIndex === surveyQuestions.length - 1;
  const progress = ((currentQuestionIndex + 1) / surveyQuestions.length) * 100;
  
  // Determine game mode and neon accent color
  const getGameModeColor = () => {
    if (!currentBackground) return '#ff003c'; // Default red
    
    // Check background ID or name for game mode
    const bgId = currentBackground.id || currentBackground.name || '';
    const bgName = String(bgId).toLowerCase();
    
    if (bgName.includes('screen') || bgName.includes('time')) {
      return '#00bfff'; // Neon light blue for screen time
    } else if (bgName.includes('money') || bgName.includes('cash')) {
      return '#66dd00'; // Neon light green for money mode
    } else if (bgName.includes('vice')) {
      return '#ff69b4'; // Neon light pink for vice mode
    }
    
    return '#ff003c'; // Default red neon accent
  };
  
  const accentColor = getGameModeColor();

  const slideTranslateX = slideAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [300, 0, -300], // Previous slides out left, Next slides out right
  });

  if (!visible || !currentQuestion) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={handleExitWithReset}
    >
      <BlurView intensity={100} tint="dark" style={styles.blurView}>
        <View style={[
          styles.container,
          {
            shadowColor: accentColor,
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.4,
            shadowRadius: 15,
            elevation: 20,
            borderColor: accentColor + '80',
            borderWidth: 2,
          }
        ]}>
          {showResults ? (
            <View style={[
              styles.questionBlock, 
              { 
                borderColor: accentColor,
                shadowColor: accentColor,
                shadowOffset: { width: 0, height: 0 },
                shadowOpacity: 0.3,
                shadowRadius: 12,
                elevation: 15,
              }
            ]}>
              <View style={styles.questionIconContainer}>
                <FontAwesome5 name="trophy" size={48} color={accentColor} solid />
              </View>
              <Text style={styles.resultsTitle}>Daily HP Calculated!</Text>
              <Text style={[
                styles.hpValue, 
                { 
                  color: accentColor,
                  textShadowColor: accentColor,
                  textShadowOffset: { width: 0, height: 0 },
                  textShadowRadius: 10,
                }
              ]}>{calculatedHP}</Text>
              <Text style={styles.hpLabel}>Health Points</Text>
            </View>
          ) : (
            <>
              <View style={styles.headerContainer}>
                <Text style={styles.title}>HP Check</Text>
                <View style={styles.headerButtons}>
                  <TouchableOpacity
                    style={styles.settingsButton}
                    onPress={() => setShowSettings(true)}
                  >
                    <FontAwesome5 name="cog" size={20} color={accentColor} />
                  </TouchableOpacity>
                  <Animated.View style={[styles.pulsingHeart, { transform: [{ scale: pulseAnim }] }]}>
                    <FontAwesome5 name="heart" size={24} color="#ff3333" solid />
                  </Animated.View>
                </View>
              </View>
              <View style={[
                styles.progressBarContainer,
                {
                  borderColor: accentColor + '60',
                  shadowColor: accentColor,
                  shadowOffset: { width: 0, height: 0 },
                  shadowOpacity: 0.2,
                  shadowRadius: 5,
                }
              ]}>
                <View style={[
                  styles.progressBar, 
                  { 
                    width: `${progress}%`, 
                    backgroundColor: accentColor,
                    shadowColor: accentColor,
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 0.5,
                    shadowRadius: 4,
                  }
                ]} />
              </View>

              <Animated.View style={[styles.questionContainer, { transform: [{ translateX: slideTranslateX }] }]}>
                <View style={[
                  styles.questionBlock,
                  {
                    borderColor: accentColor,
                    shadowColor: accentColor,
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 0.3,
                    shadowRadius: 10,
                    elevation: 15,
                  }
                ]}>
                  <View style={styles.questionIconContainer}>
                    <FontAwesome5
                      name={currentQuestion.icon}
                      size={48}
                      color={accentColor}
                      solid
                    />
                  </View>

                  <Text style={styles.questionTextLarge}>
                    {currentQuestion.question}
                  </Text>

                  <View style={styles.answerButtonsVertical}>
                    {/* Positive Answer */}
                    <TouchableOpacity
                      style={[
                        styles.answerButtonLarge,
                        answers[currentQuestion.id] === true && [
                          styles.answerButtonSelected,
                          { backgroundColor: '#00ff00' + '30', borderColor: '#00ff00' },
                        ],
                      ]}
                      onPress={() => handleAnswer(currentQuestion.id, true)}
                    >
                      <FontAwesome5
                        name="check-circle"
                        size={24}
                        color={answers[currentQuestion.id] === true ? '#00ff00' : '#fff'}
                        solid={answers[currentQuestion.id] === true}
                      />
                      <Text
                        style={[
                          styles.answerTextLarge,
                          { color: answers[currentQuestion.id] === true ? '#00ff00' : '#fff' },
                        ]}
                      >
                        {currentQuestion.positiveAnswer}
                      </Text>
                    </TouchableOpacity>

                    {/* Negative Answer */}
                    <TouchableOpacity
                      style={[
                        styles.answerButtonLarge,
                        answers[currentQuestion.id] === false && [
                          styles.answerButtonSelected,
                          { backgroundColor: '#ff3333' + '30', borderColor: '#ff3333' },
                        ],
                      ]}
                      onPress={() => handleAnswer(currentQuestion.id, false)}
                    >
                      <FontAwesome5
                        name="times-circle"
                        size={24}
                        color={answers[currentQuestion.id] === false ? '#ff3333' : '#fff'}
                        solid={answers[currentQuestion.id] === false}
                      />
                      <Text
                        style={[
                          styles.answerTextLarge,
                          { color: answers[currentQuestion.id] === false ? '#ff3333' : '#fff' },
                        ]}
                      >
                        {currentQuestion.negativeAnswer}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </Animated.View>

              {/* Navigation Buttons */}
              <View style={styles.navigationContainer}>
                <TouchableOpacity
                  style={[
                    styles.navButton,
                    { borderColor: accentColor + '60', opacity: currentQuestionIndex === 0 || isAnimating ? 0.3 : 1 },
                  ]}
                  onPress={handlePrevious}
                  disabled={currentQuestionIndex === 0 || isAnimating}
                >
                  <FontAwesome5 name="chevron-left" size={16} color={accentColor} />
                  <Text style={[styles.navButtonText, { color: accentColor }]}>BACK</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.skipButton, { borderColor: accentColor + '60' }]}
                  onPress={handleExitWithReset}
                >
                  <Text style={[styles.skipButtonText, { color: accentColor }]}>
                    EXIT
                  </Text>
                </TouchableOpacity>

                {isLastQuestion && currentQuestionAnswered ? (
                  <TouchableOpacity
                    style={[
                      styles.submitButton,
                      {
                        backgroundColor: allQuestionsAnswered ? accentColor : accentColor + '40',
                        borderColor: accentColor,
                        opacity: allQuestionsAnswered ? 1 : 0.5,
                      },
                    ]}
                    onPress={() => {
                      if (allQuestionsAnswered) {
                        handleSubmit();
                      } else {
                        console.warn('⚠️ [HP SURVEY] Not all questions answered yet');
                      }
                    }}
                    disabled={!allQuestionsAnswered}
                  >
                    <Text style={styles.submitButtonText}>FINISH</Text>
                    <FontAwesome5 name="check" size={16} color="#000" />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[
                      styles.navButton,
                      { 
                        borderColor: accentColor + '60',
                        opacity: !currentQuestionAnswered || isAnimating ? 0.3 : 1 
                      },
                    ]}
                    onPress={handleNext}
                    disabled={!currentQuestionAnswered || isAnimating}
                  >
                    <Text style={[styles.navButtonText, { color: accentColor }]}>NEXT</Text>
                    <FontAwesome5 name="chevron-right" size={16} color={accentColor} />
                  </TouchableOpacity>
                )}
              </View>
            </>
          )}
        </View>
      </BlurView>

      {/* Settings Modal */}
      <HPSurveySettings
        visible={showSettings}
        onClose={() => {
          setShowSettings(false);
          loadCustomQuestions(); // Reload questions after settings close
        }}
        currentBackground={currentBackground}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  blurView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    width: '90%',
    padding: 20,
    borderRadius: 20,
    backgroundColor: 'black',
    alignItems: 'center',
    minHeight: 400,
  },
  headerContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 20,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  settingsButton: {
    padding: 8,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: 'white',
    fontFamily: 'Orbitron_700Bold',
  },
  pulsingHeart: {
    // Removed absolute positioning
  },
  progressBarContainer: {
    width: '100%',
    height: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 4,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBar: {
    height: '100%',
    borderRadius: 3,
  },
  questionContainer: {
    width: '100%',
  },
  questionBlock: {
    backgroundColor: 'black',
    borderRadius: 16,
    borderWidth: 2,
    padding: 32,
    alignItems: 'center',
  },
  questionIconContainer: {
    marginBottom: 24,
    padding: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 60,
  },
  questionTextLarge: {
    fontSize: 18,
    color: '#fff',
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    textAlign: 'center',
    marginBottom: 32,
    lineHeight: 26,
  },
  answerButtonsVertical: {
    width: '100%',
    gap: 16,
  },
  answerButtonLarge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 20,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  answerButtonSelected: {
    borderWidth: 3,
  },
  answerTextLarge: {
    fontSize: 16,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  navigationContainer: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
    alignItems: 'center',
  },
  navButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  navButtonText: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
  },
  skipButton: {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  skipButtonText: {
    fontSize: 11,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
  },
  submitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    borderWidth: 2,
  },
  submitButtonText: {
    fontSize: 13,
    fontWeight: '900',
    fontFamily: 'Orbitron_900Black',
    color: '#000',
    letterSpacing: 1,
  },
  resultsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  resultsTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
    fontFamily: 'Orbitron_700Bold',
    textAlign: 'center',
    marginBottom: 16,
  },
  hpValue: {
    fontSize: 80,
    fontWeight: 'bold',
    fontFamily: 'Orbitron_900Black',
    color: 'white',
  },
  hpLabel: {
    fontSize: 18,
    color: 'rgba(255, 255, 255, 0.8)',
    fontFamily: 'Orbitron_500Medium',
    letterSpacing: 1,
  },
});
