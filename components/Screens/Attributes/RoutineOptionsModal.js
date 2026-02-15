// RoutineOptionsModal.js
// Classic Video Game Menu Design

import React from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const IS_TABLET = SCREEN_WIDTH >= 768;

export default function RoutineOptionsModal({
  visible,
  routine,
  currentBackground,
  onClose,
  onEdit,
  onDelete,
  onReset,
  onHide,
  onPin,
  onStats,
  onStartFocusMode,
  isCompleted = false,
  completionCount = 0,
  focusModeActive = false,
}) {
  if (!routine) return null;

  const accentColor = currentBackground?.accentColor || '#00d9ff';
  const isRepeatable = routine.is_repeatable;
  const isHidden = routine.is_hidden || false;
  const isPinned = routine.is_pinned || false;
  
  // Video game menu items
  const menuItems = [
    // Primary action - Start
    onStartFocusMode && !focusModeActive && routine.tasks?.length > 0 && {
      icon: 'play',
      label: isCompleted && !isRepeatable ? 'PRACTICE' : (isRepeatable && completionCount > 0 ? 'RESTART' : 'START'),
      color: '#00ff88',
      onPress: onStartFocusMode,
      primary: true,
    },
    // Edit
    {
      icon: 'edit',
      label: 'EDIT',
      color: '#ff69b4',
      onPress: onEdit,
    },
    // Stats
    onStats && {
      icon: 'chart-bar',
      label: 'STATS',
      color: '#00d9ff',
      onPress: onStats,
    },
    // Reset
    onReset && {
      icon: 'redo',
      label: 'RESET',
      color: '#ff9500',
      onPress: onReset,
    },
    // Hide
    onHide && {
      icon: isHidden ? 'eye' : 'eye-slash',
      label: isHidden ? 'SHOW' : 'HIDE',
      color: '#8b4aed',
      onPress: onHide,
    },
    // Delete
    {
      icon: 'trash-alt',
      label: 'DELETE',
      color: '#ff4444',
      onPress: onDelete,
    },
  ].filter(Boolean);

  return (
    <Modal
      animationType="fade"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <TouchableOpacity 
        style={styles.backdrop} 
        activeOpacity={1} 
        onPress={onClose}
      >
        <View style={styles.modalContainer} onStartShouldSetResponder={() => true}>
          {/* Game menu title bar */}
          <View style={[styles.titleBar, { borderColor: accentColor + '60' }]}>
            <Text style={[styles.titleLabel, { color: accentColor }]}>▸ SELECT ACTION</Text>
          </View>

          {/* Routine name display */}
          <View style={styles.routineNameBar}>
            {routine.icon && (
              <FontAwesome5
                name={routine.icon}
                size={IS_TABLET ? 14 : 12}
                color={accentColor}
                style={{ marginRight: 8 }}
              />
            )}
            <Text style={[styles.routineName, { color: 'rgba(255,255,255,0.7)' }]} numberOfLines={1}>
              {routine.name}
            </Text>
          </View>

          {/* Video game style menu list */}
          <View style={styles.menuList}>
            {menuItems.map((item, index) => (
              <TouchableOpacity
                key={index}
                style={[
                  styles.menuRow,
                  item.primary && styles.menuRowPrimary,
                ]}
                onPress={() => item.onPress?.()}
                activeOpacity={0.6}
              >
                {/* Selection arrow indicator */}
                <Text style={[styles.selectArrow, { color: item.color }]}>▶</Text>
                
                {/* Icon */}
                <FontAwesome5
                  name={item.icon}
                  size={IS_TABLET ? 18 : 16}
                  color={item.color}
                  solid={item.icon === 'thumbtack' && item.rotate}
                  style={[
                    styles.menuIcon,
                    item.rotate ? { transform: [{ rotate: '45deg' }] } : undefined
                  ]}
                />
                
                {/* Label */}
                <Text style={[styles.menuText, { color: item.color }]}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Bottom bar with close hint */}
          <View style={styles.bottomBar}>
            <Text style={styles.hintText}>TAP OUTSIDE TO CLOSE</Text>
          </View>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.92)',
  },
  modalContainer: {
    width: IS_TABLET ? 560 : 340,
    backgroundColor: '#050508',
    borderRadius: 4,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
    overflow: 'hidden',
  },
  titleBar: {
    paddingVertical: IS_TABLET ? 10 : 8,
    paddingHorizontal: IS_TABLET ? 14 : 12,
    borderBottomWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  titleLabel: {
    fontSize: IS_TABLET ? 12 : 10,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 2,
    textAlign: 'center',
  },
  routineNameBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: IS_TABLET ? 8 : 6,
    paddingHorizontal: IS_TABLET ? 12 : 10,
    backgroundColor: 'rgba(255,255,255,0.02)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  routineName: {
    fontSize: IS_TABLET ? 11 : 10,
    fontWeight: '600',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 0.5,
    flex: 1,
    textAlign: 'center',
  },
  menuList: {
    paddingVertical: IS_TABLET ? 12 : 10,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: IS_TABLET ? 14 : 12,
    paddingHorizontal: IS_TABLET ? 18 : 16,
  },
  menuRowPrimary: {
    backgroundColor: 'rgba(0,255,136,0.08)',
  },
  selectArrow: {
    fontSize: IS_TABLET ? 14 : 12,
    marginRight: IS_TABLET ? 12 : 10,
    opacity: 0.8,
  },
  menuIcon: {
    width: IS_TABLET ? 26 : 24,
    textAlign: 'center',
    marginRight: IS_TABLET ? 14 : 12,
  },
  menuText: {
    fontSize: IS_TABLET ? 16 : 14,
    fontWeight: '700',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1.5,
  },
  bottomBar: {
    paddingVertical: IS_TABLET ? 8 : 6,
    paddingHorizontal: IS_TABLET ? 12 : 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  hintText: {
    fontSize: IS_TABLET ? 8 : 7,
    fontWeight: '600',
    fontFamily: 'Orbitron_700Bold',
    letterSpacing: 1,
    textAlign: 'center',
    color: 'rgba(255,255,255,0.3)',
  },
});