import React, { useState } from 'react';
import {
  Users,
  Plus,
  Trash2,
  Check,
  X,
  Volume2,
  Sparkles,
  Tag,
  HelpCircle
} from 'lucide-react';

export const DEFAULT_SERIES_CAST = [
  { id: 'cast_1', name: 'លូ ជីនយេ (Male Lead)', gender: 'Male', color: '#818cf8', role: 'តួឯកប្រុស' },
  { id: 'cast_2', name: 'សិន ជឺវៃ (Female Lead)', gender: 'Female', color: '#f472b6', role: 'នាងតួឯក' },
  { id: 'cast_3', name: 'ម្ដាយក្មេក (Elder Female)', gender: 'Elder_Female', color: '#fbbf24', role: 'ម្ដាយក្មេក' },
  { id: 'cast_4', name: 'ឪពុកក្មេក (Elder Male)', gender: 'Elder_Male', color: '#fb923c', role: 'ឪពុកក្មេក' },
  { id: 'cast_5', name: 'កូនក្មេង (Child / Cute)', gender: 'Child', color: '#38bdf8', role: 'កូនក្មេង' },
  { id: 'cast_6', name: 'តួចិត្តអាក្រក់ (Deep Villain)', gender: 'Deep_Villain', color: '#ef4444', role: 'មនុស្សអាក្រក់' }
];

const GENDER_OPTIONS = [
  { value: 'Male', label: '👨 Piseth (Male)', color: '#818cf8' },
  { value: 'Female', label: '👩 Sreymom (Female)', color: '#34d399' },
  { value: 'Elder_Male', label: '👴 លោកតា (Elder Male)', color: '#fbbf24' },
  { value: 'Elder_Female', label: '👵 លោកយាយ (Grandma / Aunt)', color: '#f472b6' },
  { value: 'Child', label: '🧒 កូនក្មេង (Child / Cute)', color: '#38bdf8' },
  { value: 'Deep_Villain', label: '😈 តួចិត្តអាក្រក់ (Deep Villain)', color: '#ef4444' }
];

const COLOR_PRESETS = [
  '#818cf8', '#f472b6', '#34d399', '#fbbf24', '#fb923c', '#38bdf8', '#ef4444', '#a855f7'
];

export default function CastManagerModal({
  isOpen,
  onClose,
  castMembers = [],
  onSaveCast,
  subtitles = [],
  selectedIds = [],
  onAssignCastToItems
}) {
  const [castList, setCastList] = useState(() => (castMembers || []));
  const [newName, setNewName] = useState('');
  const [newGender, setNewGender] = useState('Male');
  const [newRole, setNewRole] = useState('');
  const [newColor, setNewColor] = useState('#818cf8');

  if (!isOpen) return null;

  const handleAddMember = (e) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const newMember = {
      id: `cast_${Date.now()}`,
      name: newName.trim(),
      gender: newGender,
      role: newRole.trim() || 'តួអង្គ',
      color: newColor
    };

    const updated = [...castList, newMember];
    setCastList(updated);
    if (onSaveCast) onSaveCast(updated);

    setNewName('');
    setNewRole('');
  };

  const handleDeleteMember = (id) => {
    const updated = castList.filter((m) => m.id !== id);
    setCastList(updated);
    if (onSaveCast) onSaveCast(updated);
  };

  const handleUpdateMember = (id, fields) => {
    const updated = castList.map((m) => (m.id === id ? { ...m, ...fields } : m));
    setCastList(updated);
    if (onSaveCast) onSaveCast(updated);
  };

  const handleResetDefaults = () => {
    if (window.confirm('Reset cast to default drama personas?')) {
      setCastList(DEFAULT_SERIES_CAST);
      if (onSaveCast) onSaveCast(DEFAULT_SERIES_CAST);
    }
  };

  // Count lines assigned to each cast member in current subtitles
  const getLineCount = (name, gender) => {
    return subtitles.filter(
      (s) => (s.speaker && s.speaker === name) || (!s.speaker && s.gender === gender)
    ).length;
  };

  return (
    <div className="modal-overlay" style={{ zIndex: 1050 }}>
      <div className="modal-card" style={{ maxWidth: '680px', width: '92%', maxHeight: '88vh', overflowY: 'auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: 'rgba(124, 58, 237, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Users size={18} style={{ color: '#a78bfa' }} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, color: '#fff' }}>
                Series Cast Manager (តួអង្គថេរគ្រប់ភាគ)
              </h3>
              <p style={{ margin: 0, fontSize: '11px', color: 'var(--text-muted)' }}>
                Persistent character voice personas preserved across all episodes in this drama.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Selected Lines Quick-Assign Banner */}
        {selectedIds.length > 0 && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              backgroundColor: 'rgba(99, 102, 241, 0.15)',
              border: '1px solid rgba(99, 102, 241, 0.35)',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ fontSize: '12px', color: '#c7d2fe' }}>
              ⚡ <strong>{selectedIds.length} lines selected</strong> in table. Click any character below to assign!
            </div>
          </div>
        )}

        {/* Character List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '18px' }}>
          {castList.length === 0 ? (
            <div
              style={{
                padding: '24px',
                textAlign: 'center',
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
                borderRadius: '8px',
                border: '1px dashed var(--border-color)',
                color: 'var(--text-muted)',
                fontSize: '12px'
              }}
            >
              🎭 មិនទាន់មានតួអង្គថេរនៅឡើយទេ។ លោកអ្នកអាចបញ្ចូលឈ្មោះតួអង្គថ្មីខាងក្រោម ឬចុច "Load Drama Sample Template"។
            </div>
          ) : (
            castList.map((member) => {
            const lineCount = getLineCount(member.name, member.gender);
            return (
              <div
                key={member.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-tertiary)',
                  border: `1px solid var(--border-color)`,
                  borderLeft: `4px solid ${member.color || '#818cf8'}`
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                  <input
                    type="text"
                    value={member.name}
                    onChange={(e) => handleUpdateMember(member.id, { name: e.target.value })}
                    style={{
                      backgroundColor: 'transparent',
                      border: '1px solid transparent',
                      color: '#fff',
                      fontSize: '13px',
                      fontWeight: 600,
                      padding: '3px 6px',
                      borderRadius: '4px',
                      outline: 'none',
                      width: '200px'
                    }}
                    onFocus={(e) => (e.target.style.border = '1px solid var(--border-light)')}
                    onBlur={(e) => (e.target.style.border = '1px solid transparent')}
                  />

                  {/* Voice Profile Selector */}
                  <select
                    value={member.gender}
                    onChange={(e) => handleUpdateMember(member.id, { gender: e.target.value })}
                    style={{
                      backgroundColor: 'var(--bg-base)',
                      border: '1px solid var(--border-light)',
                      borderRadius: '6px',
                      color: '#e2e8f0',
                      fontSize: '11px',
                      padding: '4px 8px',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    {GENDER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <span
                    style={{
                      fontSize: '10px',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      backgroundColor: 'rgba(255, 255, 255, 0.06)',
                      color: 'var(--text-muted)'
                    }}
                  >
                    {lineCount} lines in Ep
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {/* Quick-Assign Button for Selected Lines */}
                  {selectedIds.length > 0 && onAssignCastToItems && (
                    <button
                      type="button"
                      onClick={() => onAssignCastToItems(member, selectedIds)}
                      style={{
                        padding: '4px 8px',
                        fontSize: '11px',
                        fontWeight: 600,
                        backgroundColor: member.color || '#4f46e5',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '5px',
                        cursor: 'pointer'
                      }}
                      title={`Assign ${selectedIds.length} selected lines to ${member.name}`}
                    >
                      Assign Selected
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteMember(member.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: '4px'
                    }}
                    title="Remove Character"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          }))}
        </div>

        {/* Add Character Form */}
        <form
          onSubmit={handleAddMember}
          style={{
            padding: '12px 14px',
            borderRadius: '8px',
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            border: '1px dashed var(--border-color)',
            marginBottom: '16px'
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px' }}>
            ➕ Add Character Persona:
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="Character Name (e.g. នាយក ឈិន)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              style={{
                flex: 1,
                minWidth: '160px',
                backgroundColor: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                color: '#fff',
                padding: '6px 10px',
                fontSize: '12px',
                outline: 'none'
              }}
            />
            <select
              value={newGender}
              onChange={(e) => setNewGender(e.target.value)}
              style={{
                backgroundColor: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                color: '#fff',
                padding: '6px 8px',
                fontSize: '12px',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              {GENDER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={!newName.trim()}
              className="btn-primary"
              style={{ padding: '6px 12px', fontSize: '12px' }}
            >
              <Plus size={13} />
              Add
            </button>
          </div>
        </form>

        {/* Footer actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <button
              type="button"
              onClick={() => {
                setCastList(DEFAULT_SERIES_CAST);
                if (onSaveCast) onSaveCast(DEFAULT_SERIES_CAST);
              }}
              style={{
                background: 'none',
                border: 'none',
                fontSize: '11px',
                color: '#a5b4fc',
                cursor: 'pointer',
                textDecoration: 'underline'
              }}
            >
              + Load Drama Sample Template
            </button>
            {castList.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm('Clear all characters?')) {
                    setCastList([]);
                    if (onSaveCast) onSaveCast([]);
                  }
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '11px',
                  color: '#f87171',
                  cursor: 'pointer',
                  textDecoration: 'underline'
                }}
              >
                Clear All Characters
              </button>
            )}
          </div>
          <button onClick={onClose} className="btn-primary" style={{ padding: '6px 18px', fontSize: '12px' }}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
