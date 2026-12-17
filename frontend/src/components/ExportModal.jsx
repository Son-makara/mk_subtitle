import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Download, Flame, X, Check, FileText, FolderCheck, HardDrive, Trash2, Type, Sliders, Eye, Upload, Image as ImageIcon, Layers, ArrowUp, ArrowDown, Plus, Film, Loader2, FolderOpen, Play, Pause, Volume2, VolumeX, CheckCircle2, Shield, EyeOff, Music, Sparkles, Move, Square, Circle, Scissors, Clock, RefreshCw, ArrowUpDown, FlipHorizontal, FlipVertical, RotateCw, Bookmark, Clapperboard, Video, Tag, ChevronDown, Gauge } from 'lucide-react';
import { downloadFile, openFileLocation } from '../utils/file_downloader';

function ExportedVideoPicker({ title, files, onSelect, onClose }) {
  return (
    <div style={{ backgroundColor: 'var(--bg-base)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-bright)' }}>{title}</span>
        <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={14} /></button>
      </div>
      {files.length === 0 ? (
        <div style={{ fontSize: '11px', color: 'var(--text-muted)', padding: '8px', textAlign: 'center' }}>No exported videos found in storage/exports yet.</div>
      ) : (
        <div style={{ maxHeight: '140px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {files.map((ef) => (
            <button
              key={ef.filename}
              type="button"
              onClick={() => onSelect(ef)}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '6px 10px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-tertiary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-bright)',
                fontSize: '11px',
                cursor: 'pointer',
                textAlign: 'left'
              }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ef.name}</span>
              <span style={{ color: 'var(--text-muted)', fontSize: '10px', flexShrink: 0, marginLeft: '8px' }}>{ef.size_mb} MB</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ExportModal({
  isOpen,
  onClose,
  type, // 'subs' or 'burn'
  videoUrl = null,
  currentTime = 0,
  onExportSubs,
  onRenderBurn,
  onSaveRenderedVideo,
  isProcessing,
  downloadResult,
  subtitles = [],
  queue = [],
  selectedQueueIds = [],
  onBatchRender,
  isBatchRendering = false,
  subSettings,
  onUpdateSubSettings,
  onResetRenderResult
}) {
  const [subFormat, setSubFormat] = useState('srt');
  const [useTranslation, setUseTranslation] = useState(true);
  const [renderScope, setRenderScope] = useState(() => (queue && queue.length > 1 ? 'batch' : 'single'));
  const [batchOutputMode, setBatchOutputMode] = useState('separate'); // 'separate' or 'combine'
  const [combinedTitle, setCombinedTitle] = useState('');

  const [activeTab, setActiveTab] = useState(type && type !== 'burn' ? type : 'burn');
  const [renderDropdownOpen, setRenderDropdownOpen] = useState(false);
  const [selectedRenderMode, setSelectedRenderMode] = useState('single'); // 'single' | 'batch_all' | 'combine_all'

  const formatTime = (seconds) => {
    if (isNaN(seconds) || seconds < 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const secondsToHHMMSS = (sec) => {
    if (isNaN(sec) || sec < 0) return '00:00:00';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const HHMMSSToSeconds = (str) => {
    if (!str) return 0;
    const parts = String(str).trim().split(':').map(Number);
    if (parts.length === 3) {
      return (parts[0] * 3600) + (parts[1] * 60) + (parts[2] || 0);
    } else if (parts.length === 2) {
      return (parts[0] * 60) + (parts[1] || 0);
    }
    return parseFloat(str) || 0;
  };

  useEffect(() => {
    if (type && type !== 'burn') {
      setActiveTab(type);
    } else if (type === 'burn') {
      setActiveTab('merge');
    }
  }, [type, isOpen]);

  // Merge Video Files State
  const [mergeFiles, setMergeFiles] = useState([]);
  const [mergeOutputTitle, setMergeOutputTitle] = useState('');
  const [isUploadingMerge, setIsUploadingMerge] = useState(false);
  const [mergeUploadStatus, setMergeUploadStatus] = useState('');
  const [isMerging, setIsMerging] = useState(false);
  const [mergeProgress, setMergeProgress] = useState(0);
  const [mergeStatusText, setMergeStatusText] = useState('');
  const [mergeResult, setMergeResult] = useState(null);
  const [showExportPicker, setShowExportPicker] = useState(false);
  const [exportedFilesList, setExportedFilesList] = useState([]);
  const mergeFileInputRef = useRef(null);

  // Auto-populate merge files from queue if empty
  useEffect(() => {
    if (activeTab === 'merge' && mergeFiles.length === 0 && queue && queue.length > 0) {
      const initial = queue.map((v, i) => ({
        id: 'q_' + (v.id || i),
        name: v.export_filename ? `[Dubbed] ${v.export_filename}` : (v.name || v.serverFilename || `Episode_${i + 1}`),
        filename: v.export_filename || v.serverFilename || v.name,
        source: v.export_filename ? 'export' : 'queue',
        sizeMb: null
      }));
      setMergeFiles(initial);
    }
  }, [activeTab, queue]);

  // Default merge title from combinedTitle or first video
  useEffect(() => {
    if (!mergeOutputTitle) {
      if (combinedTitle) {
        setMergeOutputTitle(combinedTitle);
      } else if (queue && queue.length > 0) {
        const first = queue[0].name || queue[0].serverFilename || 'Series';
        const cleanStem = first.replace(/\.[^/.]+$/, '').replace(/_dubbed$/, '');
        setMergeOutputTitle(`${cleanStem}_Merged_Full_Movie.mp4`);
      } else {
        setMergeOutputTitle('Combined_Full_Movie.mp4');
      }
    }
  }, [combinedTitle, queue, mergeOutputTitle]);

  const handleUploadLocalMergeFiles = async (files) => {
    if (!files || files.length === 0) return;
    setIsUploadingMerge(true);
    setMergeUploadStatus(`Uploading ${files.length} local file(s)...`);
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setMergeUploadStatus(`Uploading (${i + 1}/${files.length}): ${file.name}`);
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/upload/video', {
          method: 'POST',
          body: formData
        });
        if (res.ok) {
          const data = await res.json();
          setMergeFiles((prev) => [
            ...prev,
            {
              id: 'loc_' + Math.random().toString(36).substr(2, 9),
              name: file.name,
              filename: data.filename,
              source: 'local',
              sizeMb: file.size ? (file.size / (1024 * 1024)).toFixed(1) : null
            }
          ]);
        }
      }
    } catch (err) {
      console.error('Failed to upload local merge video:', err);
      alert('Upload error: ' + err.message);
    } finally {
      setIsUploadingMerge(false);
      setMergeUploadStatus('');
    }
  };

  const handleAddFromQueue = () => {
    const queueItems = queue.map((v, i) => ({
      id: 'q_' + (v.id || i) + '_' + Math.random().toString(36).substr(2, 4),
      name: v.name || v.serverFilename || `Episode_${i + 1}`,
      filename: v.serverFilename || v.name,
      source: 'queue',
      sizeMb: null
    }));
    setMergeFiles((prev) => {
      const existingFilenames = new Set(prev.map((p) => p.filename));
      const newItems = queueItems.filter((q) => !existingFilenames.has(q.filename));
      return [...prev, ...newItems];
    });
  };

  const fetchExportedFiles = async () => {
    try {
      const res = await fetch('/api/exports/list');
      if (res.ok) {
        const data = await res.json();
        return data.files || [];
      }
    } catch (e) {
      console.warn('Failed to fetch exports:', e);
    }
    return [];
  };

  const handleFetchExports = async () => {
    const files = await fetchExportedFiles();
    setExportedFilesList(files);
    setShowExportPicker(true);
  };

  const handleSelectExportedFile = (ef) => {
    setMergeFiles((prev) => [
      ...prev,
      {
        id: 'exp_' + Math.random().toString(36).substr(2, 9),
        name: ef.name,
        filename: ef.filename,
        source: 'export',
        sizeMb: ef.size_mb
      }
    ]);
    setShowExportPicker(false);
  };

  const moveMergeItem = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= mergeFiles.length) return;
    const updated = [...mergeFiles];
    const [removed] = updated.splice(index, 1);
    updated.splice(newIndex, 0, removed);
    setMergeFiles(updated);
  };

  const removeMergeItem = (id) => {
    setMergeFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleExecuteMerge = async () => {
    if (mergeFiles.length < 2) {
      alert('Please select at least 2 video files to merge.');
      return;
    }
    setIsMerging(true);
    setMergeProgress(10);
    setMergeStatusText('Preparing to merge videos...');
    const jobId = 'concat_' + Math.random().toString(36).substr(2, 9);

    const pollInterval = setInterval(async () => {
      try {
        const pRes = await fetch(`/api/render/progress/${jobId}`);
        if (pRes.ok) {
          const pData = await pRes.json();
          if (pData.progress) setMergeProgress(pData.progress);
          if (pData.message) setMergeStatusText(pData.message);
        }
      } catch (e) {}
    }, 800);

    try {
      const res = await fetch('/api/render/concat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_filenames: mergeFiles.map((f) => f.filename || f.name),
          custom_output_filename: mergeOutputTitle || 'Combined_Full_Movie.mp4',
          job_id: jobId
        })
      });
      clearInterval(pollInterval);
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || 'Concatenation failed');
      }
      const data = await res.json();
      setMergeProgress(100);
      setMergeResult(data);
      setMergeStatusText('Merge completed successfully!');
    } catch (err) {
      clearInterval(pollInterval);
      alert('Video merge failed: ' + err.message);
    } finally {
      setIsMerging(false);
    }
  };

  // Auto-switch renderScope to batch when modal opens with multiple queue items
  React.useEffect(() => {
    if (isOpen && ((selectedQueueIds && selectedQueueIds.length > 1) || (queue && queue.length > 1))) {
      setRenderScope('batch');
    }
  }, [isOpen, selectedQueueIds, queue]);

  // Default combined title based on first video, folder name, or series title
  React.useEffect(() => {
    if (!combinedTitle && queue && queue.length > 0) {
      const firstVid = queue[0];
      const folder = firstVid.folderName;
      let base = '';
      if (folder) {
        base = folder.trim();
      } else {
        base = (firstVid.name || firstVid.serverFilename || 'Series')
          .replace(/\.[^/.]+$/, '')
          .replace(/^mk_sub_/, '')
          .replace(/_dubbed$/, '')
          .replace(/S\d+E\d+/i, '')
          .replace(/第?\d+集/g, '')
          .replace(/[-_ ]+$/, '')
          .trim();
      }
      if (!base) base = 'Combined_Series';
      setCombinedTitle(`${base}_Full_Movie.mp4`);
    }
  }, [queue, combinedTitle]);

  // Switch between 'settings' (edit styles) and 'result' (download/save finished video)
  const [viewMode, setViewMode] = useState('settings');
  const prevResultRef = React.useRef(null);

  React.useEffect(() => {
    if (downloadResult) {
      if (downloadResult !== prevResultRef.current) {
        setViewMode('result');
        prevResultRef.current = downloadResult;
      }
    } else {
      setViewMode('settings');
    }
  }, [downloadResult]);

  // Subtitle settings state with sync to parent & localStorage
  const [subtitleMode, setSubtitleMode] = useState(subSettings?.subtitleMode || 'khmer');
  const [fontName, setFontName] = useState(subSettings?.fontName || 'Kantumruy Pro');
  const [fontSize, setFontSize] = useState(subSettings?.fontSize || 24);
  const [position, setPosition] = useState(subSettings?.position || 'bottom');
  const [verticalOffset, setVerticalOffset] = useState(subSettings?.verticalOffset || 55);
  const [stylePreset, setStylePreset] = useState(subSettings?.stylePreset || 'modern_yellow');

  // Internal local PC fonts state fetched from local Windows backend
  const [systemFonts, setSystemFonts] = useState({
    khmer: [
      'Kantumruy Pro',
      'Khmer OS Siemreap',
      'Khmer OS Battambang',
      'Khmer OS Muol',
      'Khmer OS Content',
      'Leelawadee UI'
    ],
    popular: ['Arial', 'Segoe UI', 'Tahoma', 'Calibri', 'Impact'],
    all: [],
    total_count: 0,
    khmer_count: 0
  });
  const [isCustomFont, setIsCustomFont] = useState(false);
  const [customFontInput, setCustomFontInput] = useState('');

  React.useEffect(() => {
    fetch('/api/system/fonts')
      .then((res) => res.json())
      .then((data) => {
        if (data && (data.khmer || data.all)) {
          setSystemFonts(data);
        }
      })
      .catch((err) => {
        console.warn('Could not fetch system fonts:', err);
      });
  }, []);

  // Synchronize state if subSettings prop changes
  React.useEffect(() => {
    if (subSettings) {
      if (subSettings.subtitleMode !== undefined) setSubtitleMode(subSettings.subtitleMode);
      if (subSettings.fontName !== undefined) setFontName(subSettings.fontName);
      if (subSettings.fontSize !== undefined) setFontSize(subSettings.fontSize);
      if (subSettings.position !== undefined) setPosition(subSettings.position);
      if (subSettings.verticalOffset !== undefined) setVerticalOffset(subSettings.verticalOffset);
      if (subSettings.stylePreset !== undefined) setStylePreset(subSettings.stylePreset);
      if (subSettings.enableDelogo !== undefined) setEnableDelogo(subSettings.enableDelogo);
      if (subSettings.delogoMode !== undefined) setDelogoMode(subSettings.delogoMode);
      if (subSettings.delogoArea !== undefined) setDelogoArea(subSettings.delogoArea);
      if (subSettings.delogoHeightPct !== undefined) setDelogoHeightPct(subSettings.delogoHeightPct);
      if (subSettings.delogoXPct !== undefined) setDelogoXPct(subSettings.delogoXPct);
      if (subSettings.delogoYPct !== undefined) setDelogoYPct(subSettings.delogoYPct);
      if (subSettings.delogoWPct !== undefined) setDelogoWPct(subSettings.delogoWPct);
      if (subSettings.delogoShape !== undefined) setDelogoShape(subSettings.delogoShape);
      if (subSettings.addLogoWatermark !== undefined) setAddLogoWatermark(subSettings.addLogoWatermark);
      if (subSettings.watermarkPosition !== undefined) setWatermarkPosition(subSettings.watermarkPosition);
      if (subSettings.watermarkSize !== undefined) setWatermarkSize(subSettings.watermarkSize);
      if (subSettings.watermarkOpacity !== undefined) setWatermarkOpacity(subSettings.watermarkOpacity);
      if (subSettings.watermarkMargin !== undefined) setWatermarkMargin(subSettings.watermarkMargin);
      if (subSettings.enableAntiCopyright !== undefined) setEnableAntiCopyright(subSettings.enableAntiCopyright);
      if (subSettings.antiCopyrightFlip !== undefined) setAntiCopyrightFlip(subSettings.antiCopyrightFlip);
      if (subSettings.antiCopyrightZoom !== undefined) setAntiCopyrightZoom(subSettings.antiCopyrightZoom);
      if (subSettings.antiCopyrightColor !== undefined) setAntiCopyrightColor(subSettings.antiCopyrightColor);
      if (subSettings.antiCopyrightSpeed !== undefined) setAntiCopyrightSpeed(subSettings.antiCopyrightSpeed);
      if (subSettings.smartDucking !== undefined) setSmartDucking(subSettings.smartDucking);
      if (subSettings.duckingVol !== undefined) setDuckingVol(subSettings.duckingVol);
      if (subSettings.muteOriginalAudio !== undefined) setMuteOriginalAudio(subSettings.muteOriginalAudio);
      if (subSettings.useAmfGpu !== undefined) setUseAmfGpu(subSettings.useAmfGpu);
    }
  }, [subSettings]);

  const updateSettings = (partial) => {
    const updated = {
      subtitleMode: partial.subtitleMode !== undefined ? partial.subtitleMode : subtitleMode,
      fontName: partial.fontName !== undefined ? partial.fontName : fontName,
      fontSize: partial.fontSize !== undefined ? partial.fontSize : fontSize,
      position: partial.position !== undefined ? partial.position : position,
      verticalOffset: partial.verticalOffset !== undefined ? partial.verticalOffset : verticalOffset,
      stylePreset: partial.stylePreset !== undefined ? partial.stylePreset : stylePreset,
      enableDelogo: partial.enableDelogo !== undefined ? partial.enableDelogo : enableDelogo,
      delogoMode: partial.delogoMode !== undefined ? partial.delogoMode : delogoMode,
      delogoArea: partial.delogoArea !== undefined ? partial.delogoArea : delogoArea,
      delogoHeightPct: partial.delogoHeightPct !== undefined ? partial.delogoHeightPct : delogoHeightPct,
      delogoXPct: partial.delogoXPct !== undefined ? partial.delogoXPct : delogoXPct,
      delogoYPct: partial.delogoYPct !== undefined ? partial.delogoYPct : delogoYPct,
      delogoWPct: partial.delogoWPct !== undefined ? partial.delogoWPct : delogoWPct,
      delogoShape: partial.delogoShape !== undefined ? partial.delogoShape : delogoShape,
      addLogoWatermark: partial.addLogoWatermark !== undefined ? partial.addLogoWatermark : addLogoWatermark,
      watermarkPosition: partial.watermarkPosition !== undefined ? partial.watermarkPosition : watermarkPosition,
      watermarkSize: partial.watermarkSize !== undefined ? partial.watermarkSize : watermarkSize,
      watermarkOpacity: partial.watermarkOpacity !== undefined ? partial.watermarkOpacity : watermarkOpacity,
      watermarkMargin: partial.watermarkMargin !== undefined ? partial.watermarkMargin : watermarkMargin,
      enableAntiCopyright: partial.enableAntiCopyright !== undefined ? partial.enableAntiCopyright : enableAntiCopyright,
      antiCopyrightFlip: partial.antiCopyrightFlip !== undefined ? partial.antiCopyrightFlip : antiCopyrightFlip,
      antiCopyrightZoom: partial.antiCopyrightZoom !== undefined ? partial.antiCopyrightZoom : antiCopyrightZoom,
      antiCopyrightColor: partial.antiCopyrightColor !== undefined ? partial.antiCopyrightColor : antiCopyrightColor,
      antiCopyrightSpeed: partial.antiCopyrightSpeed !== undefined ? partial.antiCopyrightSpeed : antiCopyrightSpeed,
      smartDucking: partial.smartDucking !== undefined ? partial.smartDucking : smartDucking,
      duckingVol: partial.duckingVol !== undefined ? partial.duckingVol : duckingVol,
      useAmfGpu: partial.useAmfGpu !== undefined ? partial.useAmfGpu : useAmfGpu,
    };
    if (partial.subtitleMode !== undefined) setSubtitleMode(partial.subtitleMode);
    if (partial.fontName !== undefined) setFontName(partial.fontName);
    if (partial.fontSize !== undefined) setFontSize(partial.fontSize);
    if (partial.position !== undefined) setPosition(partial.position);
    if (partial.verticalOffset !== undefined) setVerticalOffset(partial.verticalOffset);
    if (partial.stylePreset !== undefined) setStylePreset(partial.stylePreset);
    if (partial.enableDelogo !== undefined) setEnableDelogo(partial.enableDelogo);
    if (partial.delogoMode !== undefined) setDelogoMode(partial.delogoMode);
    if (partial.delogoArea !== undefined) setDelogoArea(partial.delogoArea);
    if (partial.delogoHeightPct !== undefined) setDelogoHeightPct(partial.delogoHeightPct);
    if (partial.delogoXPct !== undefined) setDelogoXPct(partial.delogoXPct);
    if (partial.delogoYPct !== undefined) setDelogoYPct(partial.delogoYPct);
    if (partial.delogoWPct !== undefined) setDelogoWPct(partial.delogoWPct);
    if (partial.delogoShape !== undefined) setDelogoShape(partial.delogoShape);
    if (partial.addLogoWatermark !== undefined) setAddLogoWatermark(partial.addLogoWatermark);
    if (partial.watermarkPosition !== undefined) setWatermarkPosition(partial.watermarkPosition);
    if (partial.watermarkSize !== undefined) setWatermarkSize(partial.watermarkSize);
    if (partial.watermarkOpacity !== undefined) setWatermarkOpacity(partial.watermarkOpacity);
    if (partial.watermarkMargin !== undefined) setWatermarkMargin(partial.watermarkMargin);
    if (partial.enableAntiCopyright !== undefined) setEnableAntiCopyright(partial.enableAntiCopyright);
    if (partial.antiCopyrightFlip !== undefined) setAntiCopyrightFlip(partial.antiCopyrightFlip);
    if (partial.antiCopyrightZoom !== undefined) setAntiCopyrightZoom(partial.antiCopyrightZoom);
    if (partial.antiCopyrightColor !== undefined) setAntiCopyrightColor(partial.antiCopyrightColor);
    if (partial.antiCopyrightSpeed !== undefined) setAntiCopyrightSpeed(partial.antiCopyrightSpeed);
    if (partial.smartDucking !== undefined) setSmartDucking(partial.smartDucking);
    if (partial.duckingVol !== undefined) setDuckingVol(partial.duckingVol);
    if (partial.useAmfGpu !== undefined) setUseAmfGpu(partial.useAmfGpu);
    if (onUpdateSubSettings) {
      onUpdateSubSettings(updated);
    }
  };

  // Sample text for live preview
  const sampleSubtitleText = React.useMemo(() => {
    if (subtitleMode === 'none') return '';
    const firstItem = subtitles && subtitles.length > 0 ? subtitles[0] : null;
    if (subtitleMode === 'original') {
      return firstItem?.text || '你好，欢迎来到MK影视！';
    }
    return firstItem?.translated_text || firstItem?.text || 'ជំរាបសួរ! សូមស្វាគមន៍មកកាន់ MK Movie Studio!';
  }, [subtitles, subtitleMode]);

  // Calculate batch count & items
  const targetBatchItems = React.useMemo(() => {
    if (selectedQueueIds && selectedQueueIds.length > 0) {
      return queue.filter((v) => selectedQueueIds.includes(v.id));
    }
    return queue || [];
  }, [selectedQueueIds, queue]);

  const targetBatchCount = React.useMemo(() => {
    return targetBatchItems.length;
  }, [targetBatchItems]);

  // Batch Chunk Merging State
  const [chunkTargetMins, setChunkTargetMins] = useState(30);
  const [chunkGroups, setChunkGroups] = useState([]);

  const calculateDefaultChunks = (items, targetMins) => {
    if (!items || items.length === 0) return [];
    const targetSec = Math.max(1, targetMins) * 60;
    const firstVid = items[0];
    const baseStem = (firstVid?.name || firstVid?.serverFilename || 'Series')
      .replace(/\.[^/.]+$/, '')
      .replace(/^mk_sub_/, '')
      .replace(/_dubbed$/, '')
      .replace(/S\d+E\d+/i, '')
      .replace(/第?\d+集/g, '')
      .replace(/[-_ ]+$/, '')
      .trim() || 'Series';

    const groups = [];
    let current = {
      id: 'chk_1',
      part_index: 1,
      custom_filename: `${baseStem}_Part_1.mp4`,
      item_indices: [],
      total_sec: 0
    };

    items.forEach((it, idx) => {
      const dur = it.duration && !isNaN(it.duration) && it.duration > 0 ? it.duration : 120;
      if (current.item_indices.length > 0 && (current.total_sec + dur) > (targetSec * 1.15)) {
        groups.push(current);
        const pNum = groups.length + 1;
        current = {
          id: `chk_${pNum}`,
          part_index: pNum,
          custom_filename: `${baseStem}_Part_${pNum}.mp4`,
          item_indices: [idx],
          total_sec: dur
        };
      } else {
        current.item_indices.push(idx);
        current.total_sec += dur;
      }
    });

    if (current.item_indices.length > 0) {
      groups.push(current);
    }
    return groups;
  };

  React.useEffect(() => {
    if (renderScope === 'batch' && targetBatchItems.length > 0) {
      setChunkGroups(calculateDefaultChunks(targetBatchItems, chunkTargetMins));
    }
  }, [renderScope, targetBatchCount, chunkTargetMins]);

  const pushEpisodeToNextGroup = (gIdx) => {
    if (gIdx >= chunkGroups.length - 1) return;
    setChunkGroups((prev) => {
      const copy = JSON.parse(JSON.stringify(prev));
      const cur = copy[gIdx];
      const next = copy[gIdx + 1];
      if (cur.item_indices.length <= 1) return prev;
      const movedIdx = cur.item_indices.pop();
      next.item_indices.unshift(movedIdx);
      const getDur = (i) => (targetBatchItems[i]?.duration && !isNaN(targetBatchItems[i].duration)) ? targetBatchItems[i].duration : 120;
      cur.total_sec = cur.item_indices.reduce((sum, i) => sum + getDur(i), 0);
      next.total_sec = next.item_indices.reduce((sum, i) => sum + getDur(i), 0);
      return copy;
    });
  };

  const pullEpisodeToPrevGroup = (gIdx) => {
    if (gIdx <= 0) return;
    setChunkGroups((prev) => {
      const copy = JSON.parse(JSON.stringify(prev));
      const cur = copy[gIdx];
      const prevG = copy[gIdx - 1];
      if (cur.item_indices.length <= 1) return prev;
      const movedIdx = cur.item_indices.shift();
      prevG.item_indices.push(movedIdx);
      const getDur = (i) => (targetBatchItems[i]?.duration && !isNaN(targetBatchItems[i].duration)) ? targetBatchItems[i].duration : 120;
      cur.total_sec = cur.item_indices.reduce((sum, i) => sum + getDur(i), 0);
      prevG.total_sec = prevG.item_indices.reduce((sum, i) => sum + getDur(i), 0);
      return copy;
    });
  };

  const updateChunkGroupFilename = (gIdx, val) => {
    setChunkGroups((prev) => {
      const copy = [...prev];
      copy[gIdx] = { ...copy[gIdx], custom_filename: val };
      return copy;
    });
  };

  // ===================== Split Video State & Methods =====================
  const [splitVideoPath, setSplitVideoPath] = useState('');
  const [splitVideoName, setSplitVideoName] = useState('');
  const [splitDuration, setSplitDuration] = useState(0);
  const [splitTargetMins, setSplitTargetMins] = useState(30);
  const [splitSegments, setSplitSegments] = useState([]);
  const [splitSyncAdjacent, setSplitSyncAdjacent] = useState(true);
  const [isSplitting, setIsSplitting] = useState(false);
  const [splitProgress, setSplitProgress] = useState(0);
  const [splitStatusText, setSplitStatusText] = useState('');
  const [splitResults, setSplitResults] = useState(null);
  const [showSplitPicker, setShowSplitPicker] = useState(false);
  const splitFileInputRef = useRef(null);

  const autoCalculateSplitSegments = (dur, targetMins, name) => {
    const totalSec = Math.max(1, dur || 0);
    const targetSec = Math.max(1, targetMins) * 60;
    const cleanBase = (name || 'Video').replace(/\.[^/.]+$/, '').replace(/_dubbed$/, '').replace(/^mk_sub_/, '').trim() || 'Video';
    const segs = [];
    let cur = 0;
    let idx = 1;

    while (cur < totalSec) {
      let end = Math.min(totalSec, cur + targetSec);
      if (totalSec - end < 90 && (totalSec - cur) <= targetSec * 1.25) {
        end = totalSec;
      }
      segs.push({
        id: 'seg_' + idx + '_' + Math.random().toString(36).substr(2, 5),
        part_index: idx,
        start_time: secondsToHHMMSS(cur),
        end_time: secondsToHHMMSS(end),
        output_filename: `${cleanBase}_Part_${idx}.mp4`
      });
      idx++;
      cur = end;
    }
    return segs;
  };

  const handleSelectSplitVideo = async (filePathOrName, displayName) => {
    setSplitVideoPath(filePathOrName);
    setSplitVideoName(displayName);
    setSplitResults(null);
    setShowSplitPicker(false);
    try {
      const res = await fetch(`/api/video/probe?filename=${encodeURIComponent(filePathOrName)}`);
      if (res.ok) {
        const data = await res.json();
        const dur = data.metadata?.duration || 0;
        setSplitDuration(dur);
        const segs = autoCalculateSplitSegments(dur, splitTargetMins, displayName);
        setSplitSegments(segs);
        return;
      }
    } catch (e) {
      console.warn('Probe failed:', e);
    }
    const videoEl = document.querySelector('video');
    const dur = (videoEl && videoEl.duration && !isNaN(videoEl.duration)) ? videoEl.duration : 4800;
    setSplitDuration(dur);
    const segs = autoCalculateSplitSegments(dur, splitTargetMins, displayName);
    setSplitSegments(segs);
  };

  useEffect(() => {
    if (activeTab === 'split' && !splitVideoPath) {
      const activeQueueItem = queue && queue.length > 0 ? (queue.find((q) => q.id === selectedQueueIds?.[0]) || queue[0]) : null;
      const activeName = activeQueueItem?.name || activeQueueItem?.serverFilename || 'Video.mp4';
      const activePath = activeQueueItem?.filePath || activeQueueItem?.serverFilename || videoUrl || null;
      if (activePath) {
        handleSelectSplitVideo(activePath, activeName);
      }
    }
  }, [activeTab, splitVideoPath, queue, videoUrl]);

  const handleRecalculateSplit = (targetMins) => {
    setSplitTargetMins(targetMins);
    const segs = autoCalculateSplitSegments(splitDuration, targetMins, splitVideoName);
    setSplitSegments(segs);
  };

  const handleUpdateSegmentTime = (index, field, value) => {
    setSplitSegments((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      if (splitSyncAdjacent && field === 'end_time' && index < updated.length - 1) {
        updated[index + 1] = { ...updated[index + 1], start_time: value };
      }
      return updated;
    });
  };

  const handleSetSegmentTimeFromPlayer = (index, field) => {
    const formatted = secondsToHHMMSS(currentTime);
    handleUpdateSegmentTime(index, field, formatted);
  };

  const handleAddSplitSegment = () => {
    const lastSeg = splitSegments[splitSegments.length - 1];
    const newStart = lastSeg ? lastSeg.end_time : '00:00:00';
    const newStartSec = HHMMSSToSeconds(newStart);
    const segDur = Math.max(60, (splitTargetMins || 30) * 60);
    const newEndSec = (splitDuration && splitDuration > newStartSec)
      ? Math.min(splitDuration, newStartSec + segDur)
      : newStartSec + segDur;
    const nextIdx = splitSegments.length + 1;
    const cleanBase = (splitVideoName || 'Video').replace(/\.[^/.]+$/, '').replace(/_dubbed$/, '').replace(/^mk_sub_/, '').trim() || 'Video';

    setSplitSegments((prev) => [
      ...prev,
      {
        id: 'seg_' + nextIdx + '_' + Math.random().toString(36).substr(2, 5),
        part_index: nextIdx,
        start_time: newStart,
        end_time: secondsToHHMMSS(newEndSec),
        output_filename: `${cleanBase}_Part_${nextIdx}.mp4`
      }
    ]);
  };

  const handleRemoveSplitSegment = (id) => {
    if (splitSegments.length <= 1) return;
    setSplitSegments((prev) => {
      const filtered = prev.filter((s) => s.id !== id);
      return filtered.map((s, i) => ({ ...s, part_index: i + 1 }));
    });
  };

  const handleExecuteSplit = async () => {
    if (!splitVideoPath) {
      alert('Please choose a video file to split.');
      return;
    }
    if (splitSegments.length === 0) {
      alert('Please configure at least one segment to split.');
      return;
    }

    // Auto-sanitize and validate split segments
    for (let i = 0; i < splitSegments.length; i++) {
      const seg = splitSegments[i];
      const sSec = HHMMSSToSeconds(seg.start_time);
      const eSec = HHMMSSToSeconds(seg.end_time);
      if (eSec > 0 && eSec <= sSec) {
        if (i === splitSegments.length - 1 && splitDuration > sSec) {
          seg.end_time = secondsToHHMMSS(splitDuration);
        } else {
          alert(`Segment ${i + 1} (${seg.output_filename}): End time (${seg.end_time}) must be after start time (${seg.start_time}).`);
          return;
        }
      }
    }

    setIsSplitting(true);
    setSplitProgress(10);
    setSplitStatusText('Preparing video split...');
    const jobId = 'split_' + Math.random().toString(36).substr(2, 9);

    const pollInterval = setInterval(async () => {
      try {
        const pRes = await fetch(`/api/render/progress/${jobId}`);
        if (pRes.ok) {
          const pData = await pRes.json();
          if (pData.progress) setSplitProgress(pData.progress);
          if (pData.message) setSplitStatusText(pData.message);
        }
      } catch (e) {}
    }, 800);

    try {
      const res = await fetch('/api/render/split', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_filename: splitVideoPath,
          segments: splitSegments.map((s) => ({
            start_time: s.start_time,
            end_time: s.end_time,
            output_filename: s.output_filename
          })),
          job_id: jobId
        })
      });

      clearInterval(pollInterval);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'Video splitting failed.');
      }

      const data = await res.json();
      setSplitProgress(100);
      setSplitResults(data.results || []);
      setSplitStatusText(`Successfully created ${data.results?.length || 0} split videos!`);
    } catch (err) {
      clearInterval(pollInterval);
      alert('Split error: ' + err.message);
    } finally {
      setIsSplitting(false);
    }
  };

  // ===================== Video Speed State & Methods =====================
  const [speedFiles, setSpeedFiles] = useState([]); // [{ id, path, name, duration, outputName }]
  const [speedValue, setSpeedValue] = useState(1.5);
  const [keepPitch, setKeepPitch] = useState(true);
  const [speedNameMode, setSpeedNameMode] = useState('original'); // 'original' | 'speed'
  const [isSpeedUploading, setIsSpeedUploading] = useState(false);
  const [isSpeedRendering, setIsSpeedRendering] = useState(false);
  const [speedProgress, setSpeedProgress] = useState(0);
  const [speedStatusText, setSpeedStatusText] = useState('');
  const [speedResults, setSpeedResults] = useState([]);
  const [showSpeedExportPicker, setShowSpeedExportPicker] = useState(false);
  const [speedExportedFiles, setSpeedExportedFiles] = useState([]);
  const speedFileInputRef = useRef(null);

  const speedPresets = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const speedTag = Number(speedValue).toFixed(2).replace(/\.?0+$/, '');

  const getSpeedStem = (name) => {
    const base = (name || 'Video').split(/[\\/]/).pop() || 'Video';
    return base.replace(/\.[^/.]+$/, '') || 'Video';
  };

  const buildSpeedOutputName = (name, mode = speedNameMode, tag = speedTag) => {
    const stem = getSpeedStem(name);
    return mode === 'speed' ? `${stem}_speed_${tag}x.mp4` : `${stem}.mp4`;
  };

  const addSpeedVideos = async (items) => {
    if (!items || items.length === 0) return;
    setSpeedResults([]);
    setShowSpeedExportPicker(false);

    const added = [];
    setSpeedFiles((prev) => {
      const existingPaths = new Set(prev.map((x) => x.path));
      const next = [...prev];
      for (const item of items) {
        if (!item?.path || existingPaths.has(item.path)) continue;
        existingPaths.add(item.path);
        const entry = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          path: item.path,
          name: item.name || item.path.split(/[\\/]/).pop() || 'Video.mp4',
          duration: item.duration || 0,
          outputName: buildSpeedOutputName(item.name || item.path)
        };
        next.push(entry);
        added.push(entry);
      }
      return next;
    });

    for (const entry of added) {
      if (entry.duration > 0) continue;
      let probedDuration = 0;
      try {
        const res = await fetch(`/api/video/probe?filename=${encodeURIComponent(entry.path)}`);
        if (res.ok) {
          const data = await res.json();
          probedDuration = data.metadata?.duration || 0;
        }
      } catch (e) {
        console.warn('Probe failed:', e);
      }
      if (!probedDuration && added.length === 1) {
        const videoEl = document.querySelector('video');
        if (videoEl && videoEl.duration && !isNaN(videoEl.duration)) {
          probedDuration = videoEl.duration;
        }
      }
      if (probedDuration > 0) {
        setSpeedFiles((prev) => prev.map((f) => (f.id === entry.id ? { ...f, duration: probedDuration } : f)));
      }
    }
  };

  const applySpeedNamingPreset = (mode) => {
    setSpeedNameMode(mode);
    setSpeedFiles((prev) => prev.map((f) => ({
      ...f,
      outputName: buildSpeedOutputName(f.name, mode, speedTag)
    })));
  };

  useEffect(() => {
    if (activeTab === 'speed' && speedFiles.length === 0) {
      const activeQueueItem = queue && queue.length > 0 ? (queue.find((q) => q.id === selectedQueueIds?.[0]) || queue[0]) : null;
      const activeName = activeQueueItem?.name || activeQueueItem?.serverFilename || 'Video.mp4';
      const activePath = activeQueueItem?.filePath || activeQueueItem?.serverFilename || videoUrl || null;
      if (activePath) {
        addSpeedVideos([{ path: activePath, name: activeName }]);
      }
    }
  }, [activeTab, speedFiles.length, queue, videoUrl]);

  const handleFetchSpeedExports = async () => {
    const files = await fetchExportedFiles();
    setSpeedExportedFiles(files);
    setShowSpeedExportPicker(true);
  };

  const handleExecuteSpeed = async () => {
    if (speedFiles.length === 0) {
      alert('Please choose at least one video file to change speed.');
      return;
    }
    if (Math.abs(speedValue - 1) < 0.01) {
      alert('Please choose a speed other than 1x.');
      return;
    }

    setIsSpeedRendering(true);
    setSpeedResults([]);
    setSpeedProgress(2);
    const total = speedFiles.length;
    const completed = [];

    try {
      for (let i = 0; i < total; i++) {
        const item = speedFiles[i];
        const jobId = 'speed_' + Math.random().toString(36).substr(2, 9);
        setSpeedStatusText(`[${i + 1}/${total}] Rendering ${item.name} at ${speedValue}x...`);

        const pollInterval = setInterval(async () => {
          try {
            const pRes = await fetch(`/api/render/progress/${jobId}`);
            if (pRes.ok) {
              const pData = await pRes.json();
              const itemPct = pData.progress || 0;
              setSpeedProgress(Math.min(99, Math.round(((i + itemPct / 100) / total) * 100)));
              if (pData.message) {
                setSpeedStatusText(`[${i + 1}/${total}] ${item.name}: ${pData.message}`);
              }
            }
          } catch (e) {}
        }, 800);

        try {
          const res = await fetch('/api/render/speed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              video_filename: item.path,
              speed: speedValue,
              keep_pitch: keepPitch,
              custom_output_filename: (item.outputName || '').trim() || buildSpeedOutputName(item.name, 'original'),
              job_id: jobId
            })
          });
          clearInterval(pollInterval);

          if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(`${item.name}: ${errData.detail || 'Video speed render failed.'}`);
          }

          const data = await res.json();
          completed.push(data);
          setSpeedResults([...completed]);
          setSpeedProgress(Math.round(((i + 1) / total) * 100));
        } catch (innerErr) {
          clearInterval(pollInterval);
          throw innerErr;
        }
      }

      setSpeedProgress(100);
      setSpeedStatusText(`Rendered ${completed.length} video${completed.length > 1 ? 's' : ''} successfully at ${speedValue}x!`);
    } catch (err) {
      alert('Speed render error: ' + err.message);
    } finally {
      setIsSpeedRendering(false);
    }
  };

  // Check if any subtitle item has Khmer TTS voice generated
  const hasKhmerVoice = React.useMemo(() => {
    return Boolean(
      subtitles && subtitles.some((s) => s.audio_url || s.audio_status === 'ready')
    );
  }, [subtitles]);

  // Burn options: Default dubbing and muting enabled by default
  const [includeDubbing, setIncludeDubbing] = useState(true);
  const [muteOriginalAudio, setMuteOriginalAudio] = useState(true);
  const [duckingVol, setDuckingVol] = useState(subSettings?.duckingVol ?? 25);
  const [smartDucking, setSmartDucking] = useState(subSettings?.smartDucking ?? true);
  const [useAmfGpu, setUseAmfGpu] = useState(subSettings?.useAmfGpu ?? true);
  const [addLogoWatermark, setAddLogoWatermark] = useState(subSettings?.addLogoWatermark ?? false);
  const [watermarkSource, setWatermarkSource] = useState('default'); // 'default' | 'custom'
  const [customLogoUrl, setCustomLogoUrl] = useState(null);
  const [customLogoFile, setCustomLogoFile] = useState(null);
  const [customLogoPath, setCustomLogoPath] = useState(null);
  const [watermarkPosition, setWatermarkPosition] = useState(subSettings?.watermarkPosition || 'top_right'); // 'top_right' | 'top_left' | 'bottom_right' | 'bottom_left'
  const [watermarkSize, setWatermarkSize] = useState(subSettings?.watermarkSize ?? 90); // 40 - 220 px
  const [watermarkOpacity, setWatermarkOpacity] = useState(subSettings?.watermarkOpacity ?? 85); // 20 - 100%
  const [watermarkMargin, setWatermarkMargin] = useState(subSettings?.watermarkMargin ?? 20); // 10 - 60 px
  const [autoPurgeCache, setAutoPurgeCache] = useState(true);

  // 1. Shape Blur & Delogo / Foreign Subtitles & Watermarks Cover Strip
  const [enableDelogo, setEnableDelogo] = useState(subSettings?.enableDelogo || false);
  const [delogoMode, setDelogoMode] = useState(subSettings?.delogoMode || 'blur'); // 'blur' | 'pixelate' | 'black_bar' | 'frosted'
  const [delogoArea, setDelogoArea] = useState(subSettings?.delogoArea || 'bottom_subtitles'); // 'bottom_subtitles' | 'top_banner' | 'top_right' | 'top_left' | 'custom'
  const [delogoHeightPct, setDelogoHeightPct] = useState(subSettings?.delogoHeightPct !== undefined ? subSettings.delogoHeightPct : 14); // 3 - 60%
  const [delogoXPct, setDelogoXPct] = useState(subSettings?.delogoXPct !== undefined ? subSettings.delogoXPct : 0); // 0 - 95%
  const [delogoYPct, setDelogoYPct] = useState(subSettings?.delogoYPct !== undefined ? subSettings.delogoYPct : 86); // 0 - 95%
  const [delogoWPct, setDelogoWPct] = useState(subSettings?.delogoWPct !== undefined ? subSettings.delogoWPct : 100); // 4 - 100%
  const [delogoShape, setDelogoShape] = useState(subSettings?.delogoShape || 'rectangle'); // 'rectangle' | 'pill'

  // Video Preview Player State
  const previewVideoRef = useRef(null);
  const previewContainerRef = useRef(null);
  const videoFileInputRef = useRef(null);
  const [localVideoUrl, setLocalVideoUrl] = useState(null);
  const [selectedQueueIndex, setSelectedQueueIndex] = useState(0);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewCurrentTime, setPreviewCurrentTime] = useState(currentTime || 0);
  const [previewDuration, setPreviewDuration] = useState(0);
  const [isPreviewMuted, setIsPreviewMuted] = useState(true);

  // Compute effective real-time video URL from local file, prop, or queue items
  const activeVideoSrc = useMemo(() => {
    if (localVideoUrl) return localVideoUrl;
    if (videoUrl) return videoUrl;
    if (queue && queue.length > 0) {
      const q = queue[selectedQueueIndex] || queue[0];
      if (q?.url) return q.url;
      if (q?.file instanceof File || q?.file instanceof Blob) {
        try {
          return URL.createObjectURL(q.file);
        } catch {
          // ignore
        }
      }
      if (q?.serverFilename) return `/api/video/${q.serverFilename}`;
    }
    return null;
  }, [localVideoUrl, videoUrl, queue, selectedQueueIndex]);

  const handleSelectLocalPreviewVideo = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setLocalVideoUrl(url);
    }
  };

  // Dragging & Resizing Shape Blur Box
  const [isDraggingBlur, setIsDraggingBlur] = useState(false);
  const [isResizingBlur, setIsResizingBlur] = useState(false);
  const dragStartRef = useRef({ mouseX: 0, mouseY: 0, startX: 0, startY: 0, startW: 0, startH: 0 });

  // Sync preview player with video URL and initial currentTime
  useEffect(() => {
    if (previewVideoRef.current && currentTime !== undefined) {
      previewVideoRef.current.currentTime = currentTime;
      setPreviewCurrentTime(currentTime);
    }
  }, [isOpen, currentTime]);

  const togglePreviewPlay = () => {
    if (!previewVideoRef.current) return;
    if (isPlayingPreview) {
      previewVideoRef.current.pause();
      setIsPlayingPreview(false);
    } else {
      previewVideoRef.current.play().then(() => setIsPlayingPreview(true)).catch(() => {});
    }
  };

  const handlePreviewSeek = (timeSec) => {
    if (previewVideoRef.current) {
      previewVideoRef.current.currentTime = timeSec;
      setPreviewCurrentTime(timeSec);
    }
  };

  // Dynamic subtitle text matching current preview time
  const currentSubtitleText = React.useMemo(() => {
    if (subtitleMode === 'none') return '';
    if (subtitles && subtitles.length > 0) {
      const activeItem = subtitles.find(
        (s) => previewCurrentTime >= s.start_time && previewCurrentTime <= s.end_time
      );
      if (activeItem) {
        if (subtitleMode === 'original') return activeItem.text;
        return activeItem.translated_text || activeItem.text;
      }
    }
    return sampleSubtitleText;
  }, [subtitles, subtitleMode, previewCurrentTime, sampleSubtitleText]);

  const applyDelogoPreset = (preset) => {
    let newX = delogoXPct;
    let newY = delogoYPct;
    let newW = delogoWPct;
    let newH = delogoHeightPct;
    if (preset === 'bottom_subtitles') {
      newX = 0;
      newY = 86;
      newW = 100;
      newH = 14;
    } else if (preset === 'top_banner') {
      newX = 0;
      newY = 0;
      newW = 100;
      newH = 14;
    } else if (preset === 'top_right') {
      newX = 76;
      newY = 0;
      newW = 24;
      newH = 13;
    } else if (preset === 'top_left') {
      newX = 0;
      newY = 0;
      newW = 24;
      newH = 13;
    } else if (preset === 'custom') {
      if (delogoWPct === 100 && delogoXPct === 0 && delogoYPct === 86) {
        newX = 35;
        newY = 75;
        newW = 30;
        newH = 15;
      }
    }
    setDelogoArea(preset);
    setDelogoXPct(newX);
    setDelogoYPct(newY);
    setDelogoWPct(newW);
    setDelogoHeightPct(newH);
    updateSettings({
      delogoArea: preset,
      delogoXPct: newX,
      delogoYPct: newY,
      delogoWPct: newW,
      delogoHeightPct: newH
    });
  };

  const handleBlurMouseDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    setIsDraggingBlur(true);
    setDelogoArea('custom');
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: delogoXPct,
      startY: delogoYPct,
      startW: delogoWPct,
      startH: delogoHeightPct,
      latest: { delogoArea: 'custom', delogoXPct, delogoYPct, delogoWPct, delogoHeightPct }
    };
  };

  const handleResizeMouseDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    setIsResizingBlur(true);
    setDelogoArea('custom');
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: delogoXPct,
      startY: delogoYPct,
      startW: delogoWPct,
      startH: delogoHeightPct,
      latest: { delogoArea: 'custom', delogoXPct, delogoYPct, delogoWPct, delogoHeightPct }
    };
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isDraggingBlur && !isResizingBlur) return;
      const container = previewContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const deltaXPercent = ((e.clientX - dragStartRef.current.mouseX) / rect.width) * 100;
      const deltaYPercent = ((e.clientY - dragStartRef.current.mouseY) / rect.height) * 100;

      if (isDraggingBlur) {
        const curW = dragStartRef.current.startW;
        const curH = dragStartRef.current.startH;
        const newX = Math.max(0, Math.min(100 - curW, Math.round(dragStartRef.current.startX + deltaXPercent)));
        const newY = Math.max(0, Math.min(100 - curH, Math.round(dragStartRef.current.startY + deltaYPercent)));
        setDelogoXPct(newX);
        setDelogoYPct(newY);
        dragStartRef.current.latest = {
          delogoArea: 'custom',
          delogoXPct: newX,
          delogoYPct: newY,
          delogoWPct: curW,
          delogoHeightPct: curH
        };
      } else if (isResizingBlur) {
        const curX = dragStartRef.current.startX;
        const curY = dragStartRef.current.startY;
        const newW = Math.max(5, Math.min(100 - curX, Math.round(dragStartRef.current.startW + deltaXPercent)));
        const newH = Math.max(3, Math.min(100 - curY, Math.round(dragStartRef.current.startH + deltaYPercent)));
        setDelogoWPct(newW);
        setDelogoHeightPct(newH);
        dragStartRef.current.latest = {
          delogoArea: 'custom',
          delogoXPct: curX,
          delogoYPct: curY,
          delogoWPct: newW,
          delogoHeightPct: newH
        };
      }
    };

    const handleMouseUp = () => {
      setIsDraggingBlur(false);
      setIsResizingBlur(false);
      if (dragStartRef.current?.latest) {
        updateSettings(dragStartRef.current.latest);
      }
    };

    if (isDraggingBlur || isResizingBlur) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingBlur, isResizingBlur]);

  // 2. Anti-Copyright Safe Shield (Content-ID Bypass)
  const [enableAntiCopyright, setEnableAntiCopyright] = useState(subSettings?.enableAntiCopyright ?? false);
  const [antiCopyrightFlip, setAntiCopyrightFlip] = useState(subSettings?.antiCopyrightFlip ?? true);
  const [antiCopyrightZoom, setAntiCopyrightZoom] = useState(subSettings?.antiCopyrightZoom ?? 1.03); // 1.01 - 1.08
  const [antiCopyrightColor, setAntiCopyrightColor] = useState(subSettings?.antiCopyrightColor ?? true);
  const [antiCopyrightSpeed, setAntiCopyrightSpeed] = useState(subSettings?.antiCopyrightSpeed ?? 1.03); // 1.01 - 1.08

  // 3. Dedicated Video Mirror & Screen Flip Transform
  const [mirrorHorizontal, setMirrorHorizontal] = useState(false);
  const [flipVertical, setFlipVertical] = useState(false);
  const [rotateAngle, setRotateAngle] = useState(0); // 0, 90, 180, 270
  const [isQuickMirroring, setIsQuickMirroring] = useState(false);
  const [quickMirrorResult, setQuickMirrorResult] = useState(null);

  // Tool 4: Auto Intro / Outro & Sponsor Appender
  const [enableIntro, setEnableIntro] = useState(false);
  const [introVideoPath, setIntroVideoPath] = useState('');
  const [introVideoName, setIntroVideoName] = useState('');
  const [isUploadingIntro, setIsUploadingIntro] = useState(false);
  const [enableOutro, setEnableOutro] = useState(false);
  const [outroVideoPath, setOutroVideoPath] = useState('');
  const [outroVideoName, setOutroVideoName] = useState('');
  const [isUploadingOutro, setIsUploadingOutro] = useState(false);
  const [introOutroScope, setIntroOutroScope] = useState('each'); // 'each' or 'full_only'
  const introFileInputRef = useRef(null);
  const outroFileInputRef = useRef(null);

  // Tool 5: Dynamic Episode Header & Badge Overlay
  const [enableEpisodeBadge, setEnableEpisodeBadge] = useState(false);
  const [episodeBadgeTemplate, setEpisodeBadgeTemplate] = useState('ភាគទី {ep}');
  const [episodeBadgeStart, setEpisodeBadgeStart] = useState(1);
  const [episodeBadgePosition, setEpisodeBadgePosition] = useState('top_left'); // 'top_left', 'top_right', 'top_center', 'bottom_left', 'bottom_right'
  const [episodeBadgeStyle, setEpisodeBadgeStyle] = useState('glass_pill'); // 'glass_pill', 'cinema_red', 'gold_badge', 'dark_box'
  const [episodeBadgeFontSize, setEpisodeBadgeFontSize] = useState(22);
  const [episodeBadgeDuration, setEpisodeBadgeDuration] = useState('always'); // 'always' or 'intro_10s'

  // Tool 6: Text Watermark & Auto-Move Position
  const [enableTextWatermark, setEnableTextWatermark] = useState(false);
  const [textWatermarkText, setTextWatermarkText] = useState('@MKMovie');
  const [textWatermarkPosition, setTextWatermarkPosition] = useState('top_right'); // 'top_right' | 'top_left' | 'bottom_right' | 'bottom_left'
  const [textWatermarkStyle, setTextWatermarkStyle] = useState('shadow'); // 'shadow' | 'pill' | 'box'
  const [textWatermarkFontSize, setTextWatermarkFontSize] = useState(18); // 12 - 36px
  const [textWatermarkOpacity, setTextWatermarkOpacity] = useState(80); // 10 - 100%
  const [textWatermarkColor, setTextWatermarkColor] = useState('#ffffff');
  const [watermarkAutoMove, setWatermarkAutoMove] = useState(false);
  const [watermarkMoveInterval, setWatermarkMoveInterval] = useState(30); // 15, 30, 45, 60
  const [watermarkMoveMode, setWatermarkMoveMode] = useState('corner_rotate'); // 'corner_rotate' | 'ghost_flash'

  const previewBadgeText = useMemo(() => {
    if (!enableEpisodeBadge) return '';
    const epNum = episodeBadgeStart || 1;
    const totalNum = (queue && queue.length > 0) ? queue.length : 1;
    const currentVid = (queue && queue[selectedQueueIndex]?.name) || 'Movie_Series';
    const cleanTitle = currentVid.replace(/\.[^/.]+$/, '').replace(/_dubbed$/, '').replace(/^mk_sub_/, '');
    return (episodeBadgeTemplate || 'ភាគទី {ep}')
      .replace(/{ep}/g, epNum)
      .replace(/{ep_pad}/g, String(epNum).padStart(2, '0'))
      .replace(/{total}/g, totalNum)
      .replace(/{title}/g, cleanTitle);
  }, [enableEpisodeBadge, episodeBadgeStart, queue, selectedQueueIndex, episodeBadgeTemplate]);

  const handleIntroFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIntroVideoName(file.name);
    setIsUploadingIntro(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload/video', { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        setIntroVideoPath(data.filename || data.path || file.name);
      }
    } catch (err) {
      console.warn('Could not upload intro video:', err);
    } finally {
      setIsUploadingIntro(false);
    }
  };

  const handleOutroFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setOutroVideoName(file.name);
    setIsUploadingOutro(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload/video', { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        setOutroVideoPath(data.filename || data.path || file.name);
      }
    } catch (err) {
      console.warn('Could not upload outro video:', err);
    } finally {
      setIsUploadingOutro(false);
    }
  };

  // 7. Endless BGM Auto-Crossfader & Cinematic Fader
  const [bgmCrossfade, setBgmCrossfade] = useState(true);
  const [bgmFadeIn, setBgmFadeIn] = useState(2.0); // seconds
  const [bgmFadeOut, setBgmFadeOut] = useState(3.0); // seconds

  const logoFileInputRef = React.useRef(null);

  const handleCustomLogoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCustomLogoFile(file);
    const localPreview = URL.createObjectURL(file);
    setCustomLogoUrl(localPreview);
    setWatermarkSource('custom');

    // Pre-upload to backend so path is ready immediately
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload/logo', {
        method: 'POST',
        body: formData
      });
      if (res.ok) {
        const data = await res.json();
        setCustomLogoPath(data.filename);
      }
    } catch (err) {
      console.warn('Could not pre-upload custom logo:', err);
    }
  };

  const activeLogoSrc = watermarkSource === 'custom' && customLogoUrl ? customLogoUrl : '/logo.png';

  const handleDubbingToggle = (e) => {
    const checked = e.target.checked;
    setIncludeDubbing(checked);
    if (!checked) {
      // When dubbed audio is turned off, do NOT mute original video audio
      setMuteOriginalAudio(false);
    } else {
      setMuteOriginalAudio(true);
    }
  };

  const handleQuickMirrorExport = async () => {
    const qItem = (queue && queue[selectedQueueIndex]) || (queue && queue[0]) || null;
    const filename = qItem?.serverFilename || qItem?.name || (videoUrl ? videoUrl.split('/').pop().split('?')[0] : null);
    if (!filename) {
      alert('No video available to mirror. Please load a video first.');
      return;
    }
    const filePath = qItem?.filePath || null;
    setIsQuickMirroring(true);
    setQuickMirrorResult(null);
    try {
      const res = await fetch('/api/render/mirror', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_filename: filename,
          video_file_path: filePath,
          mirror_horizontal: mirrorHorizontal,
          flip_vertical: flipVertical,
          rotate_angle: rotateAngle,
          use_amf_gpu: useAmfGpu
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Failed to mirror video');
      }
      const data = await res.json();
      setQuickMirrorResult(data);
    } catch (err) {
      alert(`Mirror Export Error: ${err.message}`);
    } finally {
      setIsQuickMirroring(false);
    }
  };

  // Build one canonical options object so single / batch / combine render modes
  // all receive exactly the same edited tool settings (logo, watermark, delogo,
  // mirror, intro/outro, badge, text watermark, audio mixer, etc.).
  const buildRenderOptions = (overrides = {}) => {
    const options = {
      subtitle_style: stylePreset,
      primary_color: stylePreset === 'anime_bold'
        ? '&H0000FFFF'
        : stylePreset === 'cinema_gold'
        ? '&H0014D7FF'
        : stylePreset === 'horror_red'
        ? '&H002A2AFF'
        : (stylePreset === 'modern_yellow' || stylePreset === 'box_yellow')
        ? '&H0000FFFF'
        : '&H00FFFFFF',
      outline_color: '&H00000000',
      font_name: fontName,
      font_size: fontSize,
      subtitle_position: position,
      vertical_offset: verticalOffset,
      subtitle_mode: subtitleMode,
      burn_subtitles: subtitleMode !== 'none',
      use_translation: subtitleMode === 'khmer',
      include_dubbing: includeDubbing,
      mute_original_audio: includeDubbing ? (subSettings?.muteOriginalAudio !== undefined ? Boolean(subSettings.muteOriginalAudio) : muteOriginalAudio) : false,
      add_logo_watermark: addLogoWatermark,
      watermark_custom_path: (watermarkSource === 'custom' && customLogoPath) ? customLogoPath : null,
      watermark_custom_file: (watermarkSource === 'custom' && customLogoFile) ? customLogoFile : null,
      watermark_position: watermarkPosition,
      watermark_size: watermarkSize,
      watermark_opacity: watermarkOpacity / 100,
      watermark_margin: watermarkMargin,
      background_ducking_volume: duckingVol / 100,
      original_audio_volume: subSettings?.originalAudioVolume !== undefined ? (subSettings.originalAudioVolume > 1.5 ? subSettings.originalAudioVolume / 100 : subSettings.originalAudioVolume) : 1.0,
      dubbing_volume: subSettings?.dubbingVolume !== undefined ? (subSettings.dubbingVolume > 1.5 ? subSettings.dubbingVolume / 100 : subSettings.dubbingVolume) : 1.0,
      smart_ducking: smartDucking,
      bgm_crossfade: bgmCrossfade,
      bgm_fade_in: parseFloat(bgmFadeIn) || 2.0,
      bgm_fade_out: parseFloat(bgmFadeOut) || 3.0,
      enable_delogo: enableDelogo,
      delogo_mode: delogoMode,
      delogo_area: delogoArea,
      delogo_height_pct: (parseFloat(delogoHeightPct) || 14) / 100,
      delogo_x_pct: (parseFloat(delogoXPct) || 0) / 100,
      delogo_y_pct: (parseFloat(delogoYPct) || 0) / 100,
      delogo_w_pct: (parseFloat(delogoWPct) || 100) / 100,
      delogo_shape: delogoShape,
      video_file_path: (queue && queue[selectedQueueIndex]?.filePath) || (queue && queue[0]?.filePath) || null,
      enable_anti_copyright: enableAntiCopyright,
      anti_copyright_flip: antiCopyrightFlip,
      anti_copyright_zoom: parseFloat(antiCopyrightZoom) || 1.03,
      anti_copyright_color: antiCopyrightColor,
      anti_copyright_speed: parseFloat(antiCopyrightSpeed) || 1.03,
      aspect_ratio: '16:9',
      mirror_horizontal: mirrorHorizontal,
      flip_vertical: flipVertical,
      rotate_angle: rotateAngle,
      use_amf_gpu: useAmfGpu,
      enable_intro: enableIntro,
      intro_video_path: introVideoPath || null,
      enable_outro: enableOutro,
      outro_video_path: outroVideoPath || null,
      intro_outro_scope: introOutroScope,
      enable_episode_badge: enableEpisodeBadge,
      episode_badge_template: episodeBadgeTemplate,
      episode_badge_start: parseInt(episodeBadgeStart, 10) || 1,
      episode_badge_position: episodeBadgePosition,
      episode_badge_style: episodeBadgeStyle,
      episode_badge_font_size: parseInt(episodeBadgeFontSize, 10) || 22,
      episode_badge_duration: episodeBadgeDuration,
      episode_badge_text: previewBadgeText,
      enable_text_watermark: enableTextWatermark,
      text_watermark_text: textWatermarkText || null,
      text_watermark_position: textWatermarkPosition,
      text_watermark_style: textWatermarkStyle,
      text_watermark_font_size: parseInt(textWatermarkFontSize, 10) || 18,
      text_watermark_opacity: (parseFloat(textWatermarkOpacity) || 80) / 100,
      text_watermark_color: textWatermarkColor,
      watermark_auto_move: watermarkAutoMove,
      watermark_move_interval: parseInt(watermarkMoveInterval, 10) || 30,
      watermark_move_mode: watermarkMoveMode,
      combine_into_one: renderScope === 'batch' && batchOutputMode === 'combine',
      combined_filename: combinedTitle || 'Combined_Full_Movie.mp4',
      batch_output_mode: batchOutputMode,
      chunk_groups: batchOutputMode === 'chunk' ? chunkGroups.map((g) => ({
        part_index: g.part_index,
        custom_filename: g.custom_filename,
        item_indices: g.item_indices
      })) : null,
      ...overrides
    };
    return options;
  };

  // Centralized Burn / Render Submit Handler (Powers both inline button and persistent sticky footer)
  const handleExecuteBurn = (overrides = {}) => {
    const options = buildRenderOptions(overrides);
    if (renderScope === 'batch' && onBatchRender) {
      onBatchRender(options);
      onClose();
    } else {
      onRenderBurn(options);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay">
      <div
        className="modal-card"
        style={{
          maxWidth: '960px',
          width: '95vw',
          height: '88vh',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
          borderRadius: '12px',
          boxSizing: 'border-box',
          backgroundColor: 'var(--bg-panel)'
        }}
      >
        {/* Sticky Modal Header */}
        <div style={{
          padding: '14px 20px',
          borderBottom: '1px solid var(--border-color)',
          backgroundColor: 'var(--bg-panel)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          zIndex: 10
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <img src="/logo.png" alt="MK" style={{ width: '24px', height: '24px', borderRadius: '50%', border: '1px solid #ef4444' }} />
              <h3 style={{ fontSize: '17px', fontWeight: 700, color: 'var(--text-bright)' }}>
                MK Studio Tools
              </h3>
            </div>

            {/* Mode Tabs */}
            <div style={{ display: 'flex', gap: '4px', backgroundColor: 'var(--bg-base)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
              <button
                type="button"
                onClick={() => setActiveTab('burn')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: 'none',
                  backgroundColor: activeTab === 'burn' ? 'rgba(239, 68, 68, 0.2)' : 'transparent',
                  color: activeTab === 'burn' ? '#f87171' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Flame size={12} />
                <span>Render Video</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('merge')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: 'none',
                  backgroundColor: activeTab === 'merge' ? 'rgba(56, 189, 248, 0.2)' : 'transparent',
                  color: activeTab === 'merge' ? '#38bdf8' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Layers size={12} />
                <span>Merge Files</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('split')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: 'none',
                  backgroundColor: activeTab === 'split' ? 'rgba(168, 85, 247, 0.2)' : 'transparent',
                  color: activeTab === 'split' ? '#c084fc' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Scissors size={12} />
                <span>Split Video</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('speed')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: 'none',
                  backgroundColor: activeTab === 'speed' ? 'rgba(245, 158, 11, 0.2)' : 'transparent',
                  color: activeTab === 'speed' ? '#fbbf24' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <Gauge size={12} />
                <span>Speed</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('subs')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: 'none',
                  backgroundColor: activeTab === 'subs' ? 'rgba(6, 182, 212, 0.2)' : 'transparent',
                  color: activeTab === 'subs' ? '#06b6d4' : 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <FileText size={12} />
                <span>Export Subs</span>
              </button>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button onClick={onClose} className="btn-secondary" style={{ padding: '4px 8px' }}>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Scrollable Modal Content Body */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '18px 22px',
            minHeight: 0
          }}
        >

        {activeTab === 'burn' ? (
          /* ================= Unified One-Click Render Video Studio ================= */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Banner / Info */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                borderRadius: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(239, 68, 68, 0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#f87171'
                  }}
                >
                  <Flame size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-bright)' }}>
                    Unified Video Render Studio (Hardsub & Dubbing)
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Render video with burned subtitles, neural Khmer voiceover & AMF GPU acceleration.
                  </div>
                </div>
              </div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#f87171', backgroundColor: 'rgba(239, 68, 68, 0.15)', padding: '4px 8px', borderRadius: '6px' }}>
                {queue && queue.length > 0 ? `${queue.length} Episodes in Queue` : '1 Video Active'}
              </div>
            </div>

            {/* Quick Status Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
              <div style={{ backgroundColor: 'var(--bg-base)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '10px' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Subtitles</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#38bdf8', marginTop: '2px' }}>
                  {subtitles.length} Lines
                </div>
              </div>
              <div style={{ backgroundColor: 'var(--bg-base)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '10px' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Audio Dubbing</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#34d399', marginTop: '2px' }}>
                  {subtitles.some(s => s.audio_url || s.audio_status === 'ready') ? 'Voice Ready 🎙️' : 'Auto-Generate'}
                </div>
              </div>
              <div style={{ backgroundColor: 'var(--bg-base)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '10px' }}>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>GPU Acceleration</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#fbbf24', marginTop: '2px' }}>
                  ⚡ AMD AMF
                </div>
              </div>
            </div>

            {/* Video Queue Preview List */}
            {queue && queue.length > 1 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  វីដេអូទាំងអស់ក្នុង Queue ({queue.length} ភាគ) ៖
                </div>
                <div
                  style={{
                    maxHeight: '160px',
                    overflowY: 'auto',
                    backgroundColor: 'var(--bg-base)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    padding: '6px'
                  }}
                >
                  {queue.map((item, idx) => (
                    <div
                      key={item.id || idx}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        backgroundColor: 'rgba(255, 255, 255, 0.02)',
                        marginBottom: '4px',
                        fontSize: '11px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                        <span style={{ color: '#94a3b8', fontFamily: 'monospace', minWidth: '22px' }}>#{idx + 1}</span>
                        <span style={{ fontWeight: 500, color: 'var(--text-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.name || item.serverFilename}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                        <span style={{ fontSize: '10px', color: '#94a3b8' }}>{formatTime(item.duration)}</span>
                        {item.export_filename ? (
                          <span style={{ fontSize: '10px', color: '#34d399', backgroundColor: 'rgba(16, 185, 129, 0.15)', padding: '2px 6px', borderRadius: '4px' }}>
                            ✓ Rendered
                          </span>
                        ) : (
                          <span style={{ fontSize: '10px', color: '#38bdf8', backgroundColor: 'rgba(56, 189, 248, 0.15)', padding: '2px 6px', borderRadius: '4px' }}>
                            Ready
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* UNIFIED RENDER BUTTON WITH DROPDOWN */}
            <div style={{ marginTop: '12px', padding: '16px', backgroundColor: 'rgba(0, 0, 0, 0.25)', borderRadius: '10px', border: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-bright)' }}>
                  ជ្រើសរើសរបៀប Render (Select Render Mode):
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  {selectedRenderMode === 'single' && '⚡ Render តែវីដេអូភាគនេះ (Render Active Video Only)'}
                  {selectedRenderMode === 'batch_all' && `🚀 Render គ្រប់ភាគទាំងអស់ក្នុង Queue (${queue.length} Videos) ជា File ដាច់ដោយឡែក`}
                  {selectedRenderMode === 'combine_all' && `🎞️ Render គ្រប់ភាគទាំងអស់ និងតភ្ជាប់ចូលគ្នាជា ១ រឿងពេញ (Full Movie)`}
                </div>
              </div>

              {/* Single Unified Button with Dropdown */}
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'stretch',
                    borderRadius: '8px',
                    overflow: 'hidden',
                    background: isProcessing || isBatchRendering
                      ? '#1e3a8a'
                      : 'linear-gradient(135deg, #ef4444 0%, #ea580c 100%)',
                    boxShadow: '0 4px 14px rgba(239, 68, 68, 0.4)'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedRenderMode === 'combine_all') {
                        if (onBatchRender) onBatchRender(buildRenderOptions({
                          combine_into_one: true,
                          batch_output_mode: 'combine',
                          combined_filename: combinedTitle || 'Combined_Full_Movie.mp4'
                        }));
                      } else if (selectedRenderMode === 'batch_all') {
                        if (onBatchRender) onBatchRender(buildRenderOptions({
                          combine_into_one: false,
                          batch_output_mode: 'separate'
                        }));
                      } else {
                        handleExecuteBurn();
                      }
                      onClose();
                    }}
                    disabled={isProcessing || isBatchRendering}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '9px 14px',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: isProcessing || isBatchRendering ? 'not-allowed' : 'pointer',
                      border: 'none',
                      background: 'transparent',
                      color: '#ffffff'
                    }}
                  >
                    {(isProcessing || isBatchRendering) ? (
                      <>
                        <Loader2 size={14} className="animate-spin" />
                        <span>Rendering...</span>
                      </>
                    ) : (
                      <>
                        <Flame size={14} />
                        <span>
                          {selectedRenderMode === 'single' && 'One-Click Render Video Only'}
                          {selectedRenderMode === 'batch_all' && `Render All Queue (${queue.length})`}
                          {selectedRenderMode === 'combine_all' && 'Render & Combine All Videos'}
                        </span>
                      </>
                    )}
                  </button>

                  {/* Dropdown Toggle Caret */}
                  <button
                    type="button"
                    onClick={() => setRenderDropdownOpen((prev) => !prev)}
                    disabled={isProcessing || isBatchRendering}
                    style={{
                      padding: '0 10px',
                      background: 'rgba(0, 0, 0, 0.2)',
                      border: 'none',
                      borderLeft: '1px solid rgba(255, 255, 255, 0.2)',
                      color: '#ffffff',
                      cursor: isProcessing || isBatchRendering ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    title="Choose Render Mode"
                  >
                    <ChevronDown size={14} />
                  </button>
                </div>

                {/* Dropdown Menu Popup */}
                {renderDropdownOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 'calc(100% + 8px)',
                      right: 0,
                      minWidth: '310px',
                      backgroundColor: 'var(--bg-panel, #1e222b)',
                      border: '1px solid var(--border-color, #2d3343)',
                      borderRadius: '8px',
                      padding: '6px',
                      boxShadow: '0 12px 30px rgba(0, 0, 0, 0.7)',
                      zIndex: 99999,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px'
                    }}
                  >
                    {/* Option 1: Render video only */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRenderMode('single');
                        setRenderDropdownOpen(false);
                        handleExecuteBurn();
                        onClose();
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: selectedRenderMode === 'single' ? '1px solid rgba(239, 68, 68, 0.4)' : 'none',
                        backgroundColor: selectedRenderMode === 'single' ? 'rgba(239, 68, 68, 0.15)' : 'transparent',
                        color: '#f1f5f9',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ color: '#f87171', marginTop: '2px' }}>⚡</div>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#f87171' }}>
                          Render video only (ភាគនេះប៉ុណ្ណោះ)
                        </div>
                        <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                          Render តែវីដេអូដែលកំពុងបើកនៅលើអេក្រង់បច្ចុប្បន្ន
                        </div>
                      </div>
                    </button>

                    {/* Option 2: Render all queue */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRenderMode('batch_all');
                        setRenderDropdownOpen(false);
                        if (onBatchRender) onBatchRender(buildRenderOptions({
                          combine_into_one: false,
                          batch_output_mode: 'separate'
                        }));
                        onClose();
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: selectedRenderMode === 'batch_all' ? '1px solid rgba(16, 185, 129, 0.4)' : 'none',
                        backgroundColor: selectedRenderMode === 'batch_all' ? 'rgba(16, 185, 129, 0.15)' : 'transparent',
                        color: '#f1f5f9',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ color: '#34d399', marginTop: '2px' }}>🚀</div>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#34d399' }}>
                          Render all queue (Render គ្រប់ភាគទាំងអស់)
                        </div>
                        <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                          Render គ្រប់ភាគទាំងអស់ក្នុង Queue ({queue.length} ភាគ) ជា File ដាច់ដោយឡែក
                        </div>
                      </div>
                    </button>

                    {/* Option 3: Render video and combine all video */}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRenderMode('combine_all');
                        setRenderDropdownOpen(false);
                        if (onBatchRender) onBatchRender(buildRenderOptions({
                          combine_into_one: true,
                          batch_output_mode: 'combine',
                          combined_filename: combinedTitle || 'Combined_Full_Movie.mp4'
                        }));
                        onClose();
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: selectedRenderMode === 'combine_all' ? '1px solid rgba(139, 92, 246, 0.4)' : 'none',
                        backgroundColor: selectedRenderMode === 'combine_all' ? 'rgba(139, 92, 246, 0.15)' : 'transparent',
                        color: '#f1f5f9',
                        textAlign: 'left',
                        cursor: 'pointer'
                      }}
                    >
                      <div style={{ color: '#a78bfa', marginTop: '2px' }}>🎞️</div>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#c4b5fd' }}>
                          Render video and combine all video (ផ្គុំជា ១ រឿងពេញ)
                        </div>
                        <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                          Render គ្រប់ភាគទាំងអស់ និងតភ្ជាប់ចូលគ្នាជា ១ វីដេអូវែងតែមួយ (Full Movie)
                        </div>
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : activeTab === 'merge' ? (
          /* ================= Merge / Concat Files Form ================= */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Banner / Info */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                backgroundColor: 'rgba(56, 189, 248, 0.08)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                borderRadius: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(56, 189, 248, 0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#38bdf8'
                  }}
                >
                  <Layers size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-bright)' }}>
                    Direct Video Merger & Combiner
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Stitch multiple video files into 1 full movie video without re-encoding everything from scratch.
                  </div>
                </div>
              </div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#38bdf8', backgroundColor: 'rgba(56, 189, 248, 0.15)', padding: '4px 8px', borderRadius: '6px' }}>
                {mergeFiles.length} {mergeFiles.length === 1 ? 'Video' : 'Videos'}
              </div>
            </div>

            {/* Success Result View if merge finished */}
            {mergeResult && (
              <div
                style={{
                  padding: '16px',
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  borderRadius: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  textAlign: 'center'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#34d399', fontWeight: 600, fontSize: '14px' }}>
                  <CheckCircle2 size={18} />
                  <span>Merged Video Successfully Created!</span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-bright)', wordBreak: 'break-all', fontFamily: 'monospace', backgroundColor: 'rgba(0,0,0,0.3)', padding: '6px 10px', borderRadius: '6px' }}>
                  {mergeResult.export_filename}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await fetch('/api/exports/open-folder', { method: 'POST' });
                      } catch (e) {
                        console.warn(e);
                      }
                    }}
                    className="btn-secondary"
                    style={{ fontSize: '12px', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <FolderCheck size={14} style={{ color: '#34d399' }} />
                    <span>Open in Folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadFile({ downloadUrl: mergeResult.download_url, filename: mergeResult.export_filename || 'merged_video.mp4', openFolder: true })}
                    className="btn-primary"
                    style={{ fontSize: '12px', padding: '6px 14px', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Download size={14} />
                    <span>Download Merged Video</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMergeResult(null)}
                    className="btn-secondary"
                    style={{ fontSize: '12px', padding: '6px 12px' }}
                  >
                    Merge Another Set
                  </button>
                </div>
              </div>
            )}

            {/* Action Toolbar to Add Files */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="file"
                multiple
                accept="video/*"
                ref={mergeFileInputRef}
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    handleUploadLocalMergeFiles(Array.from(e.target.files));
                  }
                }}
              />
              <button
                type="button"
                onClick={() => mergeFileInputRef.current?.click()}
                disabled={isUploadingMerge || isMerging}
                className="btn-secondary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '7px 12px', borderColor: 'rgba(56, 189, 248, 0.4)', color: '#38bdf8' }}
              >
                {isUploadingMerge ? <Loader2 size={13} className="animate-spin" /> : <FolderOpen size={13} />}
                <span>+ Select Any Video File(s)</span>
              </button>

              {queue && queue.length > 0 && (
                <button
                  type="button"
                  onClick={handleAddFromQueue}
                  disabled={isMerging}
                  className="btn-secondary"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '7px 12px' }}
                  title="Add all videos currently in the studio queue"
                >
                  <Film size={13} style={{ color: '#f59e0b' }} />
                  <span>+ Add from Queue ({queue.length})</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleFetchExports}
                disabled={isMerging}
                className="btn-secondary"
                style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '7px 12px' }}
                title="Choose from rendered dubbed export videos"
              >
                <FolderCheck size={13} style={{ color: '#34d399' }} />
                <span>+ Add from Rendered Exports</span>
              </button>

              {mergeFiles.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setMergeFiles((prev) => {
                      const sorted = [...prev].sort((a, b) => {
                        return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
                      });
                      return sorted;
                    });
                  }}
                  disabled={isMerging}
                  className="btn-secondary"
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', padding: '7px 12px' }}
                  title="Automatically sort all episodes numerically by episode number (Ep 1, Ep 2, ... Ep 10)"
                >
                  <ArrowUpDown size={13} style={{ color: '#38bdf8' }} />
                  <span>Sort Episodes (1-9)</span>
                </button>
              )}

              {mergeFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setMergeFiles([])}
                  disabled={isMerging}
                  className="btn-secondary"
                  style={{ marginLeft: 'auto', fontSize: '11px', color: '#f87171', padding: '6px 10px', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                  <Trash2 size={12} />
                  <span>Clear All</span>
                </button>
              )}
            </div>

            {/* Uploading Status Banner */}
            {isUploadingMerge && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '8px', backgroundColor: 'rgba(56, 189, 248, 0.1)', color: '#38bdf8', fontSize: '12px' }}>
                <Loader2 size={14} className="animate-spin" />
                <span>{mergeUploadStatus || 'Uploading local videos to studio...'}</span>
              </div>
            )}

            {/* Export Picker Dropdown */}
            {showExportPicker && (
              <ExportedVideoPicker
                title="Choose Rendered Video to Add:"
                files={exportedFilesList}
                onSelect={handleSelectExportedFile}
                onClose={() => setShowExportPicker(false)}
              />
            )}

            {/* Reorderable Videos Sequence List */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  Playback Order Sequence ({mergeFiles.length} items):
                </label>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Use ▲ ▼ to adjust playback sequence</span>
              </div>

              {mergeFiles.length === 0 ? (
                <div
                  style={{
                    padding: '30px 16px',
                    border: '2px dashed var(--border-color)',
                    borderRadius: '10px',
                    textAlign: 'center',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '8px',
                    color: 'var(--text-muted)',
                    backgroundColor: 'rgba(255,255,255,0.01)'
                  }}
                >
                  <Layers size={28} style={{ opacity: 0.4 }} />
                  <div style={{ fontSize: '13px', fontWeight: 500 }}>No videos selected for merging yet.</div>
                  <div style={{ fontSize: '11px' }}>Click <strong>"+ Select Any Video File(s)"</strong> above to pick videos from your computer, or add from your studio queue.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '220px', overflowY: 'auto' }}>
                  {mergeFiles.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-color)',
                        fontSize: '12px'
                      }}
                    >
                      {/* Order number badge */}
                      <div
                        style={{
                          width: '24px',
                          height: '24px',
                          borderRadius: '6px',
                          backgroundColor: 'rgba(56, 189, 248, 0.2)',
                          color: '#38bdf8',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '11px',
                          flexShrink: 0
                        }}
                      >
                        #{idx + 1}
                      </div>

                      {/* Title & Source */}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500, color: 'var(--text-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {item.name}
                        </div>
                        <div style={{ display: 'flex', gap: '6px', fontSize: '10px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          <span style={{ textTransform: 'uppercase', color: item.source === 'export' ? '#34d399' : item.source === 'queue' ? '#f59e0b' : '#38bdf8' }}>
                            ● {item.source}
                          </span>
                          {item.sizeMb && <span>• {item.sizeMb} MB</span>}
                        </div>
                      </div>

                      {/* Move Up / Down Buttons */}
                      <div style={{ display: 'flex', gap: '2px' }}>
                        <button
                          type="button"
                          onClick={() => moveMergeItem(idx, -1)}
                          disabled={idx === 0 || isMerging}
                          className="btn-secondary"
                          style={{ padding: '3px 6px', fontSize: '10px', opacity: idx === 0 ? 0.3 : 1 }}
                          title="Move Up"
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveMergeItem(idx, 1)}
                          disabled={idx === mergeFiles.length - 1 || isMerging}
                          className="btn-secondary"
                          style={{ padding: '3px 6px', fontSize: '10px', opacity: idx === mergeFiles.length - 1 ? 0.3 : 1 }}
                          title="Move Down"
                        >
                          <ArrowDown size={12} />
                        </button>
                      </div>

                      {/* Remove Button */}
                      <button
                        type="button"
                        onClick={() => removeMergeItem(item.id)}
                        disabled={isMerging}
                        className="btn-secondary"
                        style={{ padding: '3px 6px', color: '#f87171' }}
                        title="Remove from merge list"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Combined Master File Name Setting */}
            <div>
              <label style={{ fontSize: '12px', color: 'var(--text-muted)', display: 'block', marginBottom: '6px' }}>
                Output Video Filename:
              </label>
              <input
                type="text"
                value={mergeOutputTitle}
                onChange={(e) => setMergeOutputTitle(e.target.value)}
                placeholder="Combined_Master_Video.mp4"
                style={{
                  width: '100%',
                  backgroundColor: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  color: '#ffffff',
                  padding: '8px 12px',
                  fontSize: '13px',
                  outline: 'none'
                }}
              />
            </div>

            {/* Merging Progress Bar */}
            {isMerging && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#38bdf8' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Loader2 size={12} className="animate-spin" />
                    <span>{mergeStatusText || 'Stitching video files...'}</span>
                  </span>
                  <span style={{ fontWeight: 600 }}>{mergeProgress}%</span>
                </div>
                <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: `${mergeProgress}%`, height: '100%', backgroundColor: '#38bdf8', transition: 'width 0.3s ease' }} />
                </div>
              </div>
            )}

            {/* Footer buttons */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
              <button onClick={onClose} className="btn-secondary" disabled={isMerging}>
                Close
              </button>
              <button
                type="button"
                onClick={handleExecuteMerge}
                disabled={mergeFiles.length < 2 || isMerging || isUploadingMerge}
                className="btn-primary"
                style={{
                  background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                  boxShadow: '0 4px 14px rgba(2, 132, 199, 0.4)',
                  minWidth: '180px',
                  justifyContent: 'center'
                }}
              >
                {isMerging ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Merging Videos ({mergeProgress}%)...</span>
                  </>
                ) : (
                  <>
                    <Layers size={14} />
                    <span>Merge ({mergeFiles.length} Videos)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : activeTab === 'split' ? (
          /* ================= Split Video Form ================= */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Split Banner */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                backgroundColor: 'rgba(168, 85, 247, 0.08)',
                border: '1px solid rgba(168, 85, 247, 0.25)',
                borderRadius: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(168, 85, 247, 0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#c084fc'
                  }}
                >
                  <Scissors size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-bright)' }}>
                    Interactive Video Splitter & Part Generator
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Slice 1 long video into custom 30-minute parts with editable timestamps and fast lossless export.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Current Playhead:</span>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.15)', padding: '3px 8px', borderRadius: '6px' }}>
                  ⏱️ {secondsToHHMMSS(currentTime)}
                </span>
              </div>
            </div>

            {/* Success Result View if split finished */}
            {splitResults && (
              <div
                style={{
                  padding: '16px',
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  borderRadius: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#34d399', fontWeight: 600, fontSize: '14px' }}>
                  <CheckCircle2 size={18} />
                  <span>Successfully Split into {splitResults.length} Videos!</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '180px', overflowY: 'auto' }}>
                  {splitResults.map((r) => (
                    <div
                      key={r.filename}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        backgroundColor: 'rgba(0,0,0,0.3)',
                        borderRadius: '6px',
                        fontSize: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                        <span style={{ fontWeight: 700, color: '#c084fc' }}>Part {r.part_index}</span>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-bright)' }}>{r.filename}</span>
                        <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>({r.start_time} ➔ {r.end_time} · {r.size_mb} MB)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadFile({ downloadUrl: r.download_url, filename: r.filename || `part_${r.part_index}.mp4`, openFolder: true })}
                        className="btn-primary"
                        style={{ fontSize: '11px', padding: '4px 10px', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}
                      >
                        <Download size={12} />
                        <span>Download</span>
                      </button>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await fetch('/api/exports/open-folder', { method: 'POST' });
                      } catch (e) {
                        console.warn(e);
                      }
                    }}
                    className="btn-secondary"
                    style={{ fontSize: '12px', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <FolderCheck size={14} style={{ color: '#34d399' }} />
                    <span>Open in Folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitResults(null)}
                    className="btn-secondary"
                    style={{ fontSize: '12px', padding: '6px 12px' }}
                  >
                    Adjust Times & Re-split
                  </button>
                </div>
              </div>
            )}

            {/* Target Video File Selector */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  Selected Video File to Split:
                </label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="file"
                    accept="video/*"
                    ref={splitFileInputRef}
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      if (e.target.files && e.target.files[0]) {
                        const f = e.target.files[0];
                        const formData = new FormData();
                        formData.append('file', f);
                        const res = await fetch('/api/upload/video', { method: 'POST', body: formData });
                        if (res.ok) {
                          const data = await res.json();
                          handleSelectSplitVideo(data.filename, f.name);
                        }
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => splitFileInputRef.current?.click()}
                    className="btn-secondary"
                    style={{ fontSize: '11px', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <FolderOpen size={12} />
                    <span>Upload Local File</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFetchExports}
                    className="btn-secondary"
                    style={{ fontSize: '11px', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <FolderCheck size={12} style={{ color: '#34d399' }} />
                    <span>From Exports</span>
                  </button>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-tertiary)',
                  border: '1px solid var(--border-color)',
                  fontSize: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                  <Film size={15} style={{ color: '#c084fc', flexShrink: 0 }} />
                  <span style={{ fontWeight: 600, color: 'var(--text-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {splitVideoName || 'No video loaded yet'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: '12px' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Duration:</span>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#38bdf8' }}>
                    {secondsToHHMMSS(splitDuration)} ({Math.round(splitDuration / 60)} min)
                  </span>
                </div>
              </div>
            </div>

            {/* Duration Preset & Auto-Divide Controls */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 14px',
                borderRadius: '8px',
                backgroundColor: 'var(--bg-base)',
                border: '1px solid var(--border-color)',
                flexWrap: 'wrap',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>Target Duration:</span>
                {[15, 20, 30, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleRecalculateSplit(m)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: `1px solid ${splitTargetMins === m ? '#c084fc' : 'var(--border-color)'}`,
                      backgroundColor: splitTargetMins === m ? 'rgba(168, 85, 247, 0.2)' : 'var(--bg-tertiary)',
                      color: splitTargetMins === m ? '#ffffff' : 'var(--text-muted)',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {m} min
                  </button>
                ))}
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '4px' }}>
                  <input
                    type="number"
                    min="1"
                    max="600"
                    value={splitTargetMins}
                    onChange={(e) => setSplitTargetMins(parseInt(e.target.value) || 30)}
                    style={{ width: '48px', padding: '3px 6px', fontSize: '11px', borderRadius: '4px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-tertiary)', color: 'var(--text-bright)', textAlign: 'center' }}
                  />
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>min</span>
                  <button
                    type="button"
                    onClick={() => handleRecalculateSplit(splitTargetMins)}
                    className="btn-secondary"
                    style={{ fontSize: '11px', padding: '3px 8px', marginLeft: '4px' }}
                    title="Recalculate split parts based on this minute duration"
                  >
                    <RefreshCw size={11} /> Auto-Divide
                  </button>
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={splitSyncAdjacent}
                  onChange={(e) => setSplitSyncAdjacent(e.target.checked)}
                  style={{ accentColor: '#c084fc' }}
                />
                Sync adjacent cut points (editing End time updates next Part Start)
              </label>
            </div>

            {/* Interactive Segments List */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  Configured Split Parts ({splitSegments.length} parts):
                </label>
                <button
                  type="button"
                  onClick={handleAddSplitSegment}
                  className="btn-secondary"
                  style={{ fontSize: '11px', padding: '3px 8px', display: 'flex', alignItems: 'center', gap: '4px', color: '#c084fc' }}
                >
                  <Plus size={12} />
                  <span>Add Split Part</span>
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '240px', overflowY: 'auto' }}>
                {splitSegments.map((seg, idx) => {
                  const sSec = HHMMSSToSeconds(seg.start_time);
                  const eSec = HHMMSSToSeconds(seg.end_time);
                  const segDur = Math.max(0, eSec - sSec);
                  return (
                    <div
                      key={seg.id || idx}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-color)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '4px',
                              backgroundColor: 'rgba(168, 85, 247, 0.25)',
                              color: '#c084fc',
                              fontWeight: 700,
                              fontSize: '11px',
                              flexShrink: 0
                            }}
                          >
                            Part {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={seg.output_filename}
                            onChange={(e) => {
                              const v = e.target.value;
                              setSplitSegments((prev) => {
                                const copy = [...prev];
                                copy[idx] = { ...copy[idx], output_filename: v };
                                return copy;
                              });
                            }}
                            placeholder={`Part_${idx + 1}.mp4`}
                            style={{
                              flex: 1,
                              padding: '4px 8px',
                              fontSize: '12px',
                              backgroundColor: 'var(--bg-base)',
                              border: '1px solid var(--border-color)',
                              borderRadius: '6px',
                              color: 'var(--text-bright)'
                            }}
                          />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                          <span style={{ fontSize: '11px', fontWeight: 600, color: '#38bdf8' }}>
                            ⏱️ {secondsToHHMMSS(segDur)} ({Math.round(segDur / 60)}m)
                          </span>
                          {splitSegments.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSplitSegment(seg.id)}
                              className="btn-secondary"
                              style={{ padding: '3px 6px', color: '#f87171' }}
                              title="Delete this segment"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Time Controls */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '11px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ color: 'var(--text-muted)' }}>Start:</span>
                          <input
                            type="text"
                            value={seg.start_time}
                            onChange={(e) => handleUpdateSegmentTime(idx, 'start_time', e.target.value)}
                            style={{ width: '75px', padding: '3px 6px', borderRadius: '4px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-base)', color: 'var(--text-bright)', textAlign: 'center', fontFamily: 'monospace' }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSetSegmentTimeFromPlayer(idx, 'start_time')}
                            className="btn-secondary"
                            style={{ padding: '3px 6px', fontSize: '10px', color: '#f59e0b' }}
                            title="Stamp current video player position into Start Time"
                          >
                            📍 Player ({formatTime(currentTime)})
                          </button>
                        </div>

                        <span style={{ color: 'var(--text-muted)' }}>──►</span>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ color: 'var(--text-muted)' }}>End:</span>
                          <input
                            type="text"
                            value={seg.end_time}
                            onChange={(e) => handleUpdateSegmentTime(idx, 'end_time', e.target.value)}
                            style={{ width: '75px', padding: '3px 6px', borderRadius: '4px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-base)', color: 'var(--text-bright)', textAlign: 'center', fontFamily: 'monospace' }}
                          />
                          <button
                            type="button"
                            onClick={() => handleSetSegmentTimeFromPlayer(idx, 'end_time')}
                            className="btn-secondary"
                            style={{ padding: '3px 6px', fontSize: '10px', color: '#f59e0b' }}
                            title="Stamp current video player position into End Time"
                          >
                            📍 Player ({formatTime(currentTime)})
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Progress Bar if splitting */}
            {isSplitting && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px 14px', borderRadius: '8px', backgroundColor: 'rgba(168, 85, 247, 0.1)', border: '1px solid rgba(168, 85, 247, 0.25)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#c084fc' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Loader2 size={12} className="animate-spin" />
                    <span>{splitStatusText || 'Splitting video segments...'}</span>
                  </span>
                  <span style={{ fontWeight: 600 }}>{splitProgress}%</span>
                </div>
                <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: `${splitProgress}%`, height: '100%', backgroundColor: '#c084fc', transition: 'width 0.3s ease' }} />
                </div>
              </div>
            )}

            {/* Footer Buttons */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
              <button onClick={onClose} className="btn-secondary" disabled={isSplitting}>
                Close
              </button>
              <button
                type="button"
                onClick={handleExecuteSplit}
                disabled={splitSegments.length === 0 || isSplitting}
                className="btn-primary"
                style={{
                  background: 'linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)',
                  boxShadow: '0 4px 14px rgba(124, 58, 237, 0.4)',
                  minWidth: '220px',
                  justifyContent: 'center'
                }}
              >
                {isSplitting ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Splitting Video ({splitProgress}%)...</span>
                  </>
                ) : (
                  <>
                    <Scissors size={14} />
                    <span>Split & Export ({splitSegments.length} Parts · Fast Lossless)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : activeTab === 'speed' ? (
          /* ================= Video Speed Form ================= */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Speed Banner */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                backgroundColor: 'rgba(245, 158, 11, 0.08)',
                border: '1px solid rgba(245, 158, 11, 0.25)',
                borderRadius: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(245, 158, 11, 0.2)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fbbf24'
                  }}
                >
                  <Gauge size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-bright)' }}>
                    Fast / Slow Video Speed Renderer
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Speed up or slow down any video from 0.25x to 4x while keeping audio in sync.
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Selected Speed:</span>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#fbbf24', backgroundColor: 'rgba(245, 158, 11, 0.15)', padding: '3px 8px', borderRadius: '6px' }}>
                  {speedValue}x
                </span>
              </div>
            </div>

            {/* Success Result View if speed render finished */}
            {speedResults.length > 0 && (
              <div
                style={{
                  padding: '16px',
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  borderRadius: '10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#34d399', fontWeight: 600, fontSize: '14px' }}>
                  <CheckCircle2 size={18} />
                  <span>Speed Render Complete ({speedResults.length} video{speedResults.length > 1 ? 's' : ''} @ {speedResults[0].speed}x)!</span>
                </div>
                <div style={{ maxHeight: '160px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {speedResults.map((resItem, idx) => (
                    <div
                      key={`${resItem.filename}_${idx}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        backgroundColor: 'rgba(0,0,0,0.3)',
                        borderRadius: '6px',
                        fontSize: '12px',
                        gap: '10px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
                        <Film size={15} style={{ color: '#fbbf24', flexShrink: 0 }} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-bright)', fontWeight: 600 }}>{resItem.filename}</span>
                        <span style={{ color: 'var(--text-muted)', fontSize: '11px', flexShrink: 0 }}>({resItem.size_mb} MB)</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadFile({ downloadUrl: resItem.download_url, filename: resItem.filename || `speed_${resItem.speed}x.mp4`, openFolder: true })}
                        className="btn-primary"
                        style={{ fontSize: '11px', padding: '4px 10px', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}
                      >
                        <Download size={12} />
                        <span>Download</span>
                      </button>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await fetch('/api/exports/open-folder', { method: 'POST' });
                      } catch (e) {
                        console.warn(e);
                      }
                    }}
                    className="btn-secondary"
                    style={{ fontSize: '12px', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                  >
                    <FolderCheck size={14} style={{ color: '#34d399' }} />
                    <span>Open in Folder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpeedResults([])}
                    className="btn-secondary"
                    style={{ fontSize: '12px', padding: '6px 12px' }}
                  >
                    Clear Results
                  </button>
                </div>
              </div>
            )}

            {/* Target Video Files Selector */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>
                  Selected Videos ({speedFiles.length}):
                </label>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <input
                    type="file"
                    accept="video/*"
                    multiple
                    ref={speedFileInputRef}
                    style={{ display: 'none' }}
                    onChange={async (e) => {
                      const picked = Array.from(e.target.files || []);
                      e.target.value = '';
                      if (picked.length === 0) return;
                      setIsSpeedUploading(true);
                      const uploaded = [];
                      const failed = [];
                      try {
                        for (const f of picked) {
                          const formData = new FormData();
                          formData.append('file', f);
                          const res = await fetch('/api/upload/video', { method: 'POST', body: formData });
                          if (res.ok) {
                            const data = await res.json();
                            uploaded.push({ path: data.filename, name: f.name });
                          } else {
                            failed.push(f.name);
                          }
                        }
                        if (uploaded.length > 0) {
                          await addSpeedVideos(uploaded);
                        }
                        if (failed.length > 0) {
                          alert(`Failed to upload: ${failed.join(', ')}`);
                        }
                      } finally {
                        setIsSpeedUploading(false);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => speedFileInputRef.current?.click()}
                    disabled={isSpeedUploading || isSpeedRendering}
                    className="btn-secondary"
                    style={{ fontSize: '11px', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    {isSpeedUploading ? <Loader2 size={12} className="animate-spin" /> : <FolderOpen size={12} />}
                    <span>{isSpeedUploading ? 'Uploading...' : 'Upload Video(s)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleFetchSpeedExports}
                    disabled={isSpeedRendering}
                    className="btn-secondary"
                    style={{ fontSize: '11px', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '4px' }}
                  >
                    <FolderCheck size={12} style={{ color: '#34d399' }} />
                    <span>From Exports</span>
                  </button>
                  {queue && queue.length > 1 && (
                    <button
                      type="button"
                      onClick={() => addSpeedVideos(
                        queue
                          .map((q) => ({ path: q.filePath || q.serverFilename, name: q.name || q.serverFilename }))
                          .filter((q) => q.path)
                      )}
                      disabled={isSpeedRendering}
                      className="btn-secondary"
                      style={{ fontSize: '11px', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '4px' }}
                    >
                      <Plus size={12} />
                      <span>Add Queue ({queue.length})</span>
                    </button>
                  )}
                  {speedFiles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSpeedFiles([])}
                      disabled={isSpeedRendering}
                      className="btn-secondary"
                      style={{ fontSize: '11px', padding: '4px 8px', display: 'flex', alignItems: 'center', gap: '4px', color: '#f87171' }}
                    >
                      <Trash2 size={12} />
                      <span>Clear</span>
                    </button>
                  )}
                </div>
              </div>

              {showSpeedExportPicker && (
                <ExportedVideoPicker
                  title="Add Exported Video:"
                  files={speedExportedFiles}
                  onSelect={(ef) => addSpeedVideos([{ path: ef.filename, name: ef.name }])}
                  onClose={() => setShowSpeedExportPicker(false)}
                />
              )}

              {speedFiles.length === 0 ? (
                <div
                  style={{
                    padding: '12px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--bg-tertiary)',
                    border: '1px dashed var(--border-color)',
                    fontSize: '12px',
                    color: 'var(--text-muted)',
                    textAlign: 'center'
                  }}
                >
                  No videos selected yet. Click <strong>Upload Video(s)</strong> to select one or multiple files.
                </div>
              ) : (
                <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {speedFiles.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '7px 10px',
                        borderRadius: '8px',
                        backgroundColor: 'var(--bg-tertiary)',
                        border: '1px solid var(--border-color)',
                        fontSize: '12px',
                        gap: '8px',
                        flexWrap: 'wrap'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: '1 1 180px' }}>
                        <span style={{ fontSize: '10px', color: 'var(--text-muted)', width: '18px', flexShrink: 0 }}>{idx + 1}.</span>
                        <Film size={14} style={{ color: '#fbbf24', flexShrink: 0 }} />
                        <span style={{ fontWeight: 600, color: 'var(--text-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.name}>
                          {item.name}
                        </span>
                        <span style={{ fontSize: '10px', color: '#38bdf8', flexShrink: 0 }}>
                          {secondsToHHMMSS(item.duration)} ➔ {secondsToHHMMSS(item.duration / speedValue)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                        <input
                          type="text"
                          value={item.outputName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSpeedFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, outputName: val } : f)));
                          }}
                          disabled={isSpeedRendering}
                          placeholder={buildSpeedOutputName(item.name, 'original')}
                          style={{
                            width: '180px',
                            padding: '3px 7px',
                            fontSize: '11px',
                            backgroundColor: 'var(--bg-base)',
                            border: '1px solid var(--border-color)',
                            borderRadius: '5px',
                            color: 'var(--text-bright)'
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => setSpeedFiles((prev) => prev.filter((f) => f.id !== item.id))}
                          disabled={isSpeedRendering}
                          title="Remove video"
                          style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
                        >
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Speed Controls */}
            <div
              style={{
                padding: '14px',
                borderRadius: '10px',
                backgroundColor: 'var(--bg-base)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px'
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>Playback Speed</label>
                  <span style={{ fontSize: '20px', fontWeight: 800, color: '#fbbf24' }}>{speedValue}x</span>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {speedPresets.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSpeedValue(s)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '6px',
                        border: `1px solid ${speedValue === s ? '#f59e0b' : 'var(--border-color)'}`,
                        backgroundColor: speedValue === s ? 'rgba(245, 158, 11, 0.2)' : 'var(--bg-tertiary)',
                        color: speedValue === s ? '#ffffff' : 'var(--text-muted)',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      {s}x
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '14px' }}>
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Slow 0.25x</span>
                  <input
                    type="range"
                    min="0.25"
                    max="4"
                    step="0.05"
                    value={speedValue}
                    onChange={(e) => setSpeedValue(parseFloat(e.target.value))}
                    style={{ flex: 1, accentColor: '#f59e0b' }}
                  />
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Fast 4x</span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-muted)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={keepPitch}
                    onChange={(e) => setKeepPitch(e.target.checked)}
                    style={{ accentColor: '#f59e0b' }}
                  />
                  Keep audio pitch (recommended)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginLeft: 'auto', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Output naming:</span>
                  <button
                    type="button"
                    onClick={() => applySpeedNamingPreset('original')}
                    title="Keep original filenames (e.g. Ep001.mp4)"
                    style={{
                      padding: '3px 8px',
                      fontSize: '11px',
                      borderRadius: '5px',
                      border: `1px solid ${speedNameMode === 'original' ? '#f59e0b' : 'var(--border-color)'}`,
                      backgroundColor: speedNameMode === 'original' ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-tertiary)',
                      color: speedNameMode === 'original' ? '#fbbf24' : 'var(--text-muted)',
                      cursor: 'pointer'
                    }}
                  >
                    Original
                  </button>
                  <button
                    type="button"
                    onClick={() => applySpeedNamingPreset('speed')}
                    title={`Append _speed_${speedTag}x to all filenames`}
                    style={{
                      padding: '3px 8px',
                      fontSize: '11px',
                      borderRadius: '5px',
                      border: `1px solid ${speedNameMode === 'speed' ? '#f59e0b' : 'var(--border-color)'}`,
                      backgroundColor: speedNameMode === 'speed' ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-tertiary)',
                      color: speedNameMode === 'speed' ? '#fbbf24' : 'var(--text-muted)',
                      cursor: 'pointer'
                    }}
                  >
                    +{speedTag}x
                  </button>
                </div>
              </div>

              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Total output duration: <strong style={{ color: '#38bdf8' }}>{secondsToHHMMSS(speedFiles.reduce((acc, f) => acc + (f.duration || 0), 0) / speedValue)}</strong>
                {' · '}
                {speedValue > 1 ? 'Videos will be shorter and faster.' : 'Videos will be longer and slower.'}
              </div>
            </div>

            {/* Progress Bar if rendering */}
            {isSpeedRendering && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', padding: '10px 14px', borderRadius: '8px', backgroundColor: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#fbbf24' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Loader2 size={12} className="animate-spin" />
                    <span>{speedStatusText || 'Rendering video speed...'}</span>
                  </span>
                  <span style={{ fontWeight: 600 }}>{speedProgress}%</span>
                </div>
                <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--bg-tertiary)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: `${speedProgress}%`, height: '100%', backgroundColor: '#f59e0b', transition: 'width 0.3s ease' }} />
                </div>
              </div>
            )}

            {/* Footer Buttons */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '10px' }}>
              <button onClick={onClose} className="btn-secondary" disabled={isSpeedRendering}>
                Close
              </button>
              <button
                type="button"
                onClick={handleExecuteSpeed}
                disabled={speedFiles.length === 0 || isSpeedUploading || isSpeedRendering || Math.abs(speedValue - 1) < 0.01}
                className="btn-primary"
                style={{
                  background: 'linear-gradient(135deg, #d97706 0%, #f59e0b 100%)',
                  boxShadow: '0 4px 14px rgba(217, 119, 6, 0.4)',
                  minWidth: '220px',
                  justifyContent: 'center'
                }}
              >
                {isSpeedRendering ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Rendering Speed ({speedProgress}%)...</span>
                  </>
                ) : (
                  <>
                    <Gauge size={14} />
                    <span>Apply {speedValue}x Speed & Export{speedFiles.length > 1 ? ` (${speedFiles.length})` : ''}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : activeTab === 'subs' ? (
          /* ================= Subtitle Export Form ================= */
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div>
              <label style={{ fontSize: '13px', color: 'var(--text-muted)', display: 'block', marginBottom: '8px' }}>
                Select File Format:
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                {['srt', 'vtt', 'ass'].map((fmt) => (
                  <button
                    key={fmt}
                    onClick={() => setSubFormat(fmt)}
                    style={{
                      padding: '10px',
                      borderRadius: '8px',
                      border: `1px solid ${subFormat === fmt ? 'var(--accent-color)' : 'var(--border-color)'}`,
                      backgroundColor: subFormat === fmt ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-tertiary)',
                      color: subFormat === fmt ? '#fff' : 'var(--text-muted)',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    .{fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={useTranslation}
                onChange={(e) => setUseTranslation(e.target.checked)}
                style={{ accentColor: 'var(--accent-primary)' }}
              />
              Export translated Khmer text (if available)
            </label>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
              <button onClick={onClose} className="btn-secondary">
                Cancel
              </button>
              <button
                onClick={() => onExportSubs(subFormat, useTranslation)}
                className="btn-primary"
              >
                <Download size={14} /> Choose Location & Save
              </button>
            </div>
          </div>
        ) : null}
        </div>
      </div>
    </div>
  );
}
