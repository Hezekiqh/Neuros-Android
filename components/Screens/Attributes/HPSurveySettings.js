// HPSurveySettings.js - Manage custom HP survey questions
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { supabase } from '../../Superbase/supabaseClient';
import { useUser } from '../../UserContext';

// Available icons for questions
const AVAILABLE_ICONS = [
  'bed', 'utensils', 'wine-bottle', 'running', 'mobile-alt', 
  'cookie-bite', 'brain', 'book', 'music', 'users',
  'heart', 'coffee', 'moon', 'sun', 'water',
  'apple-alt', 'pills', 'walking', 'bicycle', 'praying-hands'
];

export default function HPSurveySettings({ visible, onClose, currentBackground }) {
  const { profile: user } = useUser();
  const [questions, setQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newQuestion, setNewQuestion] = useState({
    question_text: '',
    icon: 'question-circle',
    positive_answer: 'Yes',
    negative_answer: 'No',
  });
  const [showIconPicker, setShowIconPicker] = useState(false);

  useEffect(() => {
    if (visible && user) {
      loadQuestions();
    }
  }, [visible, user]);

  const loadQuestions = async () => {
    if (!user) {
      return;
    }
    
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('hp_survey_questions')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      if (error) {
        console.error('❌ [HP Settings] Supabase error:', error);
        throw error;
      }
      
      setQuestions(data || []);
    } catch (error) {
      console.error('❌ [HP Settings] Error loading questions:', error);
      Alert.alert('Error', 'Failed to load survey questions: ' + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const addQuestion = async () => {
    if (!user || !newQuestion.question_text.trim()) {
      Alert.alert('Error', 'Please enter a question');
      return;
    }

    setIsLoading(true);
    try {
      const maxOrder = questions.length > 0 ? Math.max(...questions.map(q => q.sort_order)) : -1;
      
      const { data, error } = await supabase
        .from('hp_survey_questions')
        .insert([{
          user_id: user.id,
          question_text: newQuestion.question_text.trim(),
          icon: newQuestion.icon,
          positive_answer: newQuestion.positive_answer.trim(),
          negative_answer: newQuestion.negative_answer.trim(),
          sort_order: maxOrder + 1,
          is_active: true,
        }])
        .select()
        .single();

      if (error) throw error;

      setQuestions([...questions, data]);
      setNewQuestion({
        question_text: '',
        icon: 'question-circle',
        positive_answer: 'Yes',
        negative_answer: 'No',
      });
      setShowAddForm(false);
      Alert.alert('Success', 'Question added successfully!');
    } catch (error) {
      console.error('Error adding question:', error);
      Alert.alert('Error', 'Failed to add question');
    } finally {
      setIsLoading(false);
    }
  };

  const deleteQuestion = async (questionId) => {
    Alert.alert(
      'Delete Question',
      'Are you sure you want to delete this question?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              const { error } = await supabase
                .from('hp_survey_questions')
                .update({ is_active: false })
                .eq('id', questionId);

              if (error) throw error;

              setQuestions(questions.filter(q => q.id !== questionId));
              Alert.alert('Success', 'Question deleted successfully!');
            } catch (error) {
              console.error('Error deleting question:', error);
              Alert.alert('Error', 'Failed to delete question');
            } finally {
              setIsLoading(false);
            }
          },
        },
      ]
    );
  };

  const moveQuestion = async (index, direction) => {
    if (
      (direction === 'up' && index === 0) ||
      (direction === 'down' && index === questions.length - 1)
    ) {
      return;
    }

    const newQuestions = [...questions];
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    
    // Swap questions
    [newQuestions[index], newQuestions[swapIndex]] = [newQuestions[swapIndex], newQuestions[index]];
    
    setQuestions(newQuestions);

    // Update sort orders in database
    try {
      const updates = newQuestions.map((q, idx) => ({
        id: q.id,
        sort_order: idx,
      }));

      for (const update of updates) {
        await supabase
          .from('hp_survey_questions')
          .update({ sort_order: update.sort_order })
          .eq('id', update.id);
      }

    } catch (error) {
      console.error('Error reordering questions:', error);
      Alert.alert('Error', 'Failed to reorder questions');
      loadQuestions(); // Reload to reset order
    }
  };

  const getGameModeColor = () => {
    if (!currentBackground) return '#ff003c';
    const bgId = currentBackground.id || currentBackground.name || '';
    const bgName = String(bgId).toLowerCase();
    
    if (bgName.includes('screen') || bgName.includes('time')) {
      return '#00bfff';
    } else if (bgName.includes('money') || bgName.includes('cash')) {
      return '#66dd00';
    } else if (bgName.includes('vice')) {
      return '#ff69b4';
    }
    
    return '#ff003c';
  };
  
  const accentColor = getGameModeColor();

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={true}
      onRequestClose={onClose}
    >
      <BlurView intensity={100} tint="dark" style={styles.blurView}>
        <View style={[styles.container, { borderColor: accentColor + '80' }]}>
          <View style={styles.header}>
            <Text style={styles.title}>HP Survey Settings</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <FontAwesome5 name="times" size={24} color={accentColor} />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
            {/* Existing Questions */}
            <Text style={styles.sectionTitle}>Custom Questions ({questions.length})</Text>
            {questions.length === 0 ? (
              <Text style={styles.emptyText}>No custom questions yet. Add one below!</Text>
            ) : (
              questions.map((question, index) => (
                <View key={question.id} style={[styles.questionItem, { borderColor: accentColor + '40' }]}>
                  <View style={styles.questionHeader}>
                    <FontAwesome5 name={question.icon} size={24} color={accentColor} solid />
                    <Text style={styles.questionText}>{question.question_text}</Text>
                  </View>
                  
                  <View style={styles.answerPreview}>
                    <Text style={styles.answerLabel}>Answers:</Text>
                    <Text style={styles.answerText}>✓ {question.positive_answer}</Text>
                    <Text style={styles.answerText}>✗ {question.negative_answer}</Text>
                  </View>

                  <View style={styles.questionActions}>
                    <TouchableOpacity
                      onPress={() => moveQuestion(index, 'up')}
                      disabled={index === 0}
                      style={[styles.actionButton, { opacity: index === 0 ? 0.3 : 1 }]}
                    >
                      <FontAwesome5 name="chevron-up" size={16} color={accentColor} />
                    </TouchableOpacity>
                    
                    <TouchableOpacity
                      onPress={() => moveQuestion(index, 'down')}
                      disabled={index === questions.length - 1}
                      style={[styles.actionButton, { opacity: index === questions.length - 1 ? 0.3 : 1 }]}
                    >
                      <FontAwesome5 name="chevron-down" size={16} color={accentColor} />
                    </TouchableOpacity>
                    
                    <TouchableOpacity
                      onPress={() => deleteQuestion(question.id)}
                      style={styles.deleteButton}
                    >
                      <FontAwesome5 name="trash" size={16} color="#ff3333" />
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}

            {/* Add Question Form */}
            {showAddForm ? (
              <View style={[styles.addForm, { borderColor: accentColor + '60' }]}>
                <Text style={styles.formTitle}>Add New Question</Text>
                
                <TouchableOpacity
                  style={[styles.iconPickerButton, { borderColor: accentColor + '40' }]}
                  onPress={() => setShowIconPicker(!showIconPicker)}
                >
                  <FontAwesome5 name={newQuestion.icon} size={24} color={accentColor} solid />
                  <Text style={styles.iconPickerText}>Tap to change icon</Text>
                </TouchableOpacity>

                {showIconPicker && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.iconGrid}>
                    {AVAILABLE_ICONS.map((icon) => (
                      <TouchableOpacity
                        key={icon}
                        style={[
                          styles.iconOption,
                          { borderColor: newQuestion.icon === icon ? accentColor : 'rgba(255,255,255,0.2)' }
                        ]}
                        onPress={() => {
                          setNewQuestion({ ...newQuestion, icon });
                          setShowIconPicker(false);
                        }}
                      >
                        <FontAwesome5 name={icon} size={20} color="#fff" solid />
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                )}

                <TextInput
                  style={[styles.input, { borderColor: accentColor + '40' }]}
                  placeholder="Question text..."
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  value={newQuestion.question_text}
                  onChangeText={(text) => setNewQuestion({ ...newQuestion, question_text: text })}
                  multiline
                />

                <View style={styles.answerInputs}>
                  <TextInput
                    style={[styles.input, styles.answerInput, { borderColor: '#00ff00' + '40' }]}
                    placeholder="Positive answer..."
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={newQuestion.positive_answer}
                    onChangeText={(text) => setNewQuestion({ ...newQuestion, positive_answer: text })}
                  />
                  
                  <TextInput
                    style={[styles.input, styles.answerInput, { borderColor: '#ff3333' + '40' }]}
                    placeholder="Negative answer..."
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={newQuestion.negative_answer}
                    onChangeText={(text) => setNewQuestion({ ...newQuestion, negative_answer: text })}
                  />
                </View>

                <View style={styles.formButtons}>
                  <TouchableOpacity
                    style={[styles.cancelButton, { borderColor: accentColor + '40' }]}
                    onPress={() => {
                      setShowAddForm(false);
                      setNewQuestion({
                        question_text: '',
                        icon: 'question-circle',
                        positive_answer: 'Yes',
                        negative_answer: 'No',
                      });
                    }}
                  >
                    <Text style={[styles.cancelButtonText, { color: accentColor }]}>CANCEL</Text>
                  </TouchableOpacity>
                  
                  <TouchableOpacity
                    style={[styles.saveButton, { backgroundColor: accentColor }]}
                    onPress={addQuestion}
                    disabled={isLoading || !newQuestion.question_text.trim()}
                  >
                    <Text style={styles.saveButtonText}>SAVE</Text>
                    <FontAwesome5 name="check" size={16} color="#000" />
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.addButton, { borderColor: accentColor + '60' }]}
                onPress={() => setShowAddForm(true)}
              >
                <FontAwesome5 name="plus" size={20} color={accentColor} />
                <Text style={[styles.addButtonText, { color: accentColor }]}>Add Custom Question</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      </BlurView>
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
    maxHeight: '85%',
    padding: 20,
    borderRadius: 20,
    backgroundColor: 'black',
    borderWidth: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: 'white',
  },
  closeButton: {
    padding: 8,
  },
  scrollView: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.8)',
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 14,
    color: 'rgba(255,255,255,0.5)',
    textAlign: 'center',
    marginVertical: 20,
  },
  questionItem: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    borderWidth: 2,
    padding: 16,
    marginBottom: 12,
  },
  questionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  questionText: {
    flex: 1,
    fontSize: 14,
    color: '#fff',
  },
  answerPreview: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    padding: 8,
    borderRadius: 8,
    marginBottom: 12,
  },
  answerLabel: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.6)',
    fontWeight: '700',
    marginBottom: 4,
  },
  answerText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.8)',
    marginVertical: 2,
  },
  questionActions: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'flex-end',
  },
  actionButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  deleteButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255,51,51,0.2)',
  },
  addForm: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 12,
    borderWidth: 2,
    padding: 16,
    marginTop: 12,
  },
  formTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
    marginBottom: 12,
  },
  iconPickerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.05)',
    marginBottom: 12,
  },
  iconPickerText: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
  },
  iconGrid: {
    marginBottom: 12,
  },
  iconOption: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.05)',
    marginRight: 8,
  },
  input: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 8,
    borderWidth: 2,
    padding: 12,
    color: '#fff',
    fontSize: 14,
    marginBottom: 12,
  },
  answerInputs: {
    flexDirection: 'row',
    gap: 8,
  },
  answerInput: {
    flex: 1,
  },
  formButtons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  cancelButton: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  cancelButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  saveButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 8,
  },
  saveButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000',
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 12,
    borderWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.05)',
    marginTop: 12,
  },
  addButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
