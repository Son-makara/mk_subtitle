import React, { useRef, useState, useMemo } from 'react';
import {
  FileText,
  Users,
  Volume2,
  Loader2,
  AlertCircle,
  Languages,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  Clock,
  Filter,
  Scissors,
  Zap
} from 'lucide-react';
import { formatTime } from '../utils/time_formatter';
import { computeAudioOverlaps } from '../utils/audio_aligner';

// ✂️ Smart Khmer Auto-Line Break Algorithm (Wraps long sentences into 2 lines cleanly at punctuation/spaces/consonants)
export function smartWrapKhmerText(text, maxChars = 36) {
  if (!text || typeof text !== 'string' || text.length <= maxChars) return text;
  if (text.includes('\n')) return text;

  const targetSplit = Math.floor(text.length / 2);
  const searchRange = Math.min(16, Math.floor(text.length / 3));

  let bestIdx = -1;
  let bestDistance = 999;
  const breakChars = [' ', '\u200b', '។', '?', '!', ',', '៖', '—'];

  for (let i = targetSplit - searchRange; i <= targetSplit + searchRange; i++) {
    if (i < 0 || i >= text.length) continue;
    if (breakChars.includes(text[i])) {
      const dist = Math.abs(i - targetSplit);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestIdx = (text[i] === ' ' || text[i] === '\u200b') ? i : i + 1;
      }
    }
  }

  if (bestIdx === -1) {
    const khmerConsonantRegex = /[\u1780-\u17B3]/;
    for (let i = targetSplit - searchRange; i <= targetSplit + searchRange; i++) {
      if (i <= 0 || i >= text.length) continue;
      if (text[i - 1] !== '\u17D2' && khmerConsonantRegex.test(text[i])) {
        const dist = Math.abs(i - targetSplit);
        if (dist < bestDistance) {
          bestDistance = dist;
          bestIdx = i;
        }
      }
    }
  }

  if (bestIdx > 0 && bestIdx < text.length) {
    const part1 = text.slice(0, bestIdx).trim();
    const part2 = text.slice(bestIdx).trim();
    return `${part1}\n${part2}`;
  }

  return text;
}

// Single source of truth for the audio-engine badge. Shows the real engine/voice
// so a Google-TTS or Offline MMS clip can never be mistaken for Piseth / Sreymom.
function getAudioEngineBadge(engine, gender) {
  if (engine === 'mms-offline') {
    return {
      label: '⚡ Local',
      title: 'Meta MMS Khmer (Offline Engine) — not Piseth / Sreymom',
      backgroundColor: 'rgba(16, 185, 129, 0.2)',
      color: '#34d399',
      border: '1px solid rgba(16, 185, 129, 0.3)'
    };
  }
  if (engine === 'google-tts') {
    return {
      label: '⚠️ Google',
      title: 'Google Translate TTS (legacy clip) — not Piseth / Sreymom. Regenerate with the Online engine.',
      backgroundColor: 'rgba(245, 158, 11, 0.2)',
      color: '#fbbf24',
      border: '1px solid rgba(245, 158, 11, 0.35)'
    };
  }
  const voiceName = typeof gender === 'string' && gender.startsWith('Male') ? 'Piseth' : 'Sreymom';
  return {
    label: `🌐 ${voiceName}`,
    title: `Microsoft Edge-TTS — ${voiceName} Neural Voice`,
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    color: '#60a5fa',
    border: '1px solid rgba(59, 130, 246, 0.3)'
  };
}

export default function SubtitleDataTable({
  subtitles,
  selectedIds,
  onSelectIds,
  onUpdateSubtitle,
  onSetAllVoices,
  currentTime,
  onSeekTime,
  onPlayAudioItem,
  playingAudioId,
  onTranslateClick,
  onOpenTranslateModal,
  isTranslating,
  onDubFitClick,
  isDubFitting = false,
  castMembers = [],
  onOpenCastModal,
  onAutoSpeedFit,
  isSpeedFitting = false,
  onGenerateAudioClick,
  isGeneratingAudio = false,
  ttsEngine = 'edge-tts',
  onTtsEngineChange,
  onSubtitleUpload,
  onOpenWhisperModal,
  hasVideoLoaded,
  onAutoFixOverlaps,
  onResetAudioAlignment,
  onMergeSelected,
  onAutoMergeSameSpeaker
}) {
  const lastSelectedIndexRef = useRef(null);
  const subFileInputRef = useRef(null);
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'ready' | 'error' | 'pending' | 'generating'

  // Detect and track consecutive audio speech overlaps
  const { overlapMap, totalOverlaps } = useMemo(() => {
    return computeAudioOverlaps(subtitles);
  }, [subtitles]);

  const exceededCount = useMemo(() => {
    return subtitles.filter((s) => s.audio_url && s.is_duration_exceeded).length;
  }, [subtitles]);

  // Calculate audio status counts
  const statusCounts = useMemo(() => {
    let ready = 0;
    let error = 0;
    let generating = 0;
    let pending = 0;

    subtitles.forEach((s) => {
      if (s.audio_status === 'generating') {
        generating++;
      } else if (s.audio_url || s.audio_status === 'ready') {
        ready++;
      } else if (s.audio_status === 'error') {
        error++;
      } else {
        pending++;
      }
    });

    return { ready, error, generating, pending, total: subtitles.length };
  }, [subtitles]);

  // Filter subtitles based on active audio status tab
  const filteredSubtitles = useMemo(() => {
    if (statusFilter === 'all') return subtitles;
    if (statusFilter === 'ready') {
      return subtitles.filter((s) => s.audio_url || s.audio_status === 'ready');
    }
    if (statusFilter === 'error') {
      return subtitles.filter((s) => s.audio_status === 'error');
    }
    if (statusFilter === 'pending') {
      return subtitles.filter(
        (s) =>
          !s.audio_url &&
          s.audio_status !== 'ready' &&
          s.audio_status !== 'error' &&
          s.audio_status !== 'generating'
      );
    }
    if (statusFilter === 'generating') {
      return subtitles.filter((s) => s.audio_status === 'generating');
    }
    return subtitles;
  }, [subtitles, statusFilter]);

  const isAllSelected =
    filteredSubtitles.length > 0 &&
    filteredSubtitles.every((s) => selectedIds.includes(s.id));

  const handleSelectAll = (checked) => {
    if (checked) {
      const newSelected = Array.from(
        new Set([...selectedIds, ...filteredSubtitles.map((s) => s.id)])
      );
      onSelectIds(newSelected);
    } else {
      const filteredIdSet = new Set(filteredSubtitles.map((s) => s.id));
      onSelectIds(selectedIds.filter((id) => !filteredIdSet.has(id)));
    }
  };

  const handleSelectErrors = () => {
    const errorIds = subtitles
      .filter((s) => s.audio_status === 'error')
      .map((s) => s.id);
    if (errorIds.length > 0) {
      onSelectIds(errorIds);
    }
  };

  const handleRetryErrors = () => {
    const errorIds = subtitles
      .filter((s) => s.audio_status === 'error')
      .map((s) => s.id);
    if (errorIds.length === 0) return;
    onSelectIds(errorIds);
    if (onGenerateAudioClick) {
      onGenerateAudioClick('selected');
    }
  };

  const handleRetrySingle = (item, e) => {
    e.stopPropagation();
    onSelectIds([item.id]);
    if (onGenerateAudioClick) {
      onGenerateAudioClick('selected', ttsEngine);
    }
  };

  // ✂️ Smart Khmer Auto-Wrap Handler for Long Subtitle Lines (> 36 chars)
  const handleAutoWrapLines = () => {
    const targets = (selectedIds.length > 0 && selectedIds.length < subtitles.length)
      ? subtitles.filter((s) => selectedIds.includes(s.id))
      : subtitles;

    targets.forEach((item) => {
      const current = (item.translated_text !== undefined && item.translated_text !== null)
        ? item.translated_text
        : item.text;
      if (current && current.length > 36 && !current.includes('\n')) {
        const wrapped = smartWrapKhmerText(current, 36);
        if (wrapped !== current) {
          if (item.translated_text !== undefined && item.translated_text !== null) {
            onUpdateSubtitle(item.id, { translated_text: wrapped });
          } else {
            onUpdateSubtitle(item.id, { text: wrapped });
          }
        }
      }
    });
  };

  const handleRowClick = (item, index, e) => {
    if (e.shiftKey && lastSelectedIndexRef.current !== null) {
      const start = Math.min(index, lastSelectedIndexRef.current);
      const end = Math.max(index, lastSelectedIndexRef.current);
      const sliceIds = filteredSubtitles.slice(start, end + 1).map((s) => s.id);
      onSelectIds(Array.from(new Set([...selectedIds, ...sliceIds])));
    } else if (e.ctrlKey || e.metaKey) {
      onSelectIds((prev) =>
        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
      );
      lastSelectedIndexRef.current = index;
    } else {
      onSelectIds([item.id]);
      lastSelectedIndexRef.current = index;
    }
    onSeekTime(item.start_time);
  };

  const handleCheckboxClick = (itemId, e) => {
    e.stopPropagation();
    onSelectIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        minHeight: 0,
        overflow: 'hidden',
        padding: '14px',
        backgroundColor: 'var(--bg-base)'
      }}
    >
      {/* Top Header Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '8px',
          padding: '0 4px',
          gap: '12px',
          flexWrap: 'wrap'
        }}
      >
        {/* Title & Stats */}
        <div
          style={{
            fontSize: '14px',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <FileText size={16} /> Subtitle Data
          {subtitles.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 400 }}>
                ({subtitles.length} lines{selectedIds.length > 0 && selectedIds.length < subtitles.length ? ` • ${selectedIds.length} selected` : ''})
              </span>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectIds([])}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#38bdf8',
                    fontSize: '10px',
                    cursor: 'pointer',
                    padding: '0 2px',
                    textDecoration: 'underline'
                  }}
                  title="Deselect all rows"
                >
                  Clear
                </button>
              )}

              {/* Merge Selected Lines Button */}
              {selectedIds.length >= 2 && onMergeSelected && (
                <button
                  type="button"
                  onClick={onMergeSelected}
                  style={{
                    padding: '3px 9px',
                    fontSize: '11px',
                    fontWeight: 600,
                    borderRadius: '6px',
                    border: '1px solid #10b981',
                    backgroundColor: 'rgba(16, 185, 129, 0.2)',
                    color: '#34d399',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    boxShadow: '0 2px 6px rgba(16, 185, 129, 0.25)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#10b981';
                    e.currentTarget.style.color = '#fff';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'rgba(16, 185, 129, 0.2)';
                    e.currentTarget.style.color = '#34d399';
                  }}
                  title="Merge selected lines into 1 continuous character dialogue (Ctrl + M)"
                >
                  <Sparkles size={11} />
                  <span>Merge Lines ({selectedIds.length})</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Side Actions: Auto-Merge Speaker, Google Translate, Generate Audio & Voice Selection */}
        {subtitles.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            {/* Auto-Merge Same Speaker Dialogue Button */}
            {onAutoMergeSameSpeaker && subtitles.length > 1 && (
              <button
                type="button"
                onClick={() => onAutoMergeSameSpeaker(1.0)}
                style={{
                  padding: '2px 7px',
                  fontSize: '10px',
                  fontWeight: 600,
                  borderRadius: '5px',
                  border: '1px solid rgba(168, 85, 247, 0.4)',
                  backgroundColor: 'rgba(168, 85, 247, 0.15)',
                  color: '#c084fc',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(168, 85, 247, 0.25)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(168, 85, 247, 0.15)';
                }}
                title="Automatically merge consecutive lines spoken by the same character (gap ≤ 1.0s)"
              >
                <Users size={11} style={{ color: '#c084fc' }} />
                <span>Auto-Merge</span>
              </button>
            )}

            {/* 🎭 Series Cast Manager Button */}
            {onOpenCastModal && (
              <button
                type="button"
                onClick={onOpenCastModal}
                style={{
                  padding: '2px 7px',
                  fontSize: '10px',
                  fontWeight: 600,
                  borderRadius: '5px',
                  border: '1px solid rgba(124, 58, 237, 0.45)',
                  backgroundColor: 'rgba(124, 58, 237, 0.15)',
                  color: '#c4b5fd',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.15s ease'
                }}
                title="Series Cast Manager: Character personas across episodes"
              >
                <Users size={11} style={{ color: '#c4b5fd' }} />
                <span>Cast ({castMembers.length})</span>
              </button>
            )}

            {/* ✂️ Smart Khmer Auto-Wrap Long Lines Button */}
            {subtitles.length > 0 && (
              <button
                type="button"
                onClick={handleAutoWrapLines}
                style={{
                  padding: '2px 7px',
                  fontSize: '10px',
                  fontWeight: 600,
                  borderRadius: '5px',
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                  backgroundColor: 'rgba(245, 158, 11, 0.15)',
                  color: '#fbbf24',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.15s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(245, 158, 11, 0.25)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(245, 158, 11, 0.15)';
                }}
                title="✂️ Smart Auto-Wrap: កាត់បន្ទាត់អក្សរខ្មែរដែលវែងពេក (> 36 តួអក្សរ) ជា ២ ជួរស្អាត មិនបាំងវីដេអូ"
              >
                <Scissors size={11} style={{ color: '#fbbf24' }} />
                <span>Wrap</span>
              </button>
            )}
            {/* Google Translate Button Group */}
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                borderRadius: '5px',
                overflow: 'hidden',
                boxShadow: '0 1px 4px rgba(37, 99, 235, 0.3)'
              }}
            >
              <button
                type="button"
                onClick={() => onTranslateClick && onTranslateClick(selectedIds.length > 0 && selectedIds.length < subtitles.length ? 'selected' : 'all')}
                disabled={isTranslating}
                style={{
                  padding: '2px 8px',
                  fontSize: '10px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  backgroundColor: isTranslating ? '#1d4ed8' : '#2563eb',
                  color: '#fff',
                  border: 'none',
                  cursor: isTranslating ? 'not-allowed' : 'pointer',
                  opacity: isTranslating ? 0.75 : 1,
                  transition: 'background-color 0.15s ease'
                }}
                title={
                  selectedIds.length > 0 && selectedIds.length < subtitles.length
                    ? `Translate ${selectedIds.length} selected lines to Khmer with Google Translate`
                    : `Translate all ${subtitles.length} lines to Khmer with Google Translate`
                }
              >
                {isTranslating ? (
                  <Loader2 size={11} className="animate-spin" />
                ) : (
                  <Languages size={11} />
                )}
                {isTranslating
                  ? 'Translating...'
                  : selectedIds.length > 0 && selectedIds.length < subtitles.length
                  ? `Translate (${selectedIds.length})`
                  : `Translate 🇰🇭 (${subtitles.length})`}
              </button>

              {/* If subset selected, provide a quick 'All' translation shortcut */}
              {selectedIds.length > 0 && selectedIds.length < subtitles.length && (
                <button
                  type="button"
                  onClick={() => onTranslateClick && onTranslateClick('all')}
                  disabled={isTranslating}
                  style={{
                    padding: '2px 5px',
                    fontSize: '9px',
                    fontWeight: 600,
                    backgroundColor: '#1d4ed8',
                    color: '#bfdbfe',
                    border: 'none',
                    borderLeft: '1px solid rgba(255, 255, 255, 0.25)',
                    cursor: isTranslating ? 'not-allowed' : 'pointer'
                  }}
                  title={`Translate all ${subtitles.length} lines to Khmer`}
                >
                  All ({subtitles.length})
                </button>
              )}

              {/* Advanced Translation Options (AIModal) */}
              {onOpenTranslateModal && (
                <button
                  type="button"
                  onClick={onOpenTranslateModal}
                  disabled={isTranslating}
                  style={{
                    padding: '2px 5px',
                    fontSize: '10px',
                    backgroundColor: isTranslating ? '#1e40af' : '#1d4ed8',
                    color: '#bfdbfe',
                    border: 'none',
                    borderLeft: '1px solid rgba(255, 255, 255, 0.2)',
                    cursor: isTranslating ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                  title="Advanced AI Translation Settings (Gemini API & Languages)"
                >
                  <Sparkles size={11} />
                </button>
              )}
            </div>

            {/* AI Dub-Fit Polish Button Group */}
            {onDubFitClick && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  borderRadius: '5px',
                  overflow: 'hidden',
                  boxShadow: '0 1px 4px rgba(124, 58, 237, 0.25)'
                }}
              >
                <button
                  type="button"
                  onClick={() => onDubFitClick(selectedIds.length > 0 && selectedIds.length < subtitles.length ? 'selected' : 'all')}
                  disabled={isTranslating || isDubFitting}
                  style={{
                    padding: '2px 8px',
                    fontSize: '10px',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    backgroundColor: isDubFitting ? '#6d28d9' : '#7c3aed',
                    color: '#fff',
                    border: 'none',
                    cursor: isTranslating || isDubFitting ? 'not-allowed' : 'pointer',
                    opacity: isTranslating || isDubFitting ? 0.8 : 1,
                    transition: 'background-color 0.15s ease'
                  }}
                  title={
                    selectedIds.length > 0 && selectedIds.length < subtitles.length
                      ? `Dub-Fit Polish: Condense ${selectedIds.length} selected lines to fit speaking durations`
                      : `Dub-Fit Polish: Condense all ${subtitles.length} lines to fit speaking durations`
                  }
                >
                  {isDubFitting ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    <Zap size={11} />
                  )}
                  {isDubFitting
                    ? 'Fitting...'
                    : selectedIds.length > 0 && selectedIds.length < subtitles.length
                    ? `Dub-Fit (${selectedIds.length})`
                    : '⚡ Dub-Fit'}
                </button>

                {totalOverlaps > 0 && (
                  <button
                    type="button"
                    onClick={() => onDubFitClick('overlapping')}
                    disabled={isTranslating || isDubFitting}
                    style={{
                      padding: '2px 5px',
                      fontSize: '9px',
                      fontWeight: 600,
                      backgroundColor: '#5b21b6',
                      color: '#fed7aa',
                      border: 'none',
                      borderLeft: '1px solid rgba(255, 255, 255, 0.25)',
                      cursor: isTranslating || isDubFitting ? 'not-allowed' : 'pointer'
                    }}
                    title={`Dub-Fit only the ${totalOverlaps} lines with audio duration collisions`}
                  >
                    Fit ({totalOverlaps})
                  </button>
                )}
              </div>
            )}

            {/* 🎯 Lip-Sync Snap Button */}
            {onResetAudioAlignment && subtitles.some((it) => it.audio_url || it.audio_status === 'ready') && (
              <button
                type="button"
                onClick={onResetAudioAlignment}
                style={{
                  padding: '2px 7px',
                  fontSize: '10px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  backgroundColor: 'rgba(59, 130, 246, 0.18)',
                  color: '#93c5fd',
                  border: '1px solid rgba(59, 130, 246, 0.45)',
                  borderRadius: '5px',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="🎯 Snap Audio to Video (Strict Lip-Sync): Aligns all audio speech to start on time with video"
              >
                <Clock size={11} />
                <span>Lip-Sync</span>
              </button>
            )}

            {/* ⚡ Auto Speed-Stretch Fit Button */}
            {onAutoSpeedFit && (
              <button
                type="button"
                onClick={() =>
                  onAutoSpeedFit(
                    selectedIds.length > 0 && selectedIds.length < subtitles.length
                      ? 'selected'
                      : totalOverlaps > 0 || exceededCount > 0
                      ? 'exceeded'
                      : 'all'
                  )
                }
                disabled={isSpeedFitting}
                style={{
                  padding: '2px 7px',
                  fontSize: '10px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  backgroundColor: isSpeedFitting ? 'rgba(16, 185, 129, 0.4)' : 'rgba(16, 185, 129, 0.18)',
                  color: '#6ee7b7',
                  border: '1px solid rgba(16, 185, 129, 0.45)',
                  borderRadius: '5px',
                  cursor: isSpeedFitting ? 'not-allowed' : 'pointer',
                  transition: 'all 0.15s ease'
                }}
                title="Auto Pitch-Preserved Speed-Stretch: Accelerate audio tempo so it fits 100% inside speech slot"
              >
                {isSpeedFitting ? <Loader2 size={11} className="animate-spin" /> : <Clock size={11} />}
                <span>
                  {isSpeedFitting
                    ? 'Fitting...'
                    : selectedIds.length > 0 && selectedIds.length < subtitles.length
                    ? `Speed-Fit (${selectedIds.length})`
                    : exceededCount > 0
                    ? `Speed-Fit (${exceededCount})`
                    : 'Speed-Fit'}
                </span>
              </button>
            )}

            {/* Online Studio Dubbing (Edge-TTS Cloud Neural Voice) */}
            <button
              type="button"
              onClick={() => {
                if (onTtsEngineChange) onTtsEngineChange('edge-tts');
                if (onGenerateAudioClick) onGenerateAudioClick(selectedIds.length > 0 && selectedIds.length < subtitles.length ? 'selected' : 'all', 'edge-tts');
              }}
              disabled={isGeneratingAudio || subtitles.length === 0}
              style={{
                padding: '2px 9px',
                fontSize: '10px',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                borderRadius: '5px',
                border: '1px solid #3b82f6',
                backgroundColor: isGeneratingAudio ? '#1d4ed8' : '#2563eb',
                color: '#ffffff',
                cursor: isGeneratingAudio || subtitles.length === 0 ? 'not-allowed' : 'pointer',
                opacity: isGeneratingAudio || subtitles.length === 0 ? 0.65 : 1,
                boxShadow: '0 1px 6px rgba(37, 99, 235, 0.4)',
                transition: 'all 0.15s ease'
              }}
              title="Microsoft Cloud Neural Voice (Piseth & Sreymom) - Natural studio quality, 100% free"
            >
              {isGeneratingAudio ? (
                <Loader2 size={11} className="animate-spin" />
              ) : (
                <Volume2 size={11} />
              )}
              <span>
                🎙️ Voice ({selectedIds.length > 0 && selectedIds.length < subtitles.length ? selectedIds.length : subtitles.length})
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Audio Status & Filter Helper Bar + Voice Presets */}
      {subtitles.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '3px 8px',
            marginBottom: '6px',
            backgroundColor: 'var(--bg-panel)',
            border: '1px solid var(--border-color)',
            borderRadius: '6px',
            gap: '6px',
            flexWrap: 'wrap'
          }}
        >
          {/* Left: Filter Tabs with dynamic counters */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 600,
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                marginRight: '2px'
              }}
            >
              <Filter size={11} /> Filter:
            </span>

            {/* All */}
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              style={{
                padding: '2px 6px',
                fontSize: '10px',
                fontWeight: statusFilter === 'all' ? 700 : 400,
                borderRadius: '4px',
                border: '1px solid',
                borderColor: statusFilter === 'all' ? 'var(--accent-primary)' : 'var(--border-color)',
                backgroundColor: statusFilter === 'all' ? 'rgba(79, 70, 229, 0.2)' : 'transparent',
                color: statusFilter === 'all' ? 'var(--accent-text)' : 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px'
              }}
            >
              All <span style={{ opacity: 0.7, fontSize: '9px' }}>({statusCounts.total})</span>
            </button>

            {/* Ready */}
            <button
              type="button"
              onClick={() => setStatusFilter('ready')}
              style={{
                padding: '2px 6px',
                fontSize: '10px',
                fontWeight: statusFilter === 'ready' ? 700 : 400,
                borderRadius: '4px',
                border: '1px solid',
                borderColor: statusFilter === 'ready' ? '#10b981' : 'var(--border-color)',
                backgroundColor: statusFilter === 'ready' ? 'rgba(16, 185, 129, 0.2)' : 'transparent',
                color: statusFilter === 'ready' ? '#34d399' : 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px'
              }}
              title="Show only lines with ready audio"
            >
              <CheckCircle2 size={10} style={{ color: '#10b981' }} />
              Ready <span style={{ opacity: 0.7, fontSize: '9px' }}>({statusCounts.ready})</span>
            </button>

            {/* Errors - prominently highlighted if > 0 */}
            <button
              type="button"
              onClick={() => setStatusFilter('error')}
              style={{
                padding: '2px 6px',
                fontSize: '10px',
                fontWeight: statusFilter === 'error' || statusCounts.error > 0 ? 700 : 400,
                borderRadius: '4px',
                border: '1px solid',
                borderColor:
                  statusFilter === 'error'
                    ? '#ef4444'
                    : statusCounts.error > 0
                    ? 'rgba(239, 68, 68, 0.5)'
                    : 'var(--border-color)',
                backgroundColor:
                  statusFilter === 'error'
                    ? 'rgba(239, 68, 68, 0.25)'
                    : statusCounts.error > 0
                    ? 'rgba(239, 68, 68, 0.1)'
                    : 'transparent',
                color: statusCounts.error > 0 ? '#f87171' : 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px'
              }}
              title="Filter to show only failed audio lines"
            >
              <AlertCircle size={10} style={{ color: '#ef4444' }} />
              Errors{' '}
              <span
                style={{
                  fontSize: '9px',
                  fontWeight: 700,
                  color: statusCounts.error > 0 ? '#ef4444' : 'inherit'
                }}
              >
                ({statusCounts.error})
              </span>
            </button>

            {/* Pending */}
            <button
              type="button"
              onClick={() => setStatusFilter('pending')}
              style={{
                padding: '2px 6px',
                fontSize: '10px',
                fontWeight: statusFilter === 'pending' ? 700 : 400,
                borderRadius: '4px',
                border: '1px solid',
                borderColor: statusFilter === 'pending' ? '#eab308' : 'var(--border-color)',
                backgroundColor: statusFilter === 'pending' ? 'rgba(234, 179, 8, 0.15)' : 'transparent',
                color: statusFilter === 'pending' ? '#facc15' : 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px'
              }}
              title="Show only lines pending audio generation"
            >
              <Clock size={10} style={{ color: '#eab308' }} />
              Pending <span style={{ opacity: 0.7, fontSize: '9px' }}>({statusCounts.pending})</span>
            </button>

            {/* Generating (if active) */}
            {statusCounts.generating > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter('generating')}
                style={{
                  padding: '2px 6px',
                  fontSize: '10px',
                  fontWeight: 600,
                  borderRadius: '4px',
                  border: '1px solid var(--accent-primary)',
                  backgroundColor: 'rgba(99, 102, 241, 0.15)',
                  color: 'var(--accent-text)',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px'
                }}
              >
                <Loader2 size={10} className="animate-spin" />
                Generating ({statusCounts.generating})
              </button>
            )}

            {/* Show all shortcut if filter is active */}
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#38bdf8',
                  fontSize: '10px',
                  cursor: 'pointer',
                  padding: '1px 3px',
                  textDecoration: 'underline'
                }}
              >
                Reset Filter
              </button>
            )}

            {/* Quick Overlap Auto-Fix Button (Strict Lip-Sync) */}
            {totalOverlaps > 0 && onAutoFixOverlaps && (
              <button
                type="button"
                onClick={onAutoFixOverlaps}
                style={{
                  padding: '2px 6px',
                  fontSize: '10px',
                  fontWeight: 600,
                  borderRadius: '4px',
                  border: '1px solid #10b981',
                  backgroundColor: 'rgba(16, 185, 129, 0.15)',
                  color: '#34d399',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                  transition: 'all 0.15s ease'
                }}
                title="Strict Lip-Sync: Align all voices to start on time with on-screen characters"
              >
                <Sparkles size={10} style={{ color: '#34d399' }} />
                <span>Strict Lip-Sync ({totalOverlaps})</span>
              </button>
            )}
          </div>

          {/* Right: Quick Set Voice Profiles & Error Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '3px', flexWrap: 'wrap' }}>
            <span
              style={{
                color: 'var(--text-muted)',
                fontSize: '10px',
                display: 'flex',
                alignItems: 'center',
                gap: '2px',
                marginRight: '2px'
              }}
            >
              <Users size={10} /> Set:
            </span>
            <button
              type="button"
              onClick={() => onSetAllVoices('Male')}
              className="btn-secondary"
              style={{ padding: '1px 5px', fontSize: '9px', color: '#818cf8', borderColor: 'rgba(129, 140, 248, 0.3)' }}
              title="Set all voices to Piseth (Male)"
            >
              👨 Male
            </button>
            <button
              type="button"
              onClick={() => onSetAllVoices('Female')}
              className="btn-secondary"
              style={{ padding: '1px 5px', fontSize: '9px', color: '#34d399', borderColor: 'rgba(52, 211, 153, 0.3)' }}
              title="Set all voices to Sreymom (Female)"
            >
              👩 Female
            </button>
            <button
              type="button"
              onClick={() => onSetAllVoices('Elder_Male')}
              className="btn-secondary"
              style={{ padding: '1px 5px', fontSize: '9px', color: '#fbbf24', borderColor: 'rgba(251, 191, 36, 0.3)' }}
              title="Set all voices to Elder Male / លោកតា"
            >
              👴 លោកតា
            </button>
            <button
              type="button"
              onClick={() => onSetAllVoices('Child')}
              className="btn-secondary"
              style={{ padding: '1px 5px', fontSize: '9px', color: '#38bdf8', borderColor: 'rgba(56, 189, 248, 0.3)' }}
              title="Set all voices to Child / កូនក្មេង"
            >
              🧒 កូនក្មេង
            </button>
            <button
              type="button"
              onClick={() => onSetAllVoices('Deep_Villain')}
              className="btn-secondary"
              style={{ padding: '1px 5px', fontSize: '9px', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)' }}
              title="Set all voices to Deep Villain / តួអង្គកាច"
            >
              🦹 កាច
            </button>

            {statusCounts.error > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleSelectErrors}
                  style={{
                    padding: '1px 6px',
                    fontSize: '9px',
                    fontWeight: 600,
                    borderRadius: '4px',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    color: '#f87171',
                    cursor: 'pointer'
                  }}
                  title="Select all error lines"
                >
                  Select Errors
                </button>
                <button
                  type="button"
                  onClick={handleRetryErrors}
                  style={{
                    padding: '1px 6px',
                    fontSize: '9px',
                    fontWeight: 600,
                    borderRadius: '4px',
                    border: '1px solid #ef4444',
                    backgroundColor: '#dc2626',
                    color: '#fff',
                    cursor: 'pointer'
                  }}
                  title="Retry generating all failed audio items"
                >
                  Retry All
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Table Container */}
      <div
        style={{
          backgroundColor: 'var(--bg-panel)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          overflow: 'hidden',
          boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.1)'
        }}
      >
        <div className="custom-scrollbar" style={{ overflowY: 'auto', flex: 1 }}>
          <table
            style={{
              width: '100%',
              textAlign: 'left',
              borderCollapse: 'collapse',
              fontSize: '13px',
              position: 'relative'
            }}
          >
            {/* Table Head */}
            <thead
              style={{
                backgroundColor: 'var(--bg-panel)',
                color: 'var(--text-secondary)',
                fontSize: '11px',
                textTransform: 'uppercase',
                fontWeight: 600,
                position: 'sticky',
                top: 0,
                zIndex: 10,
                boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.2)'
              }}
            >
              <tr>
                <th
                  style={{
                    padding: '12px 10px',
                    borderBottom: '1px solid var(--border-color)',
                    width: '40px',
                    textAlign: 'center'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                    disabled={subtitles.length === 0}
                    style={{
                      width: '14px',
                      height: '14px',
                      cursor: 'pointer',
                      accentColor: 'var(--accent-primary)'
                    }}
                  />
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--border-color)',
                    width: '96px',
                    letterSpacing: '0.05em'
                  }}
                >
                  Start
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--border-color)',
                    width: '96px',
                    letterSpacing: '0.05em'
                  }}
                >
                  End
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--border-color)',
                    letterSpacing: '0.05em'
                  }}
                >
                  Khmer Text (Editable)
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--border-color)',
                    width: '128px',
                    letterSpacing: '0.05em'
                  }}
                >
                  Voice Profile
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    borderBottom: '1px solid var(--border-color)',
                    width: '80px',
                    textAlign: 'center',
                    letterSpacing: '0.05em'
                  }}
                >
                  Audio Status
                </th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody>
              {subtitles.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      padding: '60px 20px',
                      textAlign: 'center',
                      color: 'var(--text-muted)'
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px', maxWidth: '420px', margin: '0 auto' }}>
                      <div
                        style={{
                          width: '52px',
                          height: '52px',
                          borderRadius: '50%',
                          backgroundColor: 'rgba(56, 189, 248, 0.1)',
                          border: '1px solid rgba(56, 189, 248, 0.25)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#38bdf8'
                        }}
                      >
                        <FileText size={24} />
                      </div>
                      
                      <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-bright)' }}>
                        No Subtitles Loaded Yet
                      </div>
                      
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
                        Import an existing subtitle file (.srt, .vtt) or use AI Whisper STT to automatically detect and transcribe speech from your video.
                      </div>

                      <input
                        ref={subFileInputRef}
                        type="file"
                        accept=".srt,.vtt,.ass"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0] && onSubtitleUpload) {
                            onSubtitleUpload(e.target.files[0]);
                          }
                        }}
                      />

                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                        <button
                          type="button"
                          onClick={() => subFileInputRef.current && subFileInputRef.current.click()}
                          style={{
                            padding: '7px 14px',
                            borderRadius: '6px',
                            border: '1px solid rgba(245, 158, 11, 0.4)',
                            backgroundColor: 'rgba(245, 158, 11, 0.12)',
                            color: '#fbbf24',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <FileText size={13} style={{ color: '#f59e0b' }} />
                          <span>Import SRT File</span>
                        </button>

                        {onOpenWhisperModal && (
                          <button
                            type="button"
                            onClick={onOpenWhisperModal}
                            disabled={!hasVideoLoaded}
                            style={{
                              padding: '7px 14px',
                              borderRadius: '6px',
                              border: !hasVideoLoaded ? '1px solid var(--border-color)' : '1px solid rgba(239, 68, 68, 0.4)',
                              backgroundColor: !hasVideoLoaded ? 'var(--bg-elevated)' : 'rgba(239, 68, 68, 0.15)',
                              color: !hasVideoLoaded ? 'var(--text-muted)' : '#f87171',
                              fontSize: '11px',
                              fontWeight: 600,
                              cursor: !hasVideoLoaded ? 'not-allowed' : 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '6px',
                              transition: 'all 0.15s ease'
                            }}
                            title={!hasVideoLoaded ? 'Load a video first to extract subtitles' : 'Extract speech from video using Whisper AI'}
                          >
                            <Sparkles size={13} style={{ color: !hasVideoLoaded ? 'var(--text-muted)' : '#ef4444' }} />
                            <span>Auto-Sub with Whisper AI</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </td>
                </tr>
              ) : filteredSubtitles.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    style={{
                      padding: '48px 16px',
                      textAlign: 'center',
                      color: 'var(--text-muted)'
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <span>No subtitle lines match the "{statusFilter}" audio status.</span>
                      <button
                        type="button"
                        onClick={() => setStatusFilter('all')}
                        className="btn-secondary"
                        style={{ padding: '4px 12px', fontSize: '11px', marginTop: '4px' }}
                      >
                        Show All Lines ({subtitles.length})
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredSubtitles.map((item, index) => {
                  const isSelected = selectedIds.includes(item.id);
                  const isActive = currentTime >= item.start_time && currentTime <= item.end_time;
                  const isPlayingThis = playingAudioId === item.id;
                  const isError = item.audio_status === 'error';
                  const displayText = item.translated_text || item.text;
                  const engineBadge = getAudioEngineBadge(item.audio_engine, item.gender);

                  return (
                    <tr
                      key={item.id}
                      onClick={(e) => handleRowClick(item, index, e)}
                      style={{
                        backgroundColor: isPlayingThis
                          ? 'rgba(16, 185, 129, 0.15)'
                          : isActive
                          ? 'rgba(79, 70, 229, 0.2)'
                          : isError
                          ? 'rgba(239, 68, 68, 0.08)'
                          : isSelected
                          ? 'var(--bg-hover)'
                          : 'transparent',
                        borderLeft: isPlayingThis
                          ? '3px solid #10b981'
                          : isError
                          ? '3px solid #ef4444'
                          : isSelected
                          ? '3px solid var(--accent-primary)'
                          : '3px solid transparent',
                        borderBottom: '1px solid var(--border-color)',
                        cursor: 'pointer',
                        transition: 'background-color 0.1s ease'
                      }}
                      onMouseEnter={(e) => {
                        if (!isActive && !isSelected && !isPlayingThis) {
                          e.currentTarget.style.backgroundColor = isError
                            ? 'rgba(239, 68, 68, 0.14)'
                            : 'var(--bg-hover)';
                        }
                      }}
                      onMouseLeave={(e) => {
                        if (!isActive && !isSelected && !isPlayingThis) {
                          e.currentTarget.style.backgroundColor = isError
                            ? 'rgba(239, 68, 68, 0.08)'
                            : 'transparent';
                        }
                      }}
                    >
                      {/* Checkbox */}
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => handleCheckboxClick(item.id, e)}
                          style={{
                            width: '14px',
                            height: '14px',
                            cursor: 'pointer',
                            accentColor: isError ? '#ef4444' : 'var(--accent-primary)',
                            opacity: isSelected ? 1 : 0.6
                          }}
                        />
                      </td>

                      {/* Start Time */}
                      <td
                        style={{
                          padding: '8px 16px',
                          fontFamily: 'monospace',
                          fontSize: '12px',
                          color: isActive ? 'var(--accent-text)' : 'var(--text-secondary)'
                        }}
                      >
                        {formatTime(item.start_time)}
                      </td>

                      {/* End Time */}
                      <td
                        style={{
                          padding: '8px 16px',
                          fontFamily: 'monospace',
                          fontSize: '12px',
                          color: isActive ? 'var(--accent-text)' : 'var(--text-secondary)'
                        }}
                      >
                        {formatTime(item.end_time)}
                      </td>

                      {/* Editable Khmer Text */}
                      <td style={{ padding: '8px 16px' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', width: '100%' }}>
                          {displayText.includes('\n') ? (
                            <textarea
                              rows={2}
                              value={displayText}
                              onChange={(e) => {
                                if (item.translated_text !== undefined && item.translated_text !== null) {
                                  onUpdateSubtitle(item.id, { translated_text: e.target.value });
                                } else {
                                  onUpdateSubtitle(item.id, { text: e.target.value });
                                }
                              }}
                              className="font-khmer"
                              style={{
                                width: '100%',
                                backgroundColor: 'transparent',
                                border: '1px solid rgba(255, 255, 255, 0.12)',
                                outline: 'none',
                                fontSize: '12.5px',
                                letterSpacing: '0.02em',
                                color: isActive ? 'var(--text-bright)' : 'var(--text-primary)',
                                padding: '3px 6px',
                                borderRadius: '4px',
                                resize: 'none',
                                lineHeight: '1.35'
                              }}
                              onFocus={(e) => {
                                e.target.style.backgroundColor = 'var(--bg-base)';
                                e.target.style.boxShadow = '0 0 0 2px var(--accent-primary)';
                              }}
                              onBlur={(e) => {
                                e.target.style.backgroundColor = 'transparent';
                                e.target.style.boxShadow = 'none';
                              }}
                            />
                          ) : (
                            <input
                              type="text"
                              value={displayText}
                              onChange={(e) => {
                                if (item.translated_text !== undefined && item.translated_text !== null) {
                                  onUpdateSubtitle(item.id, { translated_text: e.target.value });
                                } else {
                                  onUpdateSubtitle(item.id, { text: e.target.value });
                                }
                              }}
                              className="font-khmer"
                              style={{
                                width: '100%',
                                backgroundColor: 'transparent',
                                border: 'none',
                                outline: 'none',
                                fontSize: '13px',
                                letterSpacing: '0.02em',
                                color: isActive ? 'var(--text-bright)' : 'var(--text-primary)',
                                padding: '4px 6px',
                                borderRadius: '4px'
                              }}
                              onFocus={(e) => {
                                e.target.style.backgroundColor = 'var(--bg-base)';
                                e.target.style.boxShadow = '0 0 0 2px var(--accent-primary)';
                              }}
                              onBlur={(e) => {
                                e.target.style.backgroundColor = 'transparent';
                                e.target.style.boxShadow = 'none';
                              }}
                            />
                          )}

                          {/* Quick 1-Click Smart Wrap Badge if line is long (> 36 chars) without newline */}
                          {displayText.length > 36 && !displayText.includes('\n') && (
                            <button
                              type="button"
                              onClick={() => {
                                const wrapped = smartWrapKhmerText(displayText, 36);
                                if (item.translated_text !== undefined && item.translated_text !== null) {
                                  onUpdateSubtitle(item.id, { translated_text: wrapped });
                                } else {
                                  onUpdateSubtitle(item.id, { text: wrapped });
                                }
                              }}
                              style={{
                                padding: '2px 6px',
                                borderRadius: '4px',
                                fontSize: '9px',
                                fontWeight: 700,
                                border: '1px solid rgba(245, 158, 11, 0.4)',
                                backgroundColor: 'rgba(245, 158, 11, 0.15)',
                                color: '#fbbf24',
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                                flexShrink: 0
                              }}
                              title={`ប្រយោគនេះវែង (${displayText.length} តួអក្សរ)។ ចុចដើម្បីកាត់ជា ២ ជួរស្វ័យប្រវត្តិ។`}
                            >
                              ✂️ Wrap
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Voice Profile Dropdown */}
                      <td style={{ padding: '8px 16px' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          {(() => {
                            const isMatchingCast = castMembers && castMembers.some((m) => m.name === item.speaker);
                            const selectValue = isMatchingCast ? `cast:${item.speaker}` : (item.gender || 'Female');
                            return (
                              <select
                                value={selectValue}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val.startsWith('cast:')) {
                                    const spkName = val.replace('cast:', '');
                                    const castMatch = castMembers.find((m) => m.name === spkName);
                                    onUpdateSubtitle(item.id, {
                                      speaker: spkName,
                                      gender: castMatch ? castMatch.gender : item.gender
                                    });
                                  } else {
                                    onUpdateSubtitle(item.id, { gender: val, speaker: null });
                                  }
                                }}
                                style={{
                                  backgroundColor: 'var(--bg-base)',
                                  border: '1px solid var(--border-light)',
                                  borderRadius: '6px',
                                  fontSize: '11px',
                                  padding: '3px 8px',
                                  outline: 'none',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  color: item.gender === 'Male' ? '#818cf8'
                                       : item.gender === 'Elder_Male' ? '#fbbf24'
                                       : item.gender === 'Elder_Female' ? '#f472b6'
                                       : item.gender === 'Child' ? '#38bdf8'
                                       : item.gender === 'Deep_Villain' ? '#ef4444'
                                       : '#34d399'
                                }}
                              >
                                {castMembers && castMembers.length > 0 && (
                                  <optgroup label="🎭 Series Cast (តួអង្គថេរ)">
                                    {castMembers.map((m) => (
                                      <option key={m.id} value={`cast:${m.name}`} style={{ color: m.color || '#fff', backgroundColor: '#0f172a' }}>
                                        🎭 {m.name}
                                      </option>
                                    ))}
                                  </optgroup>
                                )}
                                <optgroup label="Standard Voice Profiles">
                                  <option value="Male" style={{ color: '#818cf8', backgroundColor: '#0f172a' }}>
                                    👨 Piseth (Male)
                                  </option>
                                  <option value="Female" style={{ color: '#34d399', backgroundColor: '#0f172a' }}>
                                    👩 Sreymom (Female)
                                  </option>
                                  <option value="Elder_Male" style={{ color: '#fbbf24', backgroundColor: '#0f172a' }}>
                                    👴 លោកតា (Elder Male)
                                  </option>
                                  <option value="Elder_Female" style={{ color: '#f472b6', backgroundColor: '#0f172a' }}>
                                    👵 លោកយាយ (Grandma)
                                  </option>
                                  <option value="Child" style={{ color: '#38bdf8', backgroundColor: '#0f172a' }}>
                                    🧒 កូនក្មេង (Child / Cute)
                                  </option>
                                  <option value="Deep_Villain" style={{ color: '#ef4444', backgroundColor: '#0f172a' }}>
                                    🦹 តួអង្គកាច (Deep Villain)
                                  </option>
                                </optgroup>
                              </select>
                            );
                          })()}
                        </div>
                      </td>

                      {/* Audio Status Column */}
                      <td
                        style={{
                          padding: '8px 12px',
                          textAlign: 'center',
                          fontSize: '12px'
                        }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {item.audio_status === 'generating' ? (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                            <Loader2 size={15} className="animate-spin" style={{ color: 'var(--accent-text)' }} />
                          </div>
                        ) : item.audio_url || item.audio_status === 'ready' ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                            <button
                              onClick={() => onPlayAudioItem(item)}
                              style={{
                                padding: '5px 7px',
                                borderRadius: '6px',
                                border: 'none',
                                backgroundColor: isPlayingThis ? '#10b981' : 'var(--bg-hover)',
                                color: isPlayingThis ? '#fff' : 'var(--accent-text)',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'all 0.15s ease'
                              }}
                              title={isPlayingThis ? 'Playing... Click to stop' : 'Click to preview audio'}
                            >
                              <Volume2 size={13} />
                            </button>
                            <span
                              style={{
                                fontSize: '9px',
                                padding: '1px 5px',
                                borderRadius: '3px',
                                fontWeight: 600,
                                backgroundColor: engineBadge.backgroundColor,
                                color: engineBadge.color,
                                border: engineBadge.border
                              }}
                              title={engineBadge.title}
                            >
                              {engineBadge.label}
                            </span>
                            {item.is_duration_exceeded && (
                              <span
                                style={{
                                  fontSize: '9px',
                                  padding: '1px 5px',
                                  borderRadius: '3px',
                                  fontWeight: 600,
                                  backgroundColor: 'rgba(239, 68, 68, 0.2)',
                                  color: '#f87171',
                                  border: '1px solid rgba(239, 68, 68, 0.35)',
                                  cursor: onAutoSpeedFit ? 'pointer' : 'default'
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onAutoSpeedFit) onAutoSpeedFit('single', item.id);
                                }}
                                title="Speech duration exceeds subtitle slot. Click to Auto Speed-Fit."
                              >
                                ⚡ Exceeded
                              </span>
                            )}
                            {overlapMap[item.id] && (
                              <span
                                style={{
                                  fontSize: '9px',
                                  padding: '1px 5px',
                                  borderRadius: '3px',
                                  fontWeight: 600,
                                  backgroundColor: 'rgba(245, 158, 11, 0.2)',
                                  color: '#fbbf24',
                                  border: '1px solid rgba(245, 158, 11, 0.35)',
                                  cursor: onAutoFixOverlaps ? 'pointer' : 'default'
                                }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onAutoFixOverlaps) onAutoFixOverlaps();
                                }}
                                title={`Audio overlaps line #${overlapMap[item.id].nextIndex} by ${overlapMap[item.id].overlapSec}s. Click to auto-align.`}
                              >
                                ⚠️ +{overlapMap[item.id].overlapSec}s
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => handleRetrySingle(item, e)}
                              disabled={isGeneratingAudio}
                              style={{
                                padding: '4px 5px',
                                borderRadius: '5px',
                                border: '1px solid var(--border-light)',
                                backgroundColor: 'transparent',
                                color: 'var(--text-muted)',
                                cursor: isGeneratingAudio ? 'not-allowed' : 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'all 0.15s ease'
                              }}
                              title={`Re-generate voice (${ttsEngine === 'mms-offline' ? '⚡ Offline' : '🌐 Online'})`}
                            >
                              <RotateCcw size={11} />
                            </button>
                          </div>
                        ) : isError ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                            <span
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                padding: '2px 5px',
                                borderRadius: '4px',
                                fontSize: '10px',
                                fontWeight: 600,
                                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                                color: '#f87171',
                                border: '1px solid rgba(239, 68, 68, 0.3)'
                              }}
                              title="Audio generation failed"
                            >
                              <AlertCircle size={11} /> Error
                            </span>
                            <button
                              type="button"
                              onClick={(e) => handleRetrySingle(item, e)}
                              disabled={isGeneratingAudio}
                              style={{
                                padding: '3px 4px',
                                borderRadius: '4px',
                                border: '1px solid rgba(239, 68, 68, 0.35)',
                                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                                color: '#fca5a5',
                                cursor: isGeneratingAudio ? 'not-allowed' : 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                transition: 'all 0.15s ease'
                              }}
                              onMouseEnter={(e) => {
                                if (!isGeneratingAudio) {
                                  e.currentTarget.style.backgroundColor = '#ef4444';
                                  e.currentTarget.style.color = '#fff';
                                }
                              }}
                              onMouseLeave={(e) => {
                                if (!isGeneratingAudio) {
                                  e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.1)';
                                  e.currentTarget.style.color = '#fca5a5';
                                }
                              }}
                              title={`Retry voice generation (${ttsEngine === 'mms-offline' ? '⚡ Offline' : '🌐 Online'})`}
                            >
                              <RotateCcw size={11} />
                            </button>
                          </div>
                        ) : (
                          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={(e) => handleRetrySingle(item, e)}
                              disabled={isGeneratingAudio}
                              style={{
                                padding: '3px 6px',
                                borderRadius: '4px',
                                border: '1px solid var(--border-light)',
                                backgroundColor: 'var(--bg-hover)',
                                color: 'var(--text-muted)',
                                cursor: isGeneratingAudio ? 'not-allowed' : 'pointer',
                                fontSize: '10px',
                                fontWeight: 500,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                transition: 'all 0.15s ease'
                              }}
                              title={`Generate audio for this line (${ttsEngine === 'mms-offline' ? '⚡ Offline MMS' : '🌐 Online Cloud'})`}
                            >
                              <Volume2 size={11} style={{ color: item.gender === 'Female' ? '#f472b6' : '#818cf8' }} />
                              <span>Dub</span>
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
