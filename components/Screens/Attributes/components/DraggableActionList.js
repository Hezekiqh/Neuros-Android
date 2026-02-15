import React, { useState, useRef, useEffect } from 'react';
import { 
  View, 
  Animated, 
  PanResponder,
  Dimensions
} from 'react-native';
import ActionCard from './ActionCard';
import { supabase } from '../../../Superbase/supabaseClient';

const ITEM_HEIGHT = 80; // Approximate height of each action card

export default function DraggableActionList({
  actions,
  availableAttributes,
  expandedActions,
  setExpandedActions,
  currentBackground,
  onCompleteAction,
  onDelete,
  onReorder,
}) {
  const [draggableActions, setDraggableActions] = useState(actions);
  const [dragging, setDragging] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState(null);
  const pan = useRef(new Animated.ValueXY()).current;
  const actionRefs = useRef([]);

  useEffect(() => {
    setDraggableActions(actions);
  }, [actions]);

  const panResponder = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e, gestureState) => {
      const index = Math.floor(gestureState.y0 / ITEM_HEIGHT);
      if (index >= 0 && index < draggableActions.length) {
        setDragging(true);
        setDraggedIndex(index);
        pan.setValue({ x: 0, y: 0 });
        pan.setOffset({
          x: 0,
          y: index * ITEM_HEIGHT
        });
      }
    },
    onPanResponderMove: Animated.event(
      [null, { dx: pan.x, dy: pan.y }],
      { useNativeDriver: false }
    ),
    onPanResponderRelease: async (e, gestureState) => {
      if (!dragging) return;
      
      const newIndex = Math.max(0, Math.min(
        Math.floor((gestureState.moveY) / ITEM_HEIGHT),
        draggableActions.length - 1
      ));

      if (draggedIndex !== newIndex) {
        const newActions = [...draggableActions];
        const [movedItem] = newActions.splice(draggedIndex, 1);
        newActions.splice(newIndex, 0, movedItem);
        
        // Update the order in the database
        try {
          for (let i = 0; i < newActions.length; i++) {
            await supabase
              .from('actions')
              .update({ manual_order: i })
              .eq('id', newActions[i].id);
          }
          setDraggableActions(newActions);
          onReorder && onReorder(newActions);
        } catch (error) {
          console.error('Error updating action order:', error);
        }
      }

      setDragging(false);
      setDraggedIndex(null);
      pan.flattenOffset();
    }
  });

  return (
    <View style={{ flex: 1 }}>
      {draggableActions.map((action, index) => {
        const actionAttribute = availableAttributes.find(attr => attr.id === action.attribute_id);
        const isExpanded = expandedActions?.[`action-${action.id}`];
        
        const categoryData = actionAttribute ? {
          ...actionAttribute,
          icon: actionAttribute.icon
        } : null;

        const cardStyle = {
          transform: draggedIndex === index ? [
            { translateX: pan.x },
            { translateY: pan.y }
          ] : [],
          zIndex: draggedIndex === index ? 999 : 1,
          opacity: draggedIndex === index ? 0.8 : 1,
          shadowColor: draggedIndex === index ? currentBackground?.accentColor : 'transparent',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: draggedIndex === index ? 0.25 : 0,
          shadowRadius: draggedIndex === index ? 3.84 : 0,
          elevation: draggedIndex === index ? 5 : 0,
        };

        return (
          <Animated.View
            key={action.id}
            style={cardStyle}
            {...panResponder.panHandlers}
            ref={ref => actionRefs.current[index] = ref}
          >
            <ActionCard
              action={action}
              isExpanded={isExpanded}
              currentBackground={currentBackground}
              onToggleExpand={() => setExpandedActions?.(prev => ({
                ...prev,
                [`action-${action.id}`]: !prev?.[`action-${action.id}`]
              }))}
              onDelete={onDelete}
              onComplete={onCompleteAction}
              categoryData={categoryData}
              rankNumber={null}
            />
          </Animated.View>
        );
      })}
    </View>
  );
}
