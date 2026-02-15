import React, { useState, useEffect } from 'react';
import { Modal, Button, Input, Select, DatePicker, Spin } from 'antd';
import { v4 as uuidv4 } from 'uuid';
import moment from 'moment';
import 'antd/dist/antd.css';

const { Option } = Select;

const EnhancedSmallWinModal = ({ visible, onCancel, onSave, editingAction, categories }) => {
  const [actionName, setActionName] = useState('');
  const [location, setLocation] = useState('');
  const [priority, setPriority] = useState('low');
  const [deadline, setDeadline] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingAction) {
      setActionName(editingAction.name);
      setLocation(editingAction.location);
      setPriority(editingAction.priority);
      setDeadline(editingAction.deadline ? moment(editingAction.deadline) : null);
      setSelectedCategory(categories.find(cat => cat.id === editingAction.activity_type_id) || {});
    } else {
      setActionName('');
      setLocation('');
      setPriority('low');
      setDeadline(null);
      setSelectedCategory({});
    }
  }, [editingAction, categories]);

  const handleSave = () => {
    if (!actionName || !selectedCategory.id) return;
    setSaving(true);
    try {
      const isUUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(selectedCategory.id);

      const winData = {
        name: actionName.trim(),
        location: location,
        priority: priority,
        deadline: deadline ? deadline.toISOString() : null,
        activity_type_id: isUUID ? selectedCategory.id : null,
        type: selectedCategory.name.toLowerCase(),
      };

      if (editingAction?.id) {
        winData.id = editingAction.id;
        // Call update function
      } else {
        winData.id = uuidv4();
        // Call create function
      }
      onSave(winData);
    } catch (error) {
      console.error('Error saving action:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleCategoryChange = (value) => {
    const category = categories.find(cat => cat.id === value) || {};
    setSelectedCategory(category);
  };

  return (
    <Modal
      visible={visible}
      title={editingAction ? 'Edit Action' : 'New Action'}
      onCancel={onCancel}
      footer={[
        <Button key="back" onClick={onCancel}>
          Return
        </Button>,
        <Button key="submit" type="primary" loading={saving} onClick={handleSave}>
          Submit
        </Button>,
      ]}
    >
      <Spin spinning={saving}>
        <Input
          placeholder="Action Name"
          value={actionName}
          onChange={e => setActionName(e.target.value)}
          style={{ marginBottom: 16 }}
        />
        <Input
          placeholder="Location"
          value={location}
          onChange={e => setLocation(e.target.value)}
          style={{ marginBottom: 16 }}
        />
        <Select
          placeholder="Select Category"
          value={selectedCategory.id}
          onChange={handleCategoryChange}
          style={{ width: '100%', marginBottom: 16 }}
        >
          {categories.map(category => (
            <Option key={category.id} value={category.id}>
              {category.name}
            </Option>
          ))}
        </Select>
        <DatePicker
          placeholder="Select Deadline"
          value={deadline}
          onChange={date => setDeadline(date)}
          style={{ width: '100%', marginBottom: 16 }}
        />
        <Select
          placeholder="Select Priority"
          value={priority}
          onChange={value => setPriority(value)}
          style={{ width: '100%' }}
        >
          <Option value="low">Low</Option>
          <Option value="medium">Medium</Option>
          <Option value="high">High</Option>
        </Select>
      </Spin>
    </Modal>
  );
};

export default EnhancedSmallWinModal;