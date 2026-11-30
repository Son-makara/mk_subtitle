import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import {
  Sparkles,
  AudioWaveform,
  Trash2,
  Volume2,
  VolumeX,
  Loader2,
  Mic,
  MicOff,
  Music,
  CheckCircle2,
  Compass,
  Repeat,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Languages,
  Clock,
  Upload,
  Plus,
  FileAudio,
  Crosshair,
  X,
  Sliders,
  ScanText
} from 'lucide-react';
import { formatTime } from '../utils/time_formatter';
import { computeAudioOverlaps } from '../utils/audio_aligner';

export default function TimelineEditor({
  subtitles,
  selectedIds,
  onSelectIds,
  currentTime,
  onSeekTime,
  totalDuration,
  isPlaying = false,
  onTranscribeClick,
  onUpdateSubtitle,
  onClearTrack,
  onPlayAudioItem,
  playingAudioId,
  isTranscribing,
  onRemoveVocalsClick,
  isRemovingVocals,
  hasCleanBgm,
  cleanBgmFilename,
  cleanBgmTitle,
  onUploadCustomBgm,
  onRemoveBgm,
  isUploadingBgm = false,
  onToggleCleanBgm,
  cleanBgmEnabled,
  bgmVolume,
  onBgmVolumeChange,
  hasVideoLoaded,
  onAutoFixOverlaps,
  onResetAudioAlignment,
  castMembers = [],
  onOpenCastModal,
  onAutoSpeedFit,
  isSpeedFitting = false,
  onTranscribeRange,
  onAddSubtitleAtRange,
  onOpenAudioMixer,
  onOpenHardsubOcr,
  subSettings,
  onUpdateSubSettings
}) {
  const [zoom, setZoom] = useState(100);
  const [isMutedA1, setIsMutedA1] = useState(false);
  const containerRef = useRef(null);
  const timelineRef = useRef(null);
  const bgmFileInputRef = useRef(null);
  const [resizingItem, setResizingItem] = useState(null);
  const [draggingAudioItem, setDraggingAudioItem] = useState(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [followPlayhead, setFollowPlayhead] = useState(true);
  const [isLooping, setIsLooping] = useState(false);

  // 🎯 Range Selection for STT and Trimming
  const [timelineRange, setTimelineRange] = useState(null); // { start: float, end: float }
  const [isSelectingRange, setIsSelectingRange] = useState(false);
  const [rangeAnchor, setRangeAnchor] = useState(null);
  const [rangeModeActive, setRangeModeActive] = useState(false);
  const [resizingRangeEdge, setResizingRangeEdge] = useState(null); // 'start' | 'end' | null

  // Compute audio speech collisions / overlaps
  const { overlapMap, totalOverlaps } = useMemo(() => {
    return computeAudioOverlaps(subtitles);
  }, [subtitles]);

  const exceededCount = useMemo(() => {
    return subtitles.filter((s) => s.audio_url && s.is_duration_exceeded).length;
  }, [subtitles]);

  const duration = Math.max(totalDuration || 45.10, 10);

  // Time ruler ticks calculation (adaptive for short clips up to 1h+ full movies)
  const getRulerTicks = () => {
    let tickInterval = 5;
    if (duration > 3600) {
      tickInterval = zoom >= 400 ? 15 : zoom >= 200 ? 30 : 60;
    } else if (duration > 1200) {
      tickInterval = zoom >= 400 ? 5 : zoom >= 200 ? 15 : 30;
    } else if (duration > 300) {
      tickInterval = zoom >= 400 ? 2 : zoom >= 200 ? 5 : 10;
    } else {
      tickInterval = zoom >= 400 ? 1 : zoom >= 200 ? 2 : 5;
    }
    const ticks = [];
    for (let t = 0; t <= duration + tickInterval; t += tickInterval) {
      ticks.push(t);
    }
    return ticks;
  };

  // Precise calculation of target timestamp from mouse X coordinate
  const calculateTimeFromX = useCallback(
    (clientX) => {
      if (!timelineRef.current) return 0;
      const rect = timelineRef.current.getBoundingClientRect();
      const clickX = clientX - rect.left;
      const percentage = Math.max(0, Math.min(1, clickX / rect.width));
      return parseFloat((percentage * duration).toFixed(3));
    },
    [duration]
  );

  // MouseDown starts continuous scrubbing on timeline or playhead, or range selection with Shift / Range Mode
  const handleTimelineMouseDown = (e) => {
    if (e.target.closest('button') || e.target.closest('.resize-handle') || e.target.closest('.range-handle')) return;
    
    // If Shift key is held OR Range Selection Mode is active:
    if (e.shiftKey || rangeModeActive) {
      e.preventDefault();
      const clickedTime = calculateTimeFromX(e.clientX);
      setIsSelectingRange(true);
      setRangeAnchor(clickedTime);
      setTimelineRange({ start: clickedTime, end: clickedTime });
      return;
    }

    setIsScrubbing(true);
    const targetTime = calculateTimeFromX(e.clientX);
    onSeekTime(targetTime);
  };

  // Resize start supporting both left ('left') and right ('right') trimming
  const handleResizeStart = (item, edge, e) => {
    e.stopPropagation();
    setResizingItem({
      id: item.id,
      edge: edge || 'right',
      startX: e.clientX,
      origStart: item.start_time,
      origEnd: item.end_time
    });
  };

  // Continuous scrubbing, subtitle trimming & audio sliding event listeners
  useEffect(() => {
    const handleGlobalMouseMove = (e) => {
      if (isSelectingRange && rangeAnchor !== null) {
        const currTime = calculateTimeFromX(e.clientX);
        const s = Math.min(rangeAnchor, currTime);
        const eTime = Math.max(rangeAnchor, currTime);
        setTimelineRange({
          start: parseFloat(s.toFixed(2)),
          end: parseFloat(eTime.toFixed(2))
        });
      } else if (resizingRangeEdge) {
        const currTime = calculateTimeFromX(e.clientX);
        setTimelineRange((prev) => {
          if (!prev) return null;
          if (resizingRangeEdge === 'start') {
            const nextStart = Math.min(prev.end - 0.2, Math.max(0, currTime));
            return { start: parseFloat(nextStart.toFixed(2)), end: prev.end };
          } else {
            const nextEnd = Math.max(prev.start + 0.2, Math.min(duration, currTime));
            return { start: prev.start, end: parseFloat(nextEnd.toFixed(2)) };
          }
        });
      } else if (isScrubbing) {
        const targetTime = calculateTimeFromX(e.clientX);
        onSeekTime(targetTime);
      } else if (resizingItem && timelineRef.current) {
        const rect = timelineRef.current.getBoundingClientRect();
        const deltaSec = ((e.clientX - resizingItem.startX) / rect.width) * duration;
        const targetSub = subtitles.find((s) => s.id === resizingItem.id);
        if (targetSub) {
          if (resizingItem.edge === 'left') {
            const newStart = Math.min(targetSub.end_time - 0.3, Math.max(0, resizingItem.origStart + deltaSec));
            onUpdateSubtitle(resizingItem.id, { start_time: parseFloat(newStart.toFixed(2)) });
          } else {
            const newEnd = Math.max(targetSub.start_time + 0.3, resizingItem.origEnd + deltaSec);
            onUpdateSubtitle(resizingItem.id, { end_time: parseFloat(newEnd.toFixed(2)) });
          }
        }
      } else if (draggingAudioItem && timelineRef.current) {
        const rect = timelineRef.current.getBoundingClientRect();
        const deltaSec = ((e.clientX - draggingAudioItem.startX) / rect.width) * duration;
        const targetSub = subtitles.find((s) => s.id === draggingAudioItem.id);
        if (targetSub) {
          const dur = targetSub.audio_duration || Math.max(0.5, targetSub.end_time - targetSub.start_time);
          const newStart = Math.max(0, parseFloat((draggingAudioItem.origAudioStart + deltaSec).toFixed(2)));
          const newEnd = parseFloat((newStart + dur).toFixed(2));
          onUpdateSubtitle(draggingAudioItem.id, {
            audio_start: newStart,
            audio_end: newEnd
          });
        }
      }
    };

    const handleGlobalMouseUp = () => {
      if (isSelectingRange) {
        setIsSelectingRange(false);
        setTimelineRange((prev) => {
          if (prev && prev.end - prev.start < 0.25) {
            return null;
          }
          return prev;
        });
      }
      if (resizingRangeEdge) setResizingRangeEdge(null);
      if (isScrubbing) setIsScrubbing(false);
      if (resizingItem) setResizingItem(null);
      if (draggingAudioItem) setDraggingAudioItem(null);
    };

    if (isScrubbing || resizingItem || draggingAudioItem || isSelectingRange || resizingRangeEdge) {
      window.addEventListener('mousemove', handleGlobalMouseMove);
      window.addEventListener('mouseup', handleGlobalMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [
    isScrubbing,
    resizingItem,
    draggingAudioItem,
    isSelectingRange,
    rangeAnchor,
    resizingRangeEdge,
    subtitles,
    duration,
    calculateTimeFromX,
    onSeekTime,
    onUpdateSubtitle
  ]);

  // Follow Playhead Auto-Scroll
  useEffect(() => {
    if (!followPlayhead || isScrubbing || !containerRef.current || !timelineRef.current) return;
    const container = containerRef.current;
    const timeline = timelineRef.current;

    const totalWidth = timeline.clientWidth;
    const playheadPx = (currentTime / duration) * totalWidth;

    const viewportLeft = container.scrollLeft;
    const viewportWidth = container.clientWidth;
    const viewportRight = viewportLeft + viewportWidth;

    // Center smoothly when playhead is approaching viewport boundaries
    if (playheadPx > viewportRight - 110 || playheadPx < viewportLeft + 40) {
      const targetScroll = Math.max(0, playheadPx - viewportWidth * 0.35);
      container.scrollTo({
        left: targetScroll,
        behavior: 'smooth'
      });
    }
  }, [currentTime, followPlayhead, duration, isScrubbing]);

  // Loop Selection (🔁) Mode
  useEffect(() => {
    if (!isLooping || selectedIds.length === 0) return;
    const selectedItems = subtitles.filter((s) => selectedIds.includes(s.id));
    if (selectedItems.length === 0) return;

    const minStart = Math.min(...selectedItems.map((s) => s.start_time));
    const maxEnd = Math.max(...selectedItems.map((s) => s.end_time));

    // When playhead reaches or passes maxEnd, loop back to minStart
    if (currentTime >= maxEnd || currentTime < minStart - 0.2) {
      onSeekTime(minStart);
    }
  }, [currentTime, isLooping, selectedIds, subtitles, onSeekTime]);

  // Ctrl + Mouse Wheel Smooth Zoom
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleWheel = (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 30 : -30;
        setZoom((prev) => Math.max(100, Math.min(800, prev + delta)));
      }
    };

    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      container.removeEventListener('wheel', handleWheel);
    };
  }, []);

  // Frame Stepping & Quick Navigation Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      const tag = e.target.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const step = e.shiftKey ? 1.0 : 0.1;
        onSeekTime(Math.max(0, currentTime - step));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 1.0 : 0.1;
        onSeekTime(Math.min(duration, currentTime + step));
      } else if (e.key === 'Home') {
        e.preventDefault();
        onSeekTime(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        onSeekTime(duration);
      } else if (e.key === 'l' || e.key === 'L') {
        if (!e.ctrlKey && !e.metaKey && selectedIds.length > 0) {
          e.preventDefault();
          setIsLooping((prev) => !prev);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [currentTime, duration, onSeekTime, selectedIds]);

  const handleBgmFileSelect = (e) => {
    const file = e.target.files && e.target.files[0];
    if (file && onUploadCustomBgm) {
      onUploadCustomBgm(file);
    }
    if (e.target) e.target.value = '';
  };

  const selectedCount = selectedIds.length;

  return (
    <div
      style={{
        borderTop: '1px solid var(--border-color)',
        backgroundColor: 'var(--bg-panel)',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 -10px 30px -15px rgba(0,0,0,0.5)',
        zIndex: 20,
        flexShrink: 0
      }}
    >
      {/* Hidden File Input for Custom Background Music */}
      <input
        type="file"
        ref={bgmFileInputRef}
        accept="audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg"
        style={{ display: 'none' }}
        onChange={handleBgmFileSelect}
      />
      {/* Top Timeline Bar Controls */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '6px 16px',
          borderBottom: '1px solid var(--border-color)',
          backgroundColor: 'var(--bg-base)',
          fontSize: '12px'
        }}
      >
        {/* Left Side: Title & Zoom & Speed */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <span style={{ fontWeight: 600, color: 'var(--text-bright)', fontSize: '13px' }}>
            Timeline Editor
          </span>
          <div style={{ height: '14px', width: '1px', backgroundColor: 'var(--border-light)' }} />

          {/* Zoom Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ color: 'var(--text-secondary)' }}>Zoom:</span>
            <button
              onClick={() => setZoom((z) => Math.max(100, z - 50))}
              className="btn-secondary"
              style={{ padding: '2px 5px', borderRadius: '4px', display: 'flex', alignItems: 'center' }}
              title="Zoom Out (or Ctrl + Wheel Down)"
            >
              <ZoomOut size={12} />
            </button>
            <input
              type="range"
              min="100"
              max="800"
              step="10"
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              style={{
                width: '76px',
                accentColor: 'var(--accent-primary)',
                cursor: 'pointer'
              }}
            />
            <button
              onClick={() => setZoom((z) => Math.min(800, z + 50))}
              className="btn-secondary"
              style={{ padding: '2px 5px', borderRadius: '4px', display: 'flex', alignItems: 'center' }}
              title="Zoom In (or Ctrl + Wheel Up)"
            >
              <ZoomIn size={12} />
            </button>
            <button
              onClick={() => setZoom(100)}
              className="btn-secondary"
              style={{ padding: '2px 6px', fontSize: '10px', borderRadius: '4px' }}
              title="Fit entire timeline into view (100%)"
            >
              Fit
            </button>
            <span
              style={{
                fontSize: '11px',
                color: 'var(--text-muted)',
                fontFamily: 'monospace',
                width: '32px'
              }}
            >
              {zoom}%
            </span>
          </div>

          <div style={{ height: '14px', width: '1px', backgroundColor: 'var(--border-light)' }} />

          {/* Follow Playhead Toggle */}
          <button
            onClick={() => setFollowPlayhead(!followPlayhead)}
            style={{
              padding: '3px 8px',
              borderRadius: '4px',
              border: followPlayhead ? '1px solid #3b82f6' : '1px solid var(--border-light)',
              backgroundColor: followPlayhead ? 'rgba(59, 130, 246, 0.2)' : 'var(--bg-base)',
              color: followPlayhead ? '#60a5fa' : 'var(--text-muted)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 500,
              transition: 'all 0.15s ease'
            }}
            title="Auto-scroll timeline to keep playhead visible during playback"
          >
            <Compass size={12} style={{ color: followPlayhead ? '#60a5fa' : 'inherit' }} />
            <span>Follow</span>
          </button>

          {/* Loop Selection Toggle */}
          {selectedCount > 0 && (
            <button
              onClick={() => setIsLooping(!isLooping)}
              style={{
                padding: '3px 8px',
                borderRadius: '4px',
                border: isLooping ? '1px solid #10b981' : '1px solid var(--border-light)',
                backgroundColor: isLooping ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-base)',
                color: isLooping ? '#34d399' : 'var(--text-muted)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '11px',
                fontWeight: 500,
                transition: 'all 0.15s ease'
              }}
              title="Continuously loop playback of selected subtitle line (Shortcut: Press L)"
            >
              <Repeat size={12} style={{ color: isLooping ? '#34d399' : 'inherit' }} />
              <span>Loop ({selectedCount})</span>
            </button>
          )}

          {/* 🎯 Range STT Mode Toggle Button */}
          <button
            type="button"
            onClick={() => setRangeModeActive(!rangeModeActive)}
            style={{
              padding: '3px 8px',
              borderRadius: '4px',
              border: rangeModeActive ? '1px solid #38bdf8' : '1px solid var(--border-light)',
              backgroundColor: rangeModeActive ? 'rgba(56, 189, 248, 0.2)' : 'var(--bg-base)',
              color: rangeModeActive ? '#38bdf8' : 'var(--text-muted)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '11px',
              fontWeight: 600,
              boxShadow: rangeModeActive ? '0 0 8px rgba(56, 189, 248, 0.4)' : 'none',
              transition: 'all 0.15s ease'
            }}
            title="🎯 Select Timeline Range for STT: Click and drag across any timeline region (or hold Shift + Drag anytime) to transcribe missing speech with Whisper"
          >
            <Crosshair size={12} style={{ color: rangeModeActive ? '#38bdf8' : 'inherit' }} />
            <span>Range STT</span>
          </button>

          {/* Quick Active Range Pill in Header */}
          {timelineRange && timelineRange.end > timelineRange.start && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '2px 6px',
                borderRadius: '4px',
                backgroundColor: 'rgba(56, 189, 248, 0.15)',
                border: '1px solid rgba(56, 189, 248, 0.4)'
              }}
            >
              <span style={{ fontSize: '10px', color: '#38bdf8', fontWeight: 600, fontFamily: 'monospace' }}>
                {formatTime(timelineRange.start)} - {formatTime(timelineRange.end)} ({parseFloat((timelineRange.end - timelineRange.start).toFixed(1))}s)
              </span>
              <button
                type="button"
                onClick={() => {
                  if (onTranscribeRange) {
                    onTranscribeRange(timelineRange.start, timelineRange.end);
                  }
                }}
                disabled={isTranscribing}
                style={{
                  padding: '2px 7px',
                  fontSize: '10px',
                  fontWeight: 700,
                  borderRadius: '3px',
                  border: 'none',
                  backgroundColor: isTranscribing ? '#0284c7' : '#0ea5e9',
                  color: '#fff',
                  cursor: isTranscribing ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px'
                }}
                title="Transcribe speech in this range with Whisper AI"
              >
                {isTranscribing ? <Loader2 size={10} className="animate-spin" /> : <Mic size={10} />}
                <span>Transcribe</span>
              </button>
              <button
                type="button"
                onClick={() => setTimelineRange(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '0 2px',
                  display: 'flex',
                  alignItems: 'center'
                }}
                title="Clear selected range"
              >
                <X size={11} />
              </button>
            </div>
          )}

          {/* Re-transcribe Single Selected Subtitle Item */}
          {selectedCount === 1 && !timelineRange && (
            <button
              type="button"
              onClick={() => {
                const item = subtitles.find((s) => selectedIds.includes(s.id));
                if (item && onTranscribeRange) {
                  onTranscribeRange(item.start_time, item.end_time);
                }
              }}
              disabled={isTranscribing}
              style={{
                padding: '2px 7px',
                borderRadius: '4px',
                fontSize: '10px',
                fontWeight: 600,
                border: '1px solid rgba(14, 165, 233, 0.4)',
                backgroundColor: 'rgba(14, 165, 233, 0.12)',
                color: '#38bdf8',
                cursor: isTranscribing ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
              title="Transcribe / Re-transcribe this selected subtitle line with Whisper AI"
            >
              {isTranscribing ? <Loader2 size={10} className="animate-spin" /> : <Mic size={10} />}
              <span>STT Line</span>
            </button>
          )}

          {/* Speed control when items selected */}
          {selectedCount > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                paddingLeft: '14px',
                borderLeft: '1px solid var(--border-light)'
              }}
            >
              <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Speed:</span>
              <input
                type="number"
                step="0.1"
                min="0.5"
                max="2.5"
                value={(() => {
                  const firstSelected = subtitles.find((s) => selectedIds.includes(s.id));
                  return firstSelected && firstSelected.speed !== undefined ? firstSelected.speed : 1;
                })()}
                onChange={(e) => {
                  const spd = parseFloat(e.target.value);
                  if (!isNaN(spd)) {
                    selectedIds.forEach((id) => onUpdateSubtitle(id, { speed: spd }));
                  }
                }}
                style={{
                  backgroundColor: 'var(--bg-base)',
                  border: '1px solid var(--border-light)',
                  color: 'var(--text-primary)',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontSize: '11px',
                  width: '46px',
                  textAlign: 'center',
                  outline: 'none'
                }}
              />
              <span style={{ fontSize: '11px', color: 'var(--accent-text)' }}>
                ({selectedCount} items)
              </span>
            </div>
          )}
        </div>

        {/* Right Side: Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          {subtitles.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '10px',
                marginRight: '2px',
                backgroundColor: 'var(--bg-base)',
                padding: '2px 8px',
                borderRadius: '5px',
                border: '1px solid var(--border-light)'
              }}
            >
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#60a5fa', fontWeight: 600 }}
                title="Detected Male voices"
              >
                <span style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: '#3b82f6' }} />
                {subtitles.filter((s) => s.gender === 'Male').length} Male
              </span>
              <span style={{ color: 'var(--border-light)' }}>•</span>
              <span
                style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#34d399', fontWeight: 600 }}
                title="Detected Female voices"
              >
                <span style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: '#10b981' }} />
                {subtitles.filter((s) => s.gender === 'Female' || !s.gender).length} Female
              </span>
              {subtitles.some((s) => s.gender && !['Male', 'Female'].includes(s.gender)) && (
                <>
                  <span style={{ color: 'var(--border-light)' }}>•</span>
                  <span style={{ color: '#fbbf24', fontWeight: 600 }} title="Elder, Child and Villain characters">
                    🎭 {subtitles.filter((s) => s.gender && !['Male', 'Female'].includes(s.gender)).length} Custom
                  </span>
                </>
              )}
              {onOpenCastModal && (
                <>
                  <span style={{ color: 'var(--border-light)' }}>•</span>
                  <button
                    type="button"
                    onClick={onOpenCastModal}
                    style={{
                      padding: '1px 6px',
                      fontSize: '9.5px',
                      fontWeight: 600,
                      borderRadius: '4px',
                      border: '1px solid rgba(124, 58, 237, 0.4)',
                      backgroundColor: 'rgba(124, 58, 237, 0.15)',
                      color: '#c4b5fd',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px'
                    }}
                    title="Series Cast Manager: Character personas across episodes"
                  >
                    🎭 Cast ({castMembers.length})
                  </button>
                </>
              )}
            </div>
          )}

          {/* 🎯 Lip-Sync Snap Button (Direct Sync with Video) */}
          {subtitles.some((it) => it.audio_url || it.audio_status === 'ready') && onResetAudioAlignment && (
            <button
              onClick={onResetAudioAlignment}
              style={{
                padding: '2px 8px',
                borderRadius: '5px',
                fontSize: '10px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                border: '1px solid #3b82f6',
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                color: '#60a5fa',
                boxShadow: '0 1px 4px rgba(59, 130, 246, 0.25)',
                transition: 'all 0.15s ease'
              }}
              title="🎯 Snap Audio to Video (Strict Lip-Sync): Resets all audio start times to match character speech on screen exactly"
            >
              <Compass size={11} style={{ color: '#60a5fa' }} />
              <span>Lip-Sync</span>
            </button>
          )}

          {/* Audio Overlap Warning & Auto-Align (Ripple) Button */}
          {subtitles.some((it) => it.audio_url || it.audio_status === 'ready') && onAutoFixOverlaps && (
            <button
              onClick={onAutoFixOverlaps}
              style={{
                padding: '2px 8px',
                borderRadius: '5px',
                fontSize: '10px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                border: totalOverlaps > 0 ? '1px solid #f59e0b' : '1px solid var(--border-light)',
                backgroundColor: totalOverlaps > 0 ? 'rgba(245, 158, 11, 0.2)' : 'var(--bg-base)',
                color: totalOverlaps > 0 ? '#fbbf24' : 'var(--text-secondary)',
                boxShadow: totalOverlaps > 0 ? '0 1px 4px rgba(245, 158, 11, 0.3)' : 'none',
                transition: 'all 0.15s ease'
              }}
              title={
                totalOverlaps > 0
                  ? `${totalOverlaps} speech lines overlap! Click to auto-chain sequentially (Note: this pushes audio into future lines).`
                  : 'Re-align voice tracks sequentially (Ripple chaining)'
              }
            >
              <Sparkles size={11} style={{ color: totalOverlaps > 0 ? '#fbbf24' : 'inherit' }} />
              {totalOverlaps > 0 ? (
                <span>⚠️ {totalOverlaps} Ripple Align</span>
              ) : (
                <span>Ripple Align</span>
              )}
            </button>
          )}

          {/* ⚡ Auto Speed-Stretch Fit Button */}
          {subtitles.some((it) => it.audio_url || it.audio_status === 'ready') && onAutoSpeedFit && (
            <button
              onClick={() => onAutoSpeedFit('exceeded')}
              disabled={isSpeedFitting}
              style={{
                padding: '2px 8px',
                borderRadius: '5px',
                fontSize: '10px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: isSpeedFitting ? 'not-allowed' : 'pointer',
                border: exceededCount > 0 || totalOverlaps > 0 ? '1px solid #10b981' : '1px solid var(--border-light)',
                backgroundColor: exceededCount > 0 || totalOverlaps > 0 ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-base)',
                color: exceededCount > 0 || totalOverlaps > 0 ? '#34d399' : 'var(--text-secondary)',
                boxShadow: exceededCount > 0 || totalOverlaps > 0 ? '0 1px 4px rgba(16, 185, 129, 0.25)' : 'none',
                transition: 'all 0.15s ease'
              }}
              title="Auto Pitch-Preserved Speed-Stretch: Accelerate audio tempo to fit inside subtitle slots without shifting timing"
            >
              {isSpeedFitting ? <Loader2 size={11} className="animate-spin" /> : <Clock size={11} />}
              <span>
                {isSpeedFitting
                  ? 'Fitting...'
                  : exceededCount > 0 || totalOverlaps > 0
                  ? `Speed-Fit (${exceededCount || totalOverlaps})`
                  : 'Speed-Fit'}
              </span>
            </button>
          )}

          {/* UVR Vocal Removal Button */}
          <button
            onClick={onRemoveVocalsClick}
            disabled={isRemovingVocals || !hasVideoLoaded}
            style={{
              padding: '2px 9px',
              borderRadius: '5px',
              fontSize: '10px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: isRemovingVocals || !hasVideoLoaded ? 'not-allowed' : 'pointer',
              opacity: isRemovingVocals || !hasVideoLoaded ? 0.65 : 1,
              border: 'none',
              backgroundColor: isRemovingVocals ? '#4f46e5' : hasCleanBgm ? '#4338ca' : '#6366f1',
              color: '#fff',
              boxShadow: '0 1px 4px rgba(99, 102, 241, 0.35)',
              transition: 'all 0.15s ease'
            }}
            title="Erase original dialogue speech and keep clean background music & effects using UVR AI"
          >
            {isRemovingVocals ? (
              <Loader2 size={11} className="animate-spin" />
            ) : hasCleanBgm ? (
              <CheckCircle2 size={11} style={{ color: '#a5b4fc' }} />
            ) : (
              <MicOff size={11} />
            )}
            {isRemovingVocals ? 'Removing...' : hasCleanBgm ? 'Vocals Erased' : 'UVR Vocals'}
          </button>

          {/* Upload Custom BGM Button */}
          <button
            type="button"
            onClick={() => bgmFileInputRef.current && bgmFileInputRef.current.click()}
            disabled={isUploadingBgm}
            style={{
              padding: '2px 8px',
              borderRadius: '5px',
              fontSize: '10px',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              cursor: isUploadingBgm ? 'not-allowed' : 'pointer',
              border: hasCleanBgm ? '1px solid rgba(139, 92, 246, 0.4)' : '1px solid rgba(99, 102, 241, 0.4)',
              backgroundColor: hasCleanBgm ? 'rgba(139, 92, 246, 0.15)' : 'rgba(99, 102, 241, 0.12)',
              color: hasCleanBgm ? '#c4b5fd' : '#a5b4fc',
              transition: 'all 0.15s ease'
            }}
            title="Upload custom MP3, WAV or M4A music track into Timeline Track B1"
          >
            {isUploadingBgm ? <Loader2 size={11} className="animate-spin" /> : <Music size={11} />}
            <span>{isUploadingBgm ? 'Uploading...' : hasCleanBgm ? '🎵 Replace BGM' : '🎵 Add BGM'}</span>
          </button>

          {/* 🎚️ Multi-Track Audio Mixer Button */}
          {onOpenAudioMixer && (
            <button
              type="button"
              onClick={onOpenAudioMixer}
              style={{
                padding: '2px 8px',
                borderRadius: '5px',
                fontSize: '10px',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'pointer',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                backgroundColor: 'rgba(56, 189, 248, 0.15)',
                color: '#38bdf8',
                boxShadow: '0 1px 4px rgba(56, 189, 248, 0.25)',
                transition: 'all 0.15s ease'
              }}
              title="Open Multi-Track Audio Mixer (DAW Channel Faders, Ducking, Presets)"
            >
              <Sliders size={11} />
              <span>🎚️ Audio Mixer</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Timeline Scrollable Canvas */}
      <div
        ref={containerRef}
        className="custom-scrollbar"
        style={{
          overflowX: 'auto',
          overflowY: 'hidden',
          backgroundColor: 'var(--bg-base)',
          position: 'relative',
          height: '220px'
        }}
      >
        <div
          ref={timelineRef}
          onMouseDown={handleTimelineMouseDown}
          style={{
            height: '100%',
            position: 'relative',
            width: `${zoom}%`,
            minWidth: '100%',
            display: 'flex',
            flexDirection: 'column',
            padding: '2px 0',
            cursor: 'crosshair'
          }}
        >
          {/* Time Ruler (Interactive Scrubbing) */}
          <div
            onMouseDown={(e) => {
              e.stopPropagation();
              handleTimelineMouseDown(e);
            }}
            style={{
              height: '22px',
              borderBottom: '1px solid var(--border-color)',
              position: 'relative',
              userSelect: 'none',
              cursor: 'ew-resize',
              backgroundColor: 'rgba(0,0,0,0.12)'
            }}
          >
            {getRulerTicks().map((sec) => {
              const leftPercent = (sec / duration) * 100;
              return (
                <div
                  key={sec}
                  style={{
                    position: 'absolute',
                    left: `${leftPercent}%`,
                    top: 0,
                    bottom: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    pointerEvents: 'none'
                  }}
                >
                  <span
                    style={{
                      fontSize: '9px',
                      fontFamily: 'monospace',
                      color: 'var(--text-muted)',
                      transform: 'translateX(-50%)'
                    }}
                  >
                    {formatTime(sec)}
                  </span>
                  <div style={{ height: '4px', width: '1px', backgroundColor: 'var(--border-light)' }} />
                </div>
              );
            })}
          </div>

          {/* Red Playhead Line with Smooth Drag Scrubbing & Floating Timestamp */}
          <div
            onMouseDown={(e) => {
              e.stopPropagation();
              setIsScrubbing(true);
            }}
            style={{
              position: 'absolute',
              left: `${(currentTime / duration) * 100}%`,
              top: 0,
              bottom: 0,
              width: '4px',
              marginLeft: '-2px',
              backgroundColor: '#ef4444',
              zIndex: 60,
              cursor: 'ew-resize',
              pointerEvents: 'auto',
              boxShadow: '0 0 8px rgba(239, 68, 68, 0.9)'
            }}
            title="Drag playhead to scrub timeline"
          >
            {/* Playhead Diamond Handle */}
            <div
              style={{
                position: 'absolute',
                top: 0,
                left: '-4px',
                width: '12px',
                height: '12px',
                backgroundColor: '#ef4444',
                transform: 'rotate(45deg)',
                borderRadius: '2px',
                boxShadow: '0 2px 6px rgba(0,0,0,0.5)',
                cursor: 'ew-resize'
              }}
            />

            {/* Real-time floating timestamp badge while scrubbing */}
            {isScrubbing && (
              <div
                style={{
                  position: 'absolute',
                  top: '-24px',
                  left: '50%',
                  transform: 'translateX(-50%)',
                  backgroundColor: '#ef4444',
                  color: '#ffffff',
                  fontSize: '10px',
                  fontWeight: 700,
                  fontFamily: 'monospace',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.6)',
                  pointerEvents: 'none',
                  zIndex: 70
                }}
              >
                {formatTime(currentTime)}
              </div>
            )}
          </div>

          {/* Track T1 (Text Subtitles) */}
          <div
            style={{
              height: '44px',
              marginTop: '4px',
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              position: 'relative',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            {/* Sticky T1 Badge */}
            <div
              style={{
                position: 'sticky',
                left: '8px',
                fontSize: '10px',
                fontWeight: 600,
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--bg-base)',
                padding: '2px 6px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                zIndex: 30,
                boxShadow: '0 2px 4px rgba(0, 0, 0, 0.3)',
                pointerEvents: 'auto'
              }}
            >
              T1
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onClearTrack('T1');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 0
                }}
                title="Clear all subtitles from T1 track"
              >
                <Trash2 size={10} />
              </button>
            </div>

            {/* Subtitle Blocks on T1 */}
            {subtitles.map((item) => {
              const left = (item.start_time / duration) * 100;
              const width = Math.max(0.4, ((item.end_time - item.start_time) / duration) * 100);
              const isSelected = selectedIds.includes(item.id);
              const isMale = item.gender === 'Male';

              return (
                <div
                  key={item.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (e.ctrlKey || e.metaKey) {
                      onSelectIds((prev) =>
                        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
                      );
                    } else {
                      onSelectIds([item.id]);
                    }
                    onSeekTime(item.start_time);
                  }}
                  className="font-khmer"
                  style={{
                    position: 'absolute',
                    left: `${left}%`,
                    width: `${width}%`,
                    top: '4px',
                    bottom: '4px',
                    backgroundColor: isSelected
                      ? (isMale ? '#2563eb' : '#10b981')
                      : (isMale ? '#1d4ed8' : '#047857'),
                    border: isSelected
                      ? (isMale ? '1px solid #93c5fd' : '1px solid #6ee7b7')
                      : (isMale ? '1px solid #3b82f6' : '1px solid #059669'),
                    borderRadius: '4px',
                    color: '#fff',
                    fontSize: '10px',
                    padding: '0 6px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    overflow: 'hidden',
                    whiteSpace: 'nowrap',
                    textOverflow: 'ellipsis',
                    cursor: 'pointer',
                    boxShadow: isSelected ? '0 0 0 2px #fff, 0 4px 6px rgba(0, 0, 0, 0.3)' : 'none',
                    zIndex: isSelected ? 20 : 10,
                    userSelect: 'none'
                  }}
                  title={`[${item.gender || 'Female'}] ${formatTime(item.start_time)} - ${formatTime(item.end_time)}: ${item.translated_text || item.text}`}
                >
                  <span
                    style={{
                      fontSize: '9px',
                      fontWeight: 700,
                      padding: '1px 3px',
                      borderRadius: '2px',
                      backgroundColor: isMale ? 'rgba(30, 58, 138, 0.9)' : 'rgba(6, 78, 59, 0.9)',
                      color: isMale ? '#bfdbfe' : '#a7f3d0',
                      border: isMale ? '1px solid #3b82f6' : '1px solid #10b981',
                      flexShrink: 0
                    }}
                  >
                    {isMale ? 'M' : 'F'}
                  </span>
                  {/* Left resize handle */}
                  <div
                    className="resize-handle"
                    onMouseDown={(e) => handleResizeStart(item, 'left', e)}
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: '6px',
                      cursor: 'w-resize',
                      backgroundColor: 'rgba(255, 255, 255, 0.25)',
                      borderRadius: '4px 0 0 4px',
                      zIndex: 10
                    }}
                    title="Drag to trim subtitle start time"
                  />

                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', padding: '0 4px' }}>
                    {item.translated_text || item.text}
                  </span>

                  {/* Right resize handle */}
                  <div
                    className="resize-handle"
                    onMouseDown={(e) => handleResizeStart(item, 'right', e)}
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 0,
                      bottom: 0,
                      width: '6px',
                      cursor: 'e-resize',
                      backgroundColor: 'rgba(255, 255, 255, 0.25)',
                      borderRadius: '0 4px 4px 0',
                      zIndex: 10
                    }}
                    title="Drag to trim subtitle end time"
                  />
                </div>
              );
            })}
          </div>

          {/* Track A0 (Original Video Audio) */}
          <div
            style={{
              height: '30px',
              marginTop: '4px',
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              overflow: 'hidden'
            }}
          >
            {/* Sticky A0 Badge */}
            <div
              style={{
                position: 'sticky',
                left: '8px',
                fontSize: '10px',
                fontWeight: 600,
                color: '#38bdf8',
                backgroundColor: 'var(--bg-base)',
                padding: '2px 6px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                zIndex: 30,
                boxShadow: '0 2px 4px rgba(0, 0, 0, 0.3)',
                pointerEvents: 'auto'
              }}
            >
              A0
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (onUpdateSubSettings) {
                    onUpdateSubSettings({ muteOriginalAudio: !subSettings?.muteOriginalAudio });
                  }
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: subSettings?.muteOriginalAudio ? '#f87171' : '#38bdf8',
                  cursor: 'pointer',
                  padding: 0
                }}
                title={subSettings?.muteOriginalAudio ? 'Unmute original audio' : 'Mute original audio'}
              >
                {subSettings?.muteOriginalAudio ? <VolumeX size={11} /> : <Volume2 size={11} />}
              </button>
              <span style={{ fontSize: '9px', color: '#64748b' }}>
                {subSettings?.muteOriginalAudio ? 'Muted' : 'Orig Audio'}
              </span>
            </div>

            {/* Subtle waveform pattern across the duration */}
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '2px',
                paddingLeft: '110px',
                opacity: subSettings?.muteOriginalAudio ? 0.2 : 0.65,
                pointerEvents: 'none'
              }}
            >
              {Array.from({ length: 80 }).map((_, i) => {
                const h = 4 + (Math.sin(i * 0.45) * 8 + Math.cos(i * 0.2) * 6 + 10);
                return (
                  <div
                    key={`a0-wave-${i}`}
                    style={{
                      flex: 1,
                      height: `${Math.min(20, Math.max(3, h))}px`,
                      backgroundColor: '#0284c7',
                      borderRadius: '1px',
                      opacity: (i % 5 === 0) ? 0.8 : 0.4
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Track A1 (Audio Tracks) */}
          <div
            style={{
              height: '44px',
              marginTop: '4px',
              backgroundColor: 'var(--bg-panel)',
              border: '1px solid var(--border-color)',
              borderRadius: '6px',
              position: 'relative',
              display: 'flex',
              alignItems: 'center'
            }}
          >
            {/* Sticky A1 Badge */}
            <div
              style={{
                position: 'sticky',
                left: '8px',
                fontSize: '10px',
                fontWeight: 600,
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--bg-base)',
                padding: '2px 6px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                zIndex: 30,
                boxShadow: '0 2px 4px rgba(0, 0, 0, 0.3)',
                pointerEvents: 'auto'
              }}
            >
              A1
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMutedA1(!isMutedA1);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: isMutedA1 ? '#f87171' : 'var(--text-secondary)',
                  cursor: 'pointer',
                  padding: 0
                }}
                title={isMutedA1 ? 'Unmute A1 audio' : 'Mute A1 audio'}
              >
                {isMutedA1 ? <VolumeX size={11} /> : <Volume2 size={11} />}
              </button>
              {totalOverlaps > 0 && onAutoFixOverlaps && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onAutoFixOverlaps();
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#fbbf24',
                    cursor: 'pointer',
                    padding: 0,
                    display: 'flex',
                    alignItems: 'center'
                  }}
                  title={`${totalOverlaps} audio overlaps detected. Click to auto-chain speech!`}
                >
                  <Sparkles size={11} />
                </button>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onClearTrack('A1');
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 0
                }}
                title="Clear all generated audio from A1 track"
              >
                <Trash2 size={10} />
              </button>
            </div>

            {/* Audio Blocks on A1 (Exact DAI-Dubber Speed Ratio Badges & Ripple Support!) */}
            {subtitles
              .filter((it) => it.audio_url || it.audio_status === 'ready')
              .map((item) => {
                const aStart = item.audio_start !== undefined && item.audio_start !== null ? Number(item.audio_start) : Number(item.start_time);
                const aDuration = Number(item.audio_duration) || Math.max(0.5, Number(item.end_time) - Number(item.start_time));
                const left = (aStart / duration) * 100;
                const width = Math.max(0.4, (aDuration / duration) * 100);
                const isSelected = selectedIds.includes(item.id);
                const isPlayingThis = playingAudioId === item.id;
                const hasOverlap = overlapMap[item.id]?.hasOverlap;
                const overlapSec = overlapMap[item.id]?.overlapSec;

                // Calculated speed multiplier label (e.g. 1.0x, 1.4x, 2.2x)
                const speedLabel = item.speed ? `${Number(item.speed).toFixed(1)}x` : '1.0x';

                return (
                  <div
                    key={`audio-${item.id}`}
                    onMouseDown={(e) => {
                      if (e.target.closest('button')) return;
                      e.stopPropagation();
                      onSelectIds([item.id]);
                      setDraggingAudioItem({
                        id: item.id,
                        startX: e.clientX,
                        origAudioStart: aStart
                      });
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectIds([item.id]);
                      onSeekTime(aStart);
                      if (onPlayAudioItem) {
                        onPlayAudioItem(item);
                      }
                    }}
                    style={{
                      position: 'absolute',
                      left: `${left}%`,
                      width: `${width}%`,
                      top: '4px',
                      bottom: '4px',
                      backgroundColor: isPlayingThis
                        ? '#059669'
                        : hasOverlap
                        ? 'rgba(180, 83, 9, 0.85)'
                        : isSelected
                        ? '#6366f1'
                        : '#4f46e5',
                      border: isPlayingThis
                        ? '1px solid #34d399'
                        : hasOverlap
                        ? '1px solid #f59e0b'
                        : isSelected
                        ? '1px solid #a5b4fc'
                        : '1px solid #6366f1',
                      borderRadius: '4px',
                      color: '#fff',
                      fontSize: '10px',
                      padding: '0 6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      overflow: 'hidden',
                      whiteSpace: 'nowrap',
                      textOverflow: 'ellipsis',
                      cursor: draggingAudioItem?.id === item.id ? 'grabbing' : 'grab',
                      boxShadow: isPlayingThis
                        ? '0 0 0 2px #34d399, 0 4px 10px rgba(16, 185, 129, 0.5)'
                        : hasOverlap
                        ? '0 0 8px rgba(245, 158, 11, 0.6)'
                        : isSelected
                        ? '0 0 0 2px #fff, 0 4px 6px rgba(0, 0, 0, 0.3)'
                        : 'none',
                      zIndex: isPlayingThis ? 25 : isSelected ? 20 : 10,
                      userSelect: 'none',
                      transition: draggingAudioItem?.id === item.id ? 'none' : 'all 0.15s ease'
                    }}
                    title={
                      hasOverlap
                        ? `⚠️ Overlaps next line by +${overlapSec}s! Drag to move or click 'Auto-Align' to fix.`
                        : `Audio: ${item.gender || 'Female'} - Speed: ${speedLabel} (Drag to adjust position, Click to preview)`
                    }
                  >
                    <span
                      style={{
                        fontSize: '9px',
                        fontWeight: 700,
                        padding: '1px 3px',
                        borderRadius: '2px',
                        backgroundColor: item.gender === 'Male' ? 'rgba(30, 58, 138, 0.9)' : 'rgba(79, 70, 229, 0.9)',
                        color: item.gender === 'Male' ? '#bfdbfe' : '#e0e7ff',
                        flexShrink: 0
                      }}
                    >
                      {item.gender === 'Male' ? 'M' : 'F'}
                    </span>
                    {hasOverlap && (
                      <span
                        style={{
                          fontSize: '9px',
                          fontWeight: 700,
                          padding: '1px 4px',
                          borderRadius: '2px',
                          backgroundColor: '#f59e0b',
                          color: '#000',
                          flexShrink: 0
                        }}
                      >
                        +{overlapSec}s
                      </span>
                    )}
                    <Volume2 size={11} style={{ flexShrink: 0, opacity: 0.8 }} />
                    <span style={{ fontFamily: 'monospace', fontSize: '9px' }}>
                      {speedLabel}
                    </span>
                  </div>
                );
              })}
          </div>

          {/* Track B1 (Clean Instrumental / Custom BGM Soundtrack) */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              const file = e.dataTransfer.files && e.dataTransfer.files[0];
              if (file && onUploadCustomBgm) {
                onUploadCustomBgm(file);
              }
            }}
            style={{
              height: '42px',
              marginTop: '4px',
              backgroundColor: hasCleanBgm ? 'rgba(99, 102, 241, 0.08)' : 'var(--bg-panel)',
              border: hasCleanBgm ? '1px solid rgba(99, 102, 241, 0.4)' : '1px dashed var(--border-color)',
              borderRadius: '6px',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              transition: 'all 0.15s ease'
            }}
          >
            {/* Sticky B1 Badge & Controls */}
            <div
              style={{
                position: 'sticky',
                left: '8px',
                fontSize: '10px',
                fontWeight: 600,
                color: hasCleanBgm ? '#a5b4fc' : 'var(--text-secondary)',
                backgroundColor: 'var(--bg-base)',
                padding: '2px 6px',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                zIndex: 30,
                boxShadow: '0 2px 4px rgba(0, 0, 0, 0.3)',
                pointerEvents: 'auto'
              }}
            >
              B1
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleCleanBgm && onToggleCleanBgm();
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: !cleanBgmEnabled ? '#f87171' : '#a5b4fc',
                  cursor: 'pointer',
                  padding: 0
                }}
                title={!cleanBgmEnabled ? 'Unmute BGM track' : 'Mute BGM track'}
              >
                {!cleanBgmEnabled ? <VolumeX size={11} /> : <Volume2 size={11} />}
              </button>

              {hasCleanBgm && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={bgmVolume !== undefined ? bgmVolume : 0.4}
                    onChange={(e) => onBgmVolumeChange && onBgmVolumeChange(parseFloat(e.target.value))}
                    style={{ width: '40px', accentColor: '#6366f1', cursor: 'pointer', height: '3px' }}
                    title={`BGM Volume: ${Math.round((bgmVolume || 0.4) * 100)}%`}
                  />
                  <span style={{ fontSize: '9px', fontFamily: 'monospace', color: '#818cf8', width: '22px' }}>
                    {Math.round((bgmVolume || 0.4) * 100)}%
                  </span>
                </div>
              )}
            </div>

            {/* B1 Track Waveform Bar */}
            {hasCleanBgm ? (
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  height: '28px',
                  margin: '0 4px',
                  borderRadius: '4px',
                  backgroundColor: 'rgba(99, 102, 241, 0.15)',
                  border: '1px solid rgba(99, 102, 241, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingLeft: '145px',
                  paddingRight: '8px',
                  gap: '8px',
                  overflow: 'hidden'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}>
                  <Music size={13} style={{ color: '#a5b4fc', flexShrink: 0 }} />
                  <span
                    style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      color: '#c7d2fe',
                      whiteSpace: 'nowrap',
                      textOverflow: 'ellipsis',
                      overflow: 'hidden'
                    }}
                    title={cleanBgmTitle || 'Clean Movie Soundtrack'}
                  >
                    🎵 {cleanBgmTitle || 'Clean Movie Soundtrack (UVR AI)'}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      bgmFileInputRef.current?.click();
                    }}
                    disabled={isUploadingBgm}
                    style={{
                      padding: '2px 7px',
                      backgroundColor: 'rgba(99, 102, 241, 0.25)',
                      border: '1px solid rgba(99, 102, 241, 0.45)',
                      borderRadius: '4px',
                      color: '#c7d2fe',
                      fontSize: '10px',
                      fontWeight: 500,
                      cursor: isUploadingBgm ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                    title="Replace with another MP3/WAV background music"
                  >
                    <Upload size={10} />
                    <span>Change</span>
                  </button>

                  {onRemoveBgm && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveBgm();
                      }}
                      style={{
                        padding: '2px 5px',
                        backgroundColor: 'rgba(239, 68, 68, 0.15)',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        borderRadius: '4px',
                        color: '#f87171',
                        fontSize: '10px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                      title="Clear BGM track"
                    >
                      <Trash2 size={10} />
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div
                style={{
                  paddingLeft: '56px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px'
                }}
              >
                <button
                  type="button"
                  onClick={() => bgmFileInputRef.current?.click()}
                  disabled={isUploadingBgm}
                  style={{
                    padding: '3px 10px',
                    borderRadius: '4px',
                    border: '1px dashed #6366f1',
                    backgroundColor: 'rgba(99, 102, 241, 0.15)',
                    color: '#a5b4fc',
                    fontSize: '11px',
                    fontWeight: 600,
                    cursor: isUploadingBgm ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}
                  title="Upload custom MP3, WAV or M4A music file"
                >
                  {isUploadingBgm ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
                  <span>{isUploadingBgm ? 'Uploading BGM...' : '+ Add Custom BGM (MP3/WAV)'}</span>
                </button>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  or drag & drop music file here, or click "Remove Vocals (UVR)" above
                </span>
              </div>
            )}
          </div>

          {/* 🎯 Timeline Range Selection Overlay (Drag or Shift+Drag to Select STT Region) */}
          {timelineRange && timelineRange.end > timelineRange.start && (
            <div
              style={{
                position: 'absolute',
                left: `${(timelineRange.start / duration) * 100}%`,
                width: `${((timelineRange.end - timelineRange.start) / duration) * 100}%`,
                top: '22px',
                bottom: 0,
                backgroundColor: 'rgba(56, 189, 248, 0.16)',
                border: '2px dashed #38bdf8',
                borderRadius: '6px',
                zIndex: 40,
                pointerEvents: 'auto',
                boxShadow: '0 0 16px rgba(56, 189, 248, 0.35)'
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
              }}
            >
              {/* Floating Range Action Bar */}
              <div
                style={{
                  position: 'sticky',
                  top: '4px',
                  left: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '3px 8px',
                  backgroundColor: 'rgba(15, 23, 42, 0.95)',
                  border: '1px solid #38bdf8',
                  borderRadius: '6px',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.7)',
                  zIndex: 50,
                  whiteSpace: 'nowrap',
                  backdropFilter: 'blur(8px)'
                }}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <span style={{ fontSize: '10px', color: '#38bdf8', fontWeight: 700, fontFamily: 'monospace' }}>
                  🎯 {formatTime(timelineRange.start)} ➔ {formatTime(timelineRange.end)} ({parseFloat((timelineRange.end - timelineRange.start).toFixed(2))}s)
                </span>

                {/* 🎙️ STT Transcribe Selected Range */}
                <button
                  type="button"
                  onClick={() => {
                    if (onTranscribeRange) {
                      onTranscribeRange(timelineRange.start, timelineRange.end);
                    }
                  }}
                  disabled={isTranscribing}
                  style={{
                    padding: '2px 8px',
                    fontSize: '10px',
                    fontWeight: 700,
                    borderRadius: '4px',
                    border: 'none',
                    backgroundColor: isTranscribing ? '#0284c7' : '#0ea5e9',
                    color: '#ffffff',
                    cursor: isTranscribing ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    boxShadow: '0 2px 6px rgba(14, 165, 233, 0.4)'
                  }}
                  title="Transcribe speech in this selected timeline range using Whisper AI"
                >
                  {isTranscribing ? <Loader2 size={11} className="animate-spin" /> : <Mic size={11} />}
                  <span>{isTranscribing ? 'Transcribing...' : '🎙️ Transcribe STT'}</span>
                </button>

                {/* 🔍 Hardsub OCR Range */}
                {onOpenHardsubOcr && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenHardsubOcr({ start: timelineRange.start, end: timelineRange.end });
                    }}
                    style={{
                      padding: '2px 8px',
                      fontSize: '10px',
                      fontWeight: 700,
                      borderRadius: '4px',
                      border: 'none',
                      backgroundColor: '#8b5cf6',
                      color: '#ffffff',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      boxShadow: '0 2px 6px rgba(139, 92, 246, 0.4)'
                    }}
                    title="Extract hardcoded subtitles from video frames in this selected range"
                  >
                    <ScanText size={11} />
                    <span>🔍 OCR Hardsub</span>
                  </button>
                )}

                {/* ➕ Add Subtitle Block */}
                <button
                  type="button"
                  onClick={() => {
                    if (onAddSubtitleAtRange) {
                      onAddSubtitleAtRange(timelineRange.start, timelineRange.end);
                    }
                  }}
                  style={{
                    padding: '2px 6px',
                    fontSize: '10px',
                    fontWeight: 600,
                    borderRadius: '4px',
                    border: '1px solid rgba(255, 255, 255, 0.25)',
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    color: '#f8fafc',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px'
                  }}
                  title="Add an empty subtitle line at this exact time range"
                >
                  <Plus size={10} />
                  <span>Add Line</span>
                </button>

                {/* 🔁 Play / Seek Range */}
                <button
                  type="button"
                  onClick={() => {
                    onSeekTime(timelineRange.start);
                  }}
                  style={{
                    padding: '2px 6px',
                    fontSize: '10px',
                    fontWeight: 600,
                    borderRadius: '4px',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    backgroundColor: 'rgba(56, 189, 248, 0.15)',
                    color: '#38bdf8',
                    cursor: 'pointer'
                  }}
                  title="Move playhead to start of selected range"
                >
                  Play
                </button>

                {/* ✖ Clear Range */}
                <button
                  type="button"
                  onClick={() => setTimelineRange(null)}
                  style={{
                    padding: '1px 4px',
                    fontSize: '10px',
                    borderRadius: '3px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: '#94a3b8',
                    cursor: 'pointer'
                  }}
                  title="Cancel range selection"
                >
                  <X size={11} />
                </button>
              </div>

              {/* Left boundary resize handle */}
              <div
                className="range-handle"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setResizingRangeEdge('start');
                }}
                style={{
                  position: 'absolute',
                  left: '-6px',
                  top: 0,
                  bottom: 0,
                  width: '12px',
                  cursor: 'ew-resize',
                  zIndex: 48,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Drag to adjust start time"
              >
                <div style={{ width: '3px', height: '36px', backgroundColor: '#38bdf8', borderRadius: '2px' }} />
              </div>

              {/* Right boundary resize handle */}
              <div
                className="range-handle"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setResizingRangeEdge('end');
                }}
                style={{
                  position: 'absolute',
                  right: '-6px',
                  top: 0,
                  bottom: 0,
                  width: '12px',
                  cursor: 'ew-resize',
                  zIndex: 48,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                title="Drag to adjust end time"
              >
                <div style={{ width: '3px', height: '36px', backgroundColor: '#38bdf8', borderRadius: '2px' }} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
