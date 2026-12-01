import React, { useState, useEffect, useRef } from 'react';
import {
  FileText,
  Upload,
  Sparkles,
  Languages,
  Mic,
  Flame,
  Download,
  Film,
  Play,
  Pause,
  Square,
  Volume2,
  VolumeX,
  Music,
  Maximize2,
  Minimize2,
  Tv,
  FastForward,
  Rewind,
  Trash2,
  CheckCircle2,
  FolderOpen,
  FolderCheck,
  RefreshCw,
  Sliders,
  Layers,
  Scissors,
  Settings,
  HelpCircle,
  ChevronRight,
  Check,
  EyeOff,
  Camera,
  Move,
  Shield,
  Eye,
  Tag,
  FlipHorizontal,
  Smartphone,
  ScanText,
  ChevronDown
} from 'lucide-react';

import SubtitleDataTable from './components/SubtitleDataTable';
import TimelineEditor from './components/TimelineEditor';
import AIModal from './components/AIModal';
import ExportModal from './components/ExportModal';
import CastManagerModal, { DEFAULT_SERIES_CAST } from './components/CastManagerModal';
import { downloadFile, openFileLocation } from './utils/file_downloader';
import SettingsModal from './components/SettingsModal';
import ShortcutsModal from './components/ShortcutsModal';
import VideoQueueSidebar from './components/VideoQueueSidebar';
import AudioMixerModal from './components/AudioMixerModal';
import HardsubOcrModal from './components/HardsubOcrModal';
import { formatTime } from './utils/time_formatter';
import { getStoredTheme, getStoredAccent, applyTheme } from './utils/theme';
import { autoFixAudioOverlaps, resetAudioAlignment } from './utils/audio_aligner';

const extractErrorMessage = (errorData, defaultMsg = 'Operation failed') => {
  if (!errorData) return defaultMsg;
  const detail = errorData.detail || errorData.message || errorData.error;
  if (!detail) return defaultMsg;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => {
        if (typeof d === 'string') return d;
        if (d && typeof d === 'object') {
          if (d.loc && d.msg) {
            const field = Array.isArray(d.loc) ? d.loc.filter((p) => p !== 'body').join('.') : String(d.loc);
            return field ? `${field}: ${d.msg}` : d.msg;
          }
          return d.msg || d.message || JSON.stringify(d);
        }
        return String(d);
      })
      .join('; ');
  }
  if (typeof detail === 'object') {
    return detail.msg || detail.message || JSON.stringify(detail);
  }
  return String(detail);
};

export default function App() {
  // Multi-Video Queue State
  const [videoQueue, setVideoQueue] = useState([]);
  const [activeVideoId, setActiveVideoId] = useState(null);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const [isBatchRendering, setIsBatchRendering] = useState(false);
  const batchCancelRef = useRef(false);

  // Pure Clean State - Zero Hardcoded Demo Data
  const [subtitles, setSubtitles] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [currentTime, setCurrentTime] = useState(0);

  // Video & BGM State
  const [videoUrl, setVideoUrl] = useState(null);
  const [videoFilename, setVideoFilename] = useState('');
  const [videoServerFilename, setVideoServerFilename] = useState('');
  const [videoDuration, setVideoDuration] = useState(0);

  const [bgmUrl, setBgmUrl] = useState(null);
  const [bgmFilename, setBgmFilename] = useState(null);

  // Video playback
  const videoRef = useRef(null);
  const bgmAudioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [isAudioMutedToggle, setIsAudioMutedToggle] = useState(false); // Video audio mute toggle in Workspace Tools

  // VLC Player Pro State & Handlers
  const videoContainerRef = useRef(null);
  const audioCtxRef = useRef(null);
  const audioGainNodeRef = useRef(null);
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [volumeLevel, setVolumeLevel] = useState(100); // 0 - 150% (VLC volume boost)
  const [speedOsd, setSpeedOsd] = useState(null); // On-screen display text (e.g. '1.25x' or '150%')
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showVolumeSlider, setShowVolumeSlider] = useState(false);
  const speedOsdTimer = useRef(null);

  // Resizable Video Column State
  const [videoColWidth, setVideoColWidth] = useState(() => {
    const saved = localStorage.getItem('mk_video_col_width');
    return saved ? parseInt(saved, 10) : 380;
  });
  const [isDraggingDivider, setIsDraggingDivider] = useState(false);
  const dragStartX = useRef(0);
  const dragStartWidth = useRef(380);

  const handleDividerMouseDown = (e) => {
    e.preventDefault();
    setIsDraggingDivider(true);
    dragStartX.current = e.clientX;
    dragStartWidth.current = videoColWidth;
  };

  useEffect(() => {
    if (!isDraggingDivider) return;
    const handleMouseMove = (e) => {
      const delta = e.clientX - dragStartX.current;
      const newWidth = Math.max(280, Math.min(650, dragStartWidth.current + delta));
      setVideoColWidth(newWidth);
    };
    const handleMouseUp = () => {
      setIsDraggingDivider(false);
      localStorage.setItem('mk_video_col_width', String(videoColWidth));
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingDivider, videoColWidth]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const triggerOsd = (text) => {
    setSpeedOsd(text);
    if (speedOsdTimer.current) clearTimeout(speedOsdTimer.current);
    speedOsdTimer.current = setTimeout(() => {
      setSpeedOsd(null);
    }, 1200);
  };

  const handleSetSpeed = (newSpeed) => {
    const clamped = Math.max(0.25, Math.min(3.0, parseFloat(Number(newSpeed).toFixed(2))));
    setPlaybackSpeed(clamped);
    if (videoRef.current) {
      videoRef.current.playbackRate = clamped;
    }
    triggerOsd(`⚡ ${clamped}x Speed`);
  };

  const handleCycleSpeed = () => {
    const speeds = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
    const currIdx = speeds.indexOf(playbackSpeed);
    const nextSpeed = currIdx === -1 ? 1.0 : speeds[(currIdx + 1) % speeds.length];
    handleSetSpeed(nextSpeed);
  };

  const handleFrameStep = (deltaFrames) => {
    if (!videoRef.current) return;
    videoRef.current.pause();
    setIsPlaying(false);
    const frameTime = 1 / 25; // ~0.04s per frame
    const newTime = Math.max(0, Math.min(videoDuration, videoRef.current.currentTime + (deltaFrames * frameTime)));
    videoRef.current.currentTime = newTime;
    setCurrentTime(newTime);
    triggerOsd(deltaFrames > 0 ? `⏭ +1 Frame` : `⏮ -1 Frame`);
  };

  const handleSeekRelative = (seconds) => {
    if (!videoRef.current) return;
    const newTime = Math.max(0, Math.min(videoDuration, videoRef.current.currentTime + seconds));
    videoRef.current.currentTime = newTime;
    setCurrentTime(newTime);
    triggerOsd(seconds > 0 ? `⏩ +${seconds}s` : `⏪ ${seconds}s`);
  };

  const handleVolumeChange = (newVal) => {
    const val = Math.max(0, Math.min(150, parseInt(newVal)));
    setVolumeLevel(val);
    if (videoRef.current) {
      if (val === 0) {
        setIsVideoMuted(true);
      } else if (isVideoMuted) {
        setIsVideoMuted(false);
      }
      if (val <= 100) {
        videoRef.current.volume = val / 100;
        if (audioGainNodeRef.current) audioGainNodeRef.current.gain.value = 1.0;
      } else {
        videoRef.current.volume = 1.0;
        if (!audioGainNodeRef.current) {
          try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            const ctx = new AudioContext();
            const source = ctx.createMediaElementSource(videoRef.current);
            const gain = ctx.createGain();
            source.connect(gain);
            gain.connect(ctx.destination);
            audioCtxRef.current = ctx;
            audioGainNodeRef.current = gain;
          } catch (e) {
            console.warn('AudioContext boost setup error:', e);
          }
        }
        if (audioGainNodeRef.current) {
          if (audioCtxRef.current?.state === 'suspended') {
            audioCtxRef.current.resume();
          }
          audioGainNodeRef.current.gain.value = val / 100;
        }
      }
    }
    triggerOsd(`🔊 ${val}% Volume`);
  };

  const handleToggleFullscreen = () => {
    if (!videoContainerRef.current) return;
    if (!document.fullscreenElement) {
      videoContainerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleTogglePiP = async () => {
    if (!videoRef.current) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await videoRef.current.requestPictureInPicture();
      }
    } catch (e) {
      console.warn('PiP error:', e);
    }
  };

  // 📸 Quick High-Res Frame Capture (Option 2: 1080p Screenshot & Copy to Clipboard for Photoshop/Canva)
  const handleCaptureVideoFrame = async () => {
    if (!videoRef.current) return;
    try {
      const video = videoRef.current;
      const width = video.videoWidth || 1920;
      const height = video.videoHeight || 1080;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, width, height);

      const timeSec = Math.floor(video.currentTime);
      const m = Math.floor(timeSec / 60);
      const s = timeSec % 60;
      const timeStr = `${String(m).padStart(2, '0')}m${String(s).padStart(2, '0')}s`;
      const baseName = (videoFilename || 'video').replace(/\.[^/.]+$/, '');
      const filename = `${baseName}_frame_${timeStr}.png`;

      // 1. Download as PNG
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        // 2. Also copy directly to clipboard so user can instantly Ctrl+V in Photoshop/Canva!
        try {
          if (navigator.clipboard && window.ClipboardItem) {
            await navigator.clipboard.write([
              new ClipboardItem({ 'image/png': blob })
            ]);
            triggerOsd(`📸 ថតបានរូប ${width}x${height} & ចម្លងទៅ Clipboard! (Ctrl+V ក្នុង Photoshop/Canva)`);
            return;
          }
        } catch (clipErr) {
          console.warn('Clipboard write ignored:', clipErr);
        }

        triggerOsd(`📸 ថតបានរូបប្លង់ ${width}x${height} (${filename})`);
      }, 'image/png', 1.0);
    } catch (err) {
      console.error('Frame capture error:', err);
      triggerOsd(`❌ មិនអាចថតរូបបាន: ${err.message}`);
    }
  };

  // Audio preview playback
  const currentAudioRef = useRef(null);
  const [playingAudioId, setPlayingAudioId] = useState(null);
  const audioSyncCache = useRef({});

  // Status & processing
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [isDubFitting, setIsDubFitting] = useState(false);
  const [isSpeedFitting, setIsSpeedFitting] = useState(false);
  const [isCastModalOpen, setIsCastModalOpen] = useState(false);
  const [castMembers, setCastMembers] = useState(() => {
    try {
      const saved = localStorage.getItem('mk_series_cast');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });
  const [isRemovingVocals, setIsRemovingVocals] = useState(false);
  const [cleanBgmUrl, setCleanBgmUrl] = useState(() => {
    try {
      return localStorage.getItem('mk_clean_bgm_url') || null;
    } catch (e) {
      return null;
    }
  });
  const [cleanBgmFilename, setCleanBgmFilename] = useState(() => {
    try {
      return localStorage.getItem('mk_clean_bgm_filename') || null;
    } catch (e) {
      return null;
    }
  });
  const [cleanBgmTitle, setCleanBgmTitle] = useState(() => {
    try {
      return localStorage.getItem('mk_clean_bgm_title') || null;
    } catch (e) {
      return null;
    }
  });
  const [isUploadingBgm, setIsUploadingBgm] = useState(false);
  const [cleanBgmEnabled, setCleanBgmEnabled] = useState(true);
  const [cleanBgmVolume, setCleanBgmVolume] = useState(0.4);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  // Storage usage
  const [storageUsage, setStorageUsage] = useState({ total_mb: 0 });

  // Online / Offline detection
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [ttsEngine, setTtsEngine] = useState('edge-tts'); // 'edge-tts' or 'mms-offline'

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Modals
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiModalMode, setAiModalMode] = useState('whisper');
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportType, setExportType] = useState('burn');
  const [burnResult, setBurnResult] = useState(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [audioMixerModalOpen, setAudioMixerModalOpen] = useState(false);
  const [hardsubOcrModalOpen, setHardsubOcrModalOpen] = useState(false);
  const [ocrTargetRange, setOcrTargetRange] = useState(null);
  const [renderDropdownOpen, setRenderDropdownOpen] = useState(false);
  const renderDropdownRef = useRef(null);
  const [panelRenderDropdownOpen, setPanelRenderDropdownOpen] = useState(false);
  const panelRenderDropdownRef = useRef(null);

  // Subtitle custom styling & position settings (Persisted)
  const [subSettings, setSubSettings] = useState(() => {
    const DEFAULT_SUB_SETTINGS = {
      subtitleMode: 'khmer',
      fontName: 'Kantumruy Pro',
      fontSize: 24,
      position: 'bottom',
      verticalOffset: 55,
      stylePreset: 'modern_yellow',
      enableDelogo: false,
      delogoMode: 'blur',
      delogoArea: 'bottom_subtitles',
      delogoHeightPct: 14,
      delogoXPct: 0,
      delogoYPct: 86,
      delogoWPct: 100,
      delogoShape: 'rectangle',
      addLogoWatermark: false,
      watermarkCustomPath: null,
      watermarkCustomUrl: null,
      watermarkPosition: 'top_right',
      watermarkSize: 90,
      watermarkOpacity: 85,
      watermarkMargin: 20,
      enableTextWatermark: false,
      textWatermarkContent: '',
      textWatermarkPosition: 'top_right',
      textWatermarkSize: 22,
      textWatermarkOpacity: 80,
      textWatermarkAutoMove: false,
      watermarkMoveInterval: 10,
      enableAntiCopyright: false,
      antiCopyrightFlip: true,
      antiCopyrightZoom: 1.03,
      antiCopyrightColor: true,
      antiCopyrightSpeed: 1.03,
      flipVertical: false,
      rotateAngle: 0,
      smartDucking: true,
      duckingVol: 25,
      muteOriginalAudio: true,
      bgmCrossfade: true,
      bgmFadeIn: 2.0,
      bgmFadeOut: 3.0,
      originalAudioVolume: 100,
      dubbingAudioVolume: 100,
      bgmVolume: 100,
      enableEpisodeBadge: false,
      episodeBadgeText: 'EP',
      episodeBadgeStart: 1,
      episodeBadgePosition: 'top_left',
      episodeBadgeStyle: 'modern_pill',
      videoAspect: '16:9',
      useAmfGpu: true,
      studioToolTab: 'blur'
    };
    try {
      const saved = localStorage.getItem('mk_sub_settings');
      if (saved) return { ...DEFAULT_SUB_SETTINGS, ...JSON.parse(saved) };
    } catch (e) { }
    return DEFAULT_SUB_SETTINGS;
  });

  // Central Studio Tools Active Tab ('blur' | 'watermark' | 'mirror' | 'audio' | 'style' | 'tools')
  const [studioToolTab, setStudioToolTab] = useState(() => {
    try {
      const saved = localStorage.getItem('mk_sub_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.studioToolTab) return parsed.studioToolTab;
      }
    } catch (e) { }
    return 'blur';
  });

  // Close Render Dropdown menu when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (renderDropdownRef.current && !renderDropdownRef.current.contains(e.target)) {
        setRenderDropdownOpen(false);
      }
      if (panelRenderDropdownRef.current && !panelRenderDropdownRef.current.contains(e.target)) {
        setPanelRenderDropdownOpen(false);
      }
    };
    if (renderDropdownOpen || panelRenderDropdownOpen) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [renderDropdownOpen, panelRenderDropdownOpen]);

  // Load persistent studio tool settings from server disk on startup
  useEffect(() => {
    fetch('/api/settings/studio')
      .then((res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (data && typeof data === 'object' && Object.keys(data).length > 0) {
          setSubSettings((prev) => {
            const merged = { ...prev, ...data };
            try {
              localStorage.setItem('mk_sub_settings', JSON.stringify(merged));
            } catch (e) { }
            return merged;
          });
          if (data.studioToolTab) {
            setStudioToolTab(data.studioToolTab);
          }
        }
      })
      .catch((err) => console.warn('Could not load studio settings from server:', err));
  }, []);

  const handleUpdateSubSettings = (newSettings) => {
    setSubSettings((prev) => {
      const updated = { ...prev, ...newSettings };
      try {
        localStorage.setItem('mk_sub_settings', JSON.stringify(updated));
      } catch (e) { }
      // Persist to backend settings.json so settings survive restarts and PC reboots
      fetch('/api/settings/studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch((e) => console.warn('Failed saving studio settings to backend:', e));
      return updated;
    });
  };

  const handleSelectStudioToolTab = (tabId) => {
    setStudioToolTab(tabId);
    handleUpdateSubSettings({ studioToolTab: tabId });
  };

  // Interactive Delogo / Shape Blur drag & resize state
  const [isDraggingBlur, setIsDraggingBlur] = useState(false);
  const [isResizingBlur, setIsResizingBlur] = useState(false);
  const blurDragStartRef = useRef(null);
  const logoFileInputRef = useRef(null);

  const handleLogoUpload = async (file) => {
    if (!file) return;
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload/logo', { method: 'POST', body: formData });
      if (res.ok) {
        const data = await res.json();
        handleUpdateSubSettings({
          addLogoWatermark: true,
          watermarkCustomPath: data.filename,
          watermarkCustomUrl: data.url
        });
      }
    } catch (err) {
      console.warn('Could not upload logo:', err);
    }
  };

  const handleBlurMouseDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    setIsDraggingBlur(true);
    const x = parseFloat(subSettings.delogoXPct) || 0;
    const y = parseFloat(subSettings.delogoYPct) || 86;
    const w = parseFloat(subSettings.delogoWPct) || 100;
    const h = parseFloat(subSettings.delogoHeightPct) || 14;
    blurDragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: x,
      startY: y,
      startW: w,
      startH: h
    };
  };

  const handleResizeMouseDown = (e) => {
    e.stopPropagation();
    e.preventDefault();
    setIsResizingBlur(true);
    const x = parseFloat(subSettings.delogoXPct) || 0;
    const y = parseFloat(subSettings.delogoYPct) || 86;
    const w = parseFloat(subSettings.delogoWPct) || 100;
    const h = parseFloat(subSettings.delogoHeightPct) || 14;
    blurDragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      startX: x,
      startY: y,
      startW: w,
      startH: h
    };
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isDraggingBlur && !isResizingBlur) return;
      const container = videoContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const deltaXPercent = ((e.clientX - blurDragStartRef.current.mouseX) / rect.width) * 100;
      const deltaYPercent = ((e.clientY - blurDragStartRef.current.mouseY) / rect.height) * 100;

      if (isDraggingBlur) {
        const curW = blurDragStartRef.current.startW;
        const curH = blurDragStartRef.current.startH;
        const newX = Math.max(0, Math.min(100 - curW, Math.round(blurDragStartRef.current.startX + deltaXPercent)));
        const newY = Math.max(0, Math.min(100 - curH, Math.round(blurDragStartRef.current.startY + deltaYPercent)));
        handleUpdateSubSettings({
          delogoArea: 'custom',
          delogoXPct: newX,
          delogoYPct: newY,
          delogoWPct: curW,
          delogoHeightPct: curH
        });
      } else if (isResizingBlur) {
        const curX = blurDragStartRef.current.startX;
        const curY = blurDragStartRef.current.startY;
        const newW = Math.max(5, Math.min(100 - curX, Math.round(blurDragStartRef.current.startW + deltaXPercent)));
        const newH = Math.max(3, Math.min(100 - curY, Math.round(blurDragStartRef.current.startH + deltaYPercent)));
        handleUpdateSubSettings({
          delogoArea: 'custom',
          delogoXPct: curX,
          delogoYPct: curY,
          delogoWPct: newW,
          delogoHeightPct: newH
        });
      }
    };

    const handleMouseUp = () => {
      setIsDraggingBlur(false);
      setIsResizingBlur(false);
    };

    if (isDraggingBlur || isResizingBlur) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingBlur, isResizingBlur, subSettings]);

  // Theme & Accent State with LocalStorage Persistence
  const [currentTheme, setCurrentTheme] = useState(() => getStoredTheme());
  const [currentAccent, setCurrentAccent] = useState(() => getStoredAccent());

  useEffect(() => {
    applyTheme(currentTheme, currentAccent);
  }, [currentTheme, currentAccent]);

  // One-Click Zero-Popup Render State
  const [isRendering, setIsRendering] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [lastRenderedVideo, setLastRenderedVideo] = useState(null);
  const [renderToast, setRenderToast] = useState(null);

  // Fetch storage stats
  const fetchStorageUsage = async () => {
    try {
      const res = await fetch('/api/storage/usage');
      const data = await res.json();
      setStorageUsage(data);
    } catch (e) { }
  };

  useEffect(() => {
    fetchStorageUsage();
  }, []);

  // Sync external seek time with video player
  useEffect(() => {
    if (videoRef.current && Math.abs(videoRef.current.currentTime - currentTime) > 0.3) {
      videoRef.current.currentTime = currentTime;
    }
  }, [currentTime]);

  // Synchronized Dubbing Audio & BGM Playback with Live Dynamic Audio Ducking
  useEffect(() => {
    if (!isPlaying) {
      Object.values(audioSyncCache.current).forEach((a) => a && a.pause());
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        bgmAudioRef.current.volume = cleanBgmVolume;
      }
      return;
    }

    // Play Dubbed Voice clips cleanly without abruptly cutting off long speech lines
    const activeAudios = subtitles.filter((item) => {
      if (!item.audio_url || item.audio_status !== 'ready') return false;
      const start = item.audio_start !== undefined && item.audio_start !== null ? Number(item.audio_start) : Number(item.start_time);
      const dur = Number(item.audio_duration) || 2.0;
      const end = item.audio_end !== undefined && item.audio_end !== null ? Number(item.audio_end) : (start + dur);
      return currentTime >= start && currentTime <= end;
    });

    const activeIdSet = new Set(activeAudios.map((a) => a.id));
    const isVoiceSpeaking = activeAudios.length > 0;

    // Play BGM if loaded with Auto Audio Ducking (ducks by -13dB when character voices speak)
    if (bgmAudioRef.current && cleanBgmEnabled) {
      if (bgmAudioRef.current.paused) {
        bgmAudioRef.current.currentTime = currentTime % (bgmAudioRef.current.duration || 1);
        bgmAudioRef.current.play().catch(() => { });
      }
      const targetBgmVol = isVoiceSpeaking ? Math.max(0.04, cleanBgmVolume * 0.22) : cleanBgmVolume;
      if (Math.abs(bgmAudioRef.current.volume - targetBgmVol) > 0.01) {
        bgmAudioRef.current.volume = targetBgmVol;
      }
    } else if (bgmAudioRef.current && !cleanBgmEnabled) {
      if (!bgmAudioRef.current.paused) {
        bgmAudioRef.current.pause();
      }
    }

    // Live ducking on original video audio if dubbing is playing and original audio is not muted
    if (videoRef.current && !isVideoMuted && !isAudioMutedToggle) {
      const targetVideoVol = isVoiceSpeaking ? 0.18 : 1.0;
      if (Math.abs(videoRef.current.volume - targetVideoVol) > 0.02) {
        videoRef.current.volume = targetVideoVol;
      }
    }

    subtitles.forEach((item) => {
      if (!item.audio_url || item.audio_status !== 'ready') return;
      let audioObj = audioSyncCache.current[item.id];
      if (!audioObj) {
        audioObj = new Audio(item.audio_url);
        audioSyncCache.current[item.id] = audioObj;
      }

      if (activeIdSet.has(item.id)) {
        const start = item.audio_start !== undefined && item.audio_start !== null ? Number(item.audio_start) : Number(item.start_time);
        const offset = Math.max(0, currentTime - start);
        if (audioObj.paused) {
          if (Math.abs(audioObj.currentTime - offset) > 0.18) {
            audioObj.currentTime = offset;
          }
          audioObj.play().catch(() => { });
        } else if (Math.abs(audioObj.currentTime - offset) > 0.35) {
          audioObj.currentTime = offset;
        }
      } else {
        if (!audioObj.paused) {
          audioObj.pause();
        }
      }
    });
  }, [currentTime, isPlaying, subtitles, cleanBgmVolume, isVideoMuted, isAudioMutedToggle]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play();
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const stopVideo = () => {
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
      setIsPlaying(false);
      setCurrentTime(0);
    }
    if (bgmAudioRef.current) {
      bgmAudioRef.current.pause();
      bgmAudioRef.current.currentTime = 0;
    }
  };

  // Instantaneous Smooth Timeline Scrubbing / Seeking
  const handleTimelineSeek = (targetTime) => {
    const bounded = Math.max(0, Math.min(videoDuration || 0, targetTime));
    setCurrentTime(bounded);
    if (videoRef.current && Math.abs(videoRef.current.currentTime - bounded) > 0.02) {
      videoRef.current.currentTime = bounded;
    }
  };

  // Multi-Video Upload Handler (Batch & Single)
  const handleUploadVideos = async (files) => {
    if (!files || files.length === 0) return;

    setIsProcessing(true);
    setStatusMessage(`Queuing ${files.length} video(s)...`);

    const newItems = files.map((file, idx) => {
      let folderName = '';
      if (file.webkitRelativePath) {
        const parts = file.webkitRelativePath.split('/');
        if (parts.length > 1) {
          folderName = parts[0];
        }
      } else if (file.path) {
        const norm = file.path.replace(/\\/g, '/');
        const parts = norm.split('/');
        if (parts.length > 1) {
          folderName = parts[parts.length - 2];
        }
      }
      return {
        id: `vid_${Date.now()}_${idx}_${Math.random().toString(36).substr(2, 5)}`,
        name: file.name,
        filePath: file.path || '',
        folderName: folderName,
        file: file,
        url: null,
        serverFilename: '',
        duration: 0,
        status: 'uploading',
        progress: 15,
        subtitles: [],
        bgmUrl: null,
        bgmFilename: null,
        exportResult: null
      };
    });

    setVideoQueue((prev) => [...prev, ...newItems]);

    // High-speed parallel worker queue (up to 3 concurrent uploads with instant local-path bypass)
    const uploadSingleItem = async (item, index) => {
      try {
        setStatusMessage(`Processing (${index + 1}/${newItems.length}): ${item.name}...`);
        const formData = new FormData();
        // Desktop optimization: if local file path exists on disk, bypass slow HTTP byte transfer
        if (item.filePath) {
          formData.append('local_path', item.filePath);
        } else {
          formData.append('file', item.file);
        }

        const res = await fetch('/api/upload/video', {
          method: 'POST',
          body: formData
        });

        if (!res.ok) {
          throw new Error(`Upload returned status ${res.status}`);
        }

        const data = await res.json();
        const duration = data.metadata?.duration || 0;

        setVideoQueue((prev) =>
          prev.map((v) =>
            v.id === item.id
              ? {
                ...v,
                url: data.url,
                serverFilename: data.filename,
                filePath: item.filePath || '',
                name: data.name || data.filename,
                folderName: v.folderName || item.folderName || '',
                duration: duration,
                status: 'idle',
                progress: 0
              }
              : v
          )
        );

        // If no video is active, make the first uploaded video active
        setActiveVideoId((currActive) => {
          if (!currActive) {
            setVideoUrl(data.url);
            setVideoFilename(data.name || data.filename);
            setVideoServerFilename(data.filename);
            setVideoDuration(duration);
            setSubtitles([]);
            setSelectedIds([]);
            setCurrentTime(0);
            return item.id;
          }
          return currActive;
        });
      } catch (err) {
        console.error(`Upload failed for ${item.name}:`, err);
        setVideoQueue((prev) =>
          prev.map((v) =>
            v.id === item.id
              ? { ...v, status: 'error', errorMessage: err.message }
              : v
          )
        );
      }
    };

    const CONCURRENCY = 3;
    const queueList = [...newItems];
    let currentIndex = 0;

    const worker = async () => {
      while (currentIndex < queueList.length) {
        const idx = currentIndex++;
        await uploadSingleItem(queueList[idx], idx);
      }
    };

    const workers = [];
    for (let w = 0; w < Math.min(CONCURRENCY, queueList.length); w++) {
      workers.push(worker());
    }
    await Promise.all(workers);

    await fetchStorageUsage();
    setIsProcessing(false);
    setStatusMessage('');
  };

  const handleVideoUpload = async (file) => {
    if (file) handleUploadVideos([file]);
  };

  // Switch Active Video from Queue (Safely preserving each video's own subtitles and audio)
  const handleSelectVideo = (targetId) => {
    if (!targetId || targetId === activeVideoId) return;

    // Pause currently playing audio / video
    stopVideo();
    audioSyncCache.current = {};

    setVideoQueue((prevQueue) => {
      // 1. Find target video in latest up-to-date queue
      const target = prevQueue.find((v) => v.id === targetId);
      if (!target) return prevQueue;

      // 2. Save current workspace subtitles and BGM into the video we are leaving
      const updatedQueue = prevQueue.map((v) => {
        if (v.id === activeVideoId) {
          return {
            ...v,
            subtitles: subtitles || [],
            bgmUrl: bgmUrl || null,
            bgmFilename: bgmFilename || null
          };
        }
        return v;
      });

      // 3. Switch active workspace to target video with its OWN independent subtitles
      const targetSubs = target.subtitles || [];
      setActiveVideoId(targetId);
      setVideoUrl(target.url);
      setVideoFilename(target.name);
      setVideoServerFilename(target.serverFilename);
      setVideoDuration(target.duration || 0);
      setSubtitles(targetSubs);
      setSelectedIds(targetSubs.map((s) => s.id));
      setBgmUrl(target.bgmUrl || null);
      setBgmFilename(target.bgmFilename || null);
      setCurrentTime(0);

      return updatedQueue;
    });
  };

  // Remove single video from queue
  const handleRemoveVideo = (idToRemove) => {
    setVideoQueue((prev) => {
      const filtered = prev.filter((v) => v.id !== idToRemove);
      if (activeVideoId === idToRemove) {
        if (filtered.length > 0) {
          const next = filtered[0];
          setActiveVideoId(next.id);
          setVideoUrl(next.url);
          setVideoFilename(next.name);
          setVideoServerFilename(next.serverFilename);
          setVideoDuration(next.duration || 0);
          setSubtitles(next.subtitles || []);
          setSelectedIds((next.subtitles || []).map((s) => s.id));
          setBgmUrl(next.bgmUrl || null);
          setBgmFilename(next.bgmFilename || null);
          setCurrentTime(0);
        } else {
          stopVideo();
          setActiveVideoId(null);
          setVideoUrl(null);
          setVideoFilename('');
          setVideoServerFilename('');
          setVideoDuration(0);
          setSubtitles([]);
          setSelectedIds([]);
          setBgmUrl(null);
          setBgmFilename(null);
          setCurrentTime(0);
        }
      }
      return filtered;
    });
  };

  // Clear entire queue
  const handleClearQueue = () => {
    if (window.confirm('Clear all videos in the queue?')) {
      stopVideo();
      setVideoQueue([]);
      setActiveVideoId(null);
      setSubtitles([]);
      setSelectedIds([]);
      setVideoUrl(null);
      setVideoFilename('');
      setVideoServerFilename('');
      setVideoDuration(0);
      setBgmUrl(null);
      setBgmFilename(null);
      setCleanBgmUrl(null);
      setCleanBgmFilename(null);
      setCleanBgmTitle(null);
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        bgmAudioRef.current.src = '';
      }
      try {
        localStorage.removeItem('mk_clean_bgm_url');
        localStorage.removeItem('mk_clean_bgm_filename');
        localStorage.removeItem('mk_clean_bgm_title');
      } catch (e) { }
      setCurrentTime(0);
      audioSyncCache.current = {};
    }
  };

  // Safe fetch with AbortController timeout to prevent permanent UI freeze
  const fetchWithTimeout = async (url, options = {}, timeoutMs = 90000) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timeoutId);
      return response;
    } catch (err) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        throw new Error(`Request timed out after ${timeoutMs / 1000}s`);
      }
      throw err;
    }
  };

  // Shared subtitle payload sanitizer for TTS and Translation APIs
  const sanitizeSubtitleItems = (rawItems) =>
    (rawItems || []).map((item, idx) => ({
      id: String(item.id || `sub_${idx + 1}`),
      index: typeof item.index === 'number' ? item.index : idx + 1,
      start_time: typeof item.start_time === 'number' ? item.start_time : parseFloat(item.start_time) || 0,
      end_time: typeof item.end_time === 'number' ? item.end_time : parseFloat(item.end_time) || 0,
      text: item.text !== undefined && item.text !== null ? String(item.text) : '',
      translated_text: item.translated_text || null,
      gender: item.gender || 'Female',
      audio_status: item.audio_status || 'idle',
      speed: typeof item.speed === 'number' ? item.speed : 1.0,
      speaker: item.speaker || 'Narrator'
    }));

  // Shared helper for batch Khmer TTS generation (avoids duplicated payloads and error handling)
  const requestTtsBatch = async (
    rawItems,
    { useTranslation = true, engine = ttsEngine || 'edge-tts', timeoutMs = 0, throwOnAllFailed = true } = {}
  ) => {
    const sanitizedItems = sanitizeSubtitleItems(rawItems);

    const reqOptions = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: sanitizedItems,
        use_translation: useTranslation,
        voice_male: 'km-KH-PisethNeural',
        voice_female: 'km-KH-SreymomNeural',
        auto_fit: true,
        engine
      })
    };

    const res = timeoutMs > 0
      ? await fetchWithTimeout('/api/tts/generate-batch', reqOptions, timeoutMs)
      : await fetch('/api/tts/generate-batch', reqOptions);

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(extractErrorMessage(errData, `TTS server returned error ${res.status}`));
    }

    const data = await res.json();
    const resultItems = data?.items || [];

    if (throwOnAllFailed && resultItems.length > 0) {
      const hasSpeakable = resultItems.some((it) => {
        const txt = (useTranslation && it.translated_text ? it.translated_text : it.text) || '';
        return /[\p{L}\p{N}]/u.test(txt);
      });
      const hasAnyReady = resultItems.some((it) => it.audio_url || it.audio_status === 'ready');
      if (hasSpeakable && !hasAnyReady) {
        throw new Error('Audio generation failed for all subtitle lines. Please check your internet connection or switch TTS engine.');
      }
    }

    return resultItems;
  };

  // Batch Auto-Pilot: Sequentially Transcribe/Translate ('subtitles'), Generate Audio ('audio'), or Both ('all')
  const handleBatchProcessAll = async (targetIds = null, mode = 'all') => {
    if (isBatchProcessing || videoQueue.length === 0) return;

    const runSubtitles = mode === 'subtitles' || mode === 'all';
    const runAudio = mode === 'audio' || mode === 'all';

    // Filter queue to targetIds if specified (from tick boxes), or all items in queue
    const idsToRun = Array.isArray(targetIds) && targetIds.length > 0
      ? targetIds
      : videoQueue.map((v) => v.id);

    const itemsToProcess = videoQueue.filter((v) => idsToRun.includes(v.id));
    if (itemsToProcess.length === 0) {
      alert('Please check at least one video tick box in the queue to run.');
      return;
    }

    batchCancelRef.current = false;
    setIsBatchProcessing(true);
    const modeLabel = mode === 'subtitles'
      ? 'Transcribe & Translate'
      : mode === 'audio'
      ? 'Generate Audio'
      : 'Batch Auto-Pilot';
    setStatusMessage(`Starting ${modeLabel} for ${itemsToProcess.length} videos...`);

    const syncActiveWorkspace = (videoId, nextItems) => {
      setActiveVideoId((currActive) => {
        if (currActive === videoId) {
          setSubtitles(nextItems);
          setSelectedIds(nextItems.map((it) => it.id));
        }
        return currActive;
      });
    };

    for (let i = 0; i < itemsToProcess.length; i++) {
      if (batchCancelRef.current) {
        setStatusMessage('Batch processing stopped by user.');
        break;
      }

      const currentItem = itemsToProcess[i];
      const vidName = currentItem.name || currentItem.serverFilename;

      // Use live workspace subtitles when processing the currently active video
      let items = (currentItem.id === activeVideoId && subtitles && subtitles.length > 0)
        ? subtitles
        : (currentItem.subtitles || []);
      const hasSubtitles = items.length > 0;
      const needsTranslation = hasSubtitles && items.some(
        (it) => (it.text && String(it.text).trim()) && !(it.translated_text && String(it.translated_text).trim())
      );
      const hasSpeakableLines = hasSubtitles && items.some((it) => {
        const txt = (it.translated_text || it.text || '');
        return /[\p{L}\p{N}]/u.test(txt);
      });
      const allSpeakableHaveAudio = hasSubtitles && (!hasSpeakableLines || items.every((it) => {
        const txt = (it.translated_text || it.text || '');
        return !/[\p{L}\p{N}]/u.test(txt) || it.audio_url || it.audio_status === 'ready';
      }));

      // Skip already-completed items for the requested stage to avoid duplicate work
      if (mode === 'subtitles' && hasSubtitles && !needsTranslation) {
        continue;
      }
      if (mode === 'audio' && allSpeakableHaveAudio) {
        continue;
      }
      if (mode === 'all' && hasSubtitles && !needsTranslation && allSpeakableHaveAudio) {
        continue;
      }

      try {
        if (mode === 'audio' && !hasSubtitles) {
          throw new Error('No subtitles found. Please run Transcribe & Translate first.');
        }

        // Step A: Whisper Speech-to-Text & Khmer Translation
        if (runSubtitles) {
          if (!hasSubtitles) {
            if (batchCancelRef.current) break;
            setStatusMessage(`[Batch ${i + 1}/${itemsToProcess.length}] Transcribing & Translating ${vidName}...`);
            setVideoQueue((prev) =>
              prev.map((v) =>
                v.id === currentItem.id ? { ...v, status: 'transcribing', progress: 30 } : v
              )
            );

            const videoTarget = currentItem.filePath || currentItem.serverFilename || currentItem.name;
            const sttRes = await fetchWithTimeout('/api/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                video_filename: videoTarget,
                model_size: 'base',
                language: null,
                auto_translate_to_khmer: true
              })
            }, 120000); // 120s timeout for Whisper STT

            if (!sttRes.ok) {
              const errData = await sttRes.json().catch(() => ({}));
              throw new Error(extractErrorMessage(errData, `Whisper STT returned error ${sttRes.status}`));
            }

            const sttData = await sttRes.json();
            items = (sttData.items || []).map((it) => ({
              ...it,
              gender: it.gender || 'Female',
              audio_status: 'idle',
              speed: 1.0,
              translated_text: it.translated_text || null
            }));
          } else if (needsTranslation) {
            if (batchCancelRef.current) break;
            setStatusMessage(`[Batch ${i + 1}/${itemsToProcess.length}] Translating ${vidName} to Khmer...`);
            setVideoQueue((prev) =>
              prev.map((v) =>
                v.id === currentItem.id ? { ...v, status: 'translating', progress: 50 } : v
              )
            );

            const transRes = await fetchWithTimeout('/api/translate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                items: sanitizeSubtitleItems(items),
                provider: 'google_free',
                source_lang: 'auto',
                target_lang: 'km',
                dub_fit: true
              })
            }, 90000);

            if (!transRes.ok) {
              const errData = await transRes.json().catch(() => ({}));
              throw new Error(extractErrorMessage(errData, `Translation returned error ${transRes.status}`));
            }

            const transData = await transRes.json();
            if (transData.items && transData.items.length > 0) {
              const lookup = {};
              transData.items.forEach((it) => {
                lookup[it.id] = it.translated_text;
              });
              items = items.map((it) => (
                lookup[it.id] !== undefined ? { ...it, translated_text: lookup[it.id] } : it
              ));
            }
          }

          syncActiveWorkspace(currentItem.id, items);
        }

        if (items.length === 0) {
          setVideoQueue((prev) =>
            prev.map((v) =>
              v.id === currentItem.id ? { ...v, status: 'completed', progress: 100, subtitles: [] } : v
            )
          );
          continue;
        }

        // Step B: Generate Edge-TTS / MMS Dubbing with pitch-matched voices & time-stretch
        if (runAudio) {
          if (batchCancelRef.current) break;
          setStatusMessage(`[Batch ${i + 1}/${itemsToProcess.length}] Generating Dubbed Audio for ${vidName}...`);
          setVideoQueue((prev) =>
            prev.map((v) =>
              v.id === currentItem.id ? { ...v, status: 'dubbing', progress: 65, subtitles: items } : v
            )
          );

          const ttsTimeoutMs = Math.max(300000, items.length * 10000);
          const generatedItems = await requestTtsBatch(items, {
            useTranslation: true,
            engine: ttsEngine || 'edge-tts',
            timeoutMs: ttsTimeoutMs,
            throwOnAllFailed: true
          });
          if (generatedItems.length > 0) {
            items = generatedItems;
          }
        }

        // Step C: Mark completed with items
        setVideoQueue((prev) =>
          prev.map((v) =>
            v.id === currentItem.id
              ? {
                ...v,
                status: 'completed',
                progress: 100,
                subtitles: items
              }
              : v
          )
        );

        syncActiveWorkspace(currentItem.id, items);

        // Step D: Intelligent cooldown pause (1.8s) between episodes when running TTS to prevent rate limiting
        if (runAudio && i < itemsToProcess.length - 1 && !batchCancelRef.current) {
          setStatusMessage(`[Batch ${i + 1}/${itemsToProcess.length}] Pausing (1.8s) to prevent API rate limiting...`);
          await new Promise((resolve) => setTimeout(resolve, 1800));
        }

      } catch (err) {
        console.error(`Batch processing failed on ${vidName}:`, err);
        setVideoQueue((prev) =>
          prev.map((v) =>
            v.id === currentItem.id
              ? { ...v, status: 'error', errorMessage: err.message }
              : v
          )
        );
        // Continue to next video instead of aborting the whole queue
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    setIsBatchProcessing(false);
    setStatusMessage(batchCancelRef.current ? 'Batch processing stopped.' : `${modeLabel} completed!`);
    setTimeout(() => setStatusMessage(''), 3500);
  };

  const handleCancelBatch = () => {
    batchCancelRef.current = true;
    setStatusMessage('Stopping batch process after current operation...');
    setRenderToast({ type: 'info', message: 'Stopping batch process...' });
  };

  // One-Click Batch Render for Multi-Video Queue
  const handleBatchRenderVideos = async (targetIds = null, customOptions = null) => {
    if (isBatchRendering || isBatchProcessing || videoQueue.length === 0) return;

    let actualIds = targetIds;
    let actualOptions = customOptions;
    if (targetIds && typeof targetIds === 'object' && !Array.isArray(targetIds) && !targetIds.nativeEvent) {
      actualOptions = targetIds;
      actualIds = targetIds.targetIds || null;
    }

    const idsToRun = Array.isArray(actualIds) && actualIds.length > 0
      ? actualIds
      : videoQueue.map((v) => v.id);

    const itemsToProcess = videoQueue.filter((v) => idsToRun.includes(v.id));
    if (itemsToProcess.length === 0) {
      alert('Please check at least one video in the queue to render.');
      return;
    }

    batchCancelRef.current = false;

    // 1. One-Time Destination Folder Selection
    let dirHandle = null;
    if (typeof window.showDirectoryPicker === 'function') {
      try {
        dirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
      } catch (pickerErr) {
        if (pickerErr.name === 'AbortError') {
          // User explicitly cancelled folder picker
          return;
        }
        console.warn('showDirectoryPicker error or not allowed:', pickerErr);
      }
    }

    setIsBatchRendering(true);
    setRenderToast({
      type: 'info',
      message: `⚡ Starting Batch Render for ${itemsToProcess.length} videos...`
    });
    setStatusMessage(`Starting Batch Render for ${itemsToProcess.length} videos...`);

    const isCustomObject = actualOptions && typeof actualOptions === 'object' && !actualOptions.nativeEvent ? actualOptions : null;
    const renderOpts = {
      subtitle_style: isCustomObject?.subtitle_style || subSettings.stylePreset || 'modern_yellow',
      font_name: isCustomObject?.font_name || subSettings.fontName || 'Kantumruy Pro',
      font_size: isCustomObject?.font_size || subSettings.fontSize || 24,
      subtitle_position: isCustomObject?.subtitle_position || subSettings.position || 'bottom',
      vertical_offset: isCustomObject?.vertical_offset !== undefined ? isCustomObject.vertical_offset : (subSettings.verticalOffset || 55),
      subtitle_mode: isCustomObject?.subtitle_mode || subSettings.subtitleMode || 'khmer',
      burn_subtitles: isCustomObject?.burn_subtitles !== undefined ? isCustomObject.burn_subtitles : (subSettings.subtitleMode !== 'none'),
      use_translation: isCustomObject?.use_translation !== undefined ? isCustomObject.use_translation : (subSettings.subtitleMode === 'khmer'),
      include_dubbing: isCustomObject?.include_dubbing !== undefined ? isCustomObject.include_dubbing : true,
      mute_original_audio: isCustomObject?.mute_original_audio !== undefined
        ? Boolean(isCustomObject.mute_original_audio)
        : (subSettings.muteOriginalAudio !== undefined ? Boolean(subSettings.muteOriginalAudio) : false),
      add_logo_watermark: isCustomObject?.add_logo_watermark !== undefined ? Boolean(isCustomObject.add_logo_watermark) : Boolean(subSettings.addLogoWatermark),
      watermark_custom_path: isCustomObject?.watermark_custom_path || null,
      watermark_position: isCustomObject?.watermark_position || subSettings.watermarkPosition || 'top_right',
      watermark_size: isCustomObject?.watermark_size || subSettings.watermarkSize || 90,
      watermark_opacity: isCustomObject?.watermark_opacity !== undefined ? isCustomObject.watermark_opacity : ((subSettings.watermarkOpacity || 85) / 100),
      watermark_margin: isCustomObject?.watermark_margin !== undefined ? isCustomObject.watermark_margin : (subSettings.watermarkMargin || 20),
      background_ducking_volume: isCustomObject?.background_ducking_volume !== undefined
        ? isCustomObject.background_ducking_volume
        : (subSettings.backgroundDuckingVolume !== undefined ? subSettings.backgroundDuckingVolume : ((subSettings.duckingVol || 25) / 100)),
      use_amf_gpu: isCustomObject?.use_amf_gpu !== undefined ? isCustomObject.use_amf_gpu : true,
      combine_into_one: Boolean(isCustomObject?.combine_into_one),
      combined_filename: isCustomObject?.combined_filename || null,
      batch_output_mode: isCustomObject?.batch_output_mode || 'separate',
      chunk_groups: isCustomObject?.chunk_groups || null,
      // Shape Blur & Censorship options
      enable_delogo: isCustomObject?.enable_delogo !== undefined
        ? Boolean(isCustomObject.enable_delogo)
        : Boolean(subSettings.enableDelogo),
      delogo_mode: isCustomObject?.delogo_mode || subSettings.delogoMode || 'blur',
      delogo_area: isCustomObject?.delogo_area || subSettings.delogoArea || 'bottom_subtitles',
      delogo_height_pct: isCustomObject?.delogo_height_pct !== undefined
        ? parseFloat(isCustomObject.delogo_height_pct)
        : (parseFloat(subSettings.delogoHeightPct) || 14) / 100,
      delogo_x_pct: isCustomObject?.delogo_x_pct !== undefined
        ? parseFloat(isCustomObject.delogo_x_pct)
        : (parseFloat(subSettings.delogoXPct) || 0) / 100,
      delogo_y_pct: isCustomObject?.delogo_y_pct !== undefined
        ? parseFloat(isCustomObject.delogo_y_pct)
        : (parseFloat(subSettings.delogoYPct) || 86) / 100,
      delogo_w_pct: isCustomObject?.delogo_w_pct !== undefined
        ? parseFloat(isCustomObject.delogo_w_pct)
        : (parseFloat(subSettings.delogoWPct) || 100) / 100,
      delogo_shape: isCustomObject?.delogo_shape || subSettings.delogoShape || 'rectangle',
      // Anti-Copyright options
      enable_anti_copyright: isCustomObject?.enable_anti_copyright !== undefined
        ? Boolean(isCustomObject.enable_anti_copyright)
        : Boolean(subSettings.enableAntiCopyright),
      anti_copyright_flip: isCustomObject?.anti_copyright_flip !== undefined
        ? Boolean(isCustomObject.anti_copyright_flip)
        : (subSettings.antiCopyrightFlip !== undefined ? subSettings.antiCopyrightFlip : true),
      anti_copyright_zoom: isCustomObject?.anti_copyright_zoom !== undefined
        ? parseFloat(isCustomObject.anti_copyright_zoom)
        : (parseFloat(subSettings.antiCopyrightZoom) || 1.03),
      anti_copyright_color: isCustomObject?.anti_copyright_color !== undefined
        ? Boolean(isCustomObject.anti_copyright_color)
        : (subSettings.antiCopyrightColor !== undefined ? subSettings.antiCopyrightColor : true),
      anti_copyright_speed: isCustomObject?.anti_copyright_speed !== undefined
        ? parseFloat(isCustomObject.anti_copyright_speed)
        : (parseFloat(subSettings.antiCopyrightSpeed) || 1.03),
      mirror_horizontal: Boolean(isCustomObject?.anti_copyright_flip !== undefined ? isCustomObject.anti_copyright_flip : subSettings.antiCopyrightFlip),
      flip_vertical: Boolean(isCustomObject?.flip_vertical !== undefined ? isCustomObject.flip_vertical : subSettings.flipVertical),
      rotate_angle: isCustomObject?.rotate_angle !== undefined ? isCustomObject.rotate_angle : (subSettings.rotateAngle || 0),
      // Canvas Aspect Ratio (9:16 Vertical, 16:9 Landscape, 1:1)
      aspect_ratio: isCustomObject?.aspect_ratio || subSettings.videoAspect || '16:9',
      // Multi-Track Audio Mixer Controls
      smart_ducking: subSettings.smartDucking !== false,
      original_audio_volume: subSettings.originalAudioVolume !== undefined ? (subSettings.originalAudioVolume > 1.5 ? subSettings.originalAudioVolume / 100 : subSettings.originalAudioVolume) : 1.0,
      dubbing_volume: subSettings.dubbingVolume !== undefined ? (subSettings.dubbingVolume > 1.5 ? subSettings.dubbingVolume / 100 : subSettings.dubbingVolume) : 1.0,
      bgm_crossfade: subSettings.bgmCrossfade !== false,
      bgm_fade_in: parseFloat(subSettings.bgmFadeIn) || 2.0,
      bgm_fade_out: parseFloat(subSettings.bgmFadeOut) || 3.0,
      // Subtitle Colors
      primary_color: isCustomObject?.primary_color || (subSettings.stylePreset === 'anime_bold'
        ? '&H0000FFFF'
        : subSettings.stylePreset === 'cinema_gold'
        ? '&H0014D7FF'
        : subSettings.stylePreset === 'horror_red'
        ? '&H002A2AFF'
        : (subSettings.stylePreset === 'modern_yellow' || subSettings.stylePreset === 'box_yellow')
        ? '&H0000FFFF'
        : '&H00FFFFFF'),
      outline_color: isCustomObject?.outline_color || '&H00000000',
      // Tool 4: Auto Intro / Outro & Sponsor Appender
      enable_intro: Boolean(isCustomObject?.enable_intro),
      intro_video_path: isCustomObject?.intro_video_path || null,
      enable_outro: Boolean(isCustomObject?.enable_outro),
      outro_video_path: isCustomObject?.outro_video_path || null,
      intro_outro_scope: isCustomObject?.intro_outro_scope || 'each',
      // Tool 5: Dynamic Episode Header Badge
      enable_episode_badge: Boolean(isCustomObject?.enable_episode_badge),
      episode_badge_template: isCustomObject?.episode_badge_template || 'ភាគទី {ep}',
      episode_badge_position: isCustomObject?.episode_badge_position || 'top_left',
      episode_badge_style: isCustomObject?.episode_badge_style || 'glass_pill',
      episode_badge_font_size: parseInt(isCustomObject?.episode_badge_font_size, 10) || 22,
      episode_badge_duration: isCustomObject?.episode_badge_duration || 'always',
      episode_badge_start: parseInt(isCustomObject?.episode_badge_start, 10) || 1,
      // Tool 6: Text Watermark & Auto-Move Position
      enable_text_watermark: Boolean(isCustomObject?.enable_text_watermark),
      text_watermark_text: isCustomObject?.text_watermark_text || null,
      text_watermark_position: isCustomObject?.text_watermark_position || 'top_right',
      text_watermark_style: isCustomObject?.text_watermark_style || 'shadow',
      text_watermark_font_size: parseInt(isCustomObject?.text_watermark_font_size, 10) || 18,
      text_watermark_opacity: isCustomObject?.text_watermark_opacity !== undefined ? parseFloat(isCustomObject.text_watermark_opacity) : 0.8,
      text_watermark_color: isCustomObject?.text_watermark_color || '&H00FFFFFF',
      watermark_auto_move: Boolean(isCustomObject?.watermark_auto_move),
      watermark_move_interval: parseInt(isCustomObject?.watermark_move_interval, 10) || 30,
      watermark_move_mode: isCustomObject?.watermark_move_mode || 'corner_rotate'
    };

    if (renderOpts.add_logo_watermark && isCustomObject?.watermark_custom_file && !renderOpts.watermark_custom_path) {
      try {
        const formData = new FormData();
        formData.append('file', isCustomObject.watermark_custom_file);
        const lRes = await fetch('/api/upload/logo', { method: 'POST', body: formData });
        if (lRes.ok) {
          const lData = await lRes.json();
          renderOpts.watermark_custom_path = lData.filename;
        }
      } catch (err) {
        console.warn('Could not upload watermark logo for batch render:', err);
      }
    }

    let successfullyRendered = 0;
    const renderedOutputFilenames = [];

    for (let i = 0; i < itemsToProcess.length; i++) {
      if (batchCancelRef.current) {
        setRenderToast({ type: 'info', message: 'Batch render was cancelled.' });
        break;
      }

      const currentItem = itemsToProcess[i];
      const vidName = currentItem.name || currentItem.serverFilename;

      // CRITICAL: If currentItem is currently active in the workspace, ALWAYS use live edited subtitles!
      let items = (currentItem.id === activeVideoId && subtitles && subtitles.length > 0)
        ? subtitles
        : (currentItem.subtitles || []);
      const hasSubtitles = items.length > 0;
      const hasVoice = hasSubtitles && items.some((it) => it.audio_url || it.audio_status === 'ready');

      try {
        // Step A: Whisper Speech-to-Text with auto Khmer translation (if not yet transcribed)
        if (!hasSubtitles) {
          setStatusMessage(`[Batch ${i + 1}/${itemsToProcess.length}] Transcribing ${vidName}...`);
          setRenderToast({ type: 'info', message: `[${i + 1}/${itemsToProcess.length}] Transcribing ${vidName}...` });
          setVideoQueue((prev) =>
            prev.map((v) =>
              v.id === currentItem.id ? { ...v, status: 'transcribing', progress: 30 } : v
            )
          );

          const videoTarget = currentItem.filePath || currentItem.serverFilename || currentItem.name;
          const sttRes = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              video_filename: videoTarget,
              model_size: 'base',
              language: null,
              auto_translate_to_khmer: true
            })
          });

          if (!sttRes.ok) throw new Error(`Transcription failed (${sttRes.status})`);
          const sttData = await sttRes.json();
          items = (sttData.items || []).map((it) => ({
            ...it,
            gender: it.gender || 'Female',
            audio_status: 'idle',
            speed: 1.0,
            translated_text: it.translated_text || null
          }));
        }

        if (batchCancelRef.current) break;

        // Step B: Generate Edge-TTS Dubbing with pitch-matched voices (if dubbing requested and not yet voiced)
        if (renderOpts.include_dubbing && (!hasVoice || items.some((it) => !it.audio_url && it.audio_status !== 'ready'))) {
          setStatusMessage(`[Batch ${i + 1}/${itemsToProcess.length}] Generating Khmer voice for ${vidName}...`);
          setRenderToast({ type: 'info', message: `[${i + 1}/${itemsToProcess.length}] Generating Khmer voice...` });
          setVideoQueue((prev) =>
            prev.map((v) =>
              v.id === currentItem.id ? { ...v, status: 'dubbing', progress: 60, subtitles: items } : v
            )
          );

          const generatedItems = await requestTtsBatch(items, {
            useTranslation: renderOpts.use_translation,
            engine: ttsEngine || 'edge-tts',
            throwOnAllFailed: false
          });
          if (generatedItems.length > 0) {
            items = generatedItems;
          }
        }

        if (batchCancelRef.current) break;

        // Step C: Render & Burn MP4 Video with GPU acceleration
        const jobId = `job_batch_${Date.now()}_${i}`;
        setStatusMessage(`[Batch ${i + 1}/${itemsToProcess.length}] Rendering MP4: ${vidName}...`);
        setRenderToast({ type: 'info', message: `⚡ [${i + 1}/${itemsToProcess.length}] Rendering ${vidName}... 0%` });
        setVideoQueue((prev) =>
          prev.map((v) =>
            v.id === currentItem.id ? { ...v, status: 'rendering', progress: 10, subtitles: items } : v
          )
        );

        let itemProgressTimer = setInterval(async () => {
          try {
            const pRes = await fetch(`/api/render/progress/${jobId}`);
            if (pRes.ok) {
              const pData = await pRes.json();
              if (pData && pData.progress !== undefined) {
                const pct = Math.max(0, Math.min(100, pData.progress));
                setVideoQueue((prev) =>
                  prev.map((v) =>
                    v.id === currentItem.id ? { ...v, progress: pct } : v
                  )
                );
                setRenderToast({
                  type: 'info',
                  message: `⚡ [${i + 1}/${itemsToProcess.length}] Rendering ${vidName}... ${pct}%`
                });
              }
            }
          } catch (e) { }
        }, 500);

        let itemBadgeText = null;
        if (renderOpts.enable_episode_badge) {
          const epNum = (renderOpts.episode_badge_start || 1) + i;
          const totalNum = itemsToProcess.length;
          const template = renderOpts.episode_badge_template || 'ភាគទី {ep}';
          const cleanTitle = (currentItem.name || currentItem.serverFilename || '').replace(/\.[^/.]+$/, '').replace(/^mk_sub_/, '');
          itemBadgeText = template
            .replace(/{ep}/g, epNum)
            .replace(/{ep_pad}/g, String(epNum).padStart(2, '0'))
            .replace(/{total}/g, totalNum)
            .replace(/{title}/g, cleanTitle);
        }

        const burnRes = await fetch('/api/render/burn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            video_filename: currentItem.serverFilename || currentItem.name,
            video_file_path: currentItem.filePath || null,
            custom_output_filename: currentItem.name,
            job_id: jobId,
            items: items,
            bgm_filename: cleanBgmFilename || bgmFilename,
            ...renderOpts,
            episode_badge_text: itemBadgeText,
            episode_badge_start: (renderOpts.episode_badge_start || 1) + i,
            episode_badge_total: itemsToProcess.length,
            enable_intro: (renderOpts.intro_outro_scope === 'full_only' && renderOpts.batch_output_mode === 'combine') ? false : renderOpts.enable_intro,
            enable_outro: (renderOpts.intro_outro_scope === 'full_only' && renderOpts.batch_output_mode === 'combine') ? false : renderOpts.enable_outro
          })
        });

        clearInterval(itemProgressTimer);

        if (!burnRes.ok) {
          const errData = await burnRes.json().catch(() => ({}));
          throw new Error(extractErrorMessage(errData, `Render server error ${burnRes.status}`));
        }

        const burnData = await burnRes.json();

        // Step D: Write rendered MP4 to chosen output folder if dirHandle available
        const rawStem = (currentItem.name || currentItem.serverFilename || `video_${i + 1}`)
          .replace(/\.[^/.]+$/, '')
          .replace(/^mk_sub_/, '');
        const outputFilename = burnData.export_filename || `${rawStem}_dubbed.mp4`;
        renderedOutputFilenames.push(outputFilename);

        if (dirHandle) {
          try {
            const fileHandle = await dirHandle.getFileHandle(outputFilename, { create: true });
            const blobRes = await fetch(burnData.download_url);
            const blob = await blobRes.blob();
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
          } catch (writeErr) {
            console.warn(`Could not write ${outputFilename} directly to folder:`, writeErr);
          }
        }

        successfullyRendered++;

        // Step E: Mark video as successfully rendered in queue
        setVideoQueue((prev) =>
          prev.map((v) =>
            v.id === currentItem.id
              ? {
                ...v,
                status: 'rendered',
                progress: 100,
                subtitles: items,
                export_url: burnData.download_url,
                export_filename: outputFilename
              }
              : v
          )
        );

        // Update active workspace if this was the active video
        setActiveVideoId((currActive) => {
          if (currActive === currentItem.id) {
            setSubtitles(items);
            setSelectedIds(items.map((it) => it.id));
          }
          return currActive;
        });

      } catch (err) {
        console.error(`Batch render failed for ${vidName}:`, err);
        setVideoQueue((prev) =>
          prev.map((v) =>
            v.id === currentItem.id
              ? { ...v, status: 'error', errorMessage: err.message }
              : v
          )
        );
      }
    }

    // Step F: Combine rendered videos into 1 video or multiple chunk parts if requested
    if (!batchCancelRef.current && (renderOpts.combine_into_one || renderOpts.batch_output_mode === 'chunk') && renderedOutputFilenames.length > 0) {
      if (renderOpts.batch_output_mode === 'chunk' && renderOpts.chunk_groups && renderOpts.chunk_groups.length > 0) {
        setStatusMessage(`⚡ Combining ${renderedOutputFilenames.length} episodes into ${renderOpts.chunk_groups.length} chunk parts...`);
        setRenderToast({
          type: 'info',
          message: `⚡ Combining episodes into ${renderOpts.chunk_groups.length} chunk parts...`
        });

        const completedParts = [];
        for (let g = 0; g < renderOpts.chunk_groups.length; g++) {
          const group = renderOpts.chunk_groups[g];
          const groupFilenames = (group.item_indices || []).map((idx) => renderedOutputFilenames[idx]).filter(Boolean);
          if (groupFilenames.length === 0) continue;

          const partJobId = `job_chunk_${g}_${Date.now()}`;
          const partOutName = group.custom_filename || `Series_Part_${g + 1}.mp4`;
          try {
            const concatRes = await fetch('/api/render/concat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                video_filenames: groupFilenames,
                custom_output_filename: partOutName,
                job_id: partJobId
              })
            });
            if (concatRes.ok) {
              const concatData = await concatRes.json();
              completedParts.push(concatData);
              if (dirHandle) {
                try {
                  const partFileHandle = await dirHandle.getFileHandle(concatData.export_filename, { create: true });
                  const blobRes = await fetch(concatData.download_url);
                  const blob = await blobRes.blob();
                  const writable = await partFileHandle.createWritable();
                  await writable.write(blob);
                  await writable.close();
                } catch (writeErr) {
                  console.warn(`Could not save ${concatData.export_filename} to folder:`, writeErr);
                }
              }
            }
          } catch (partErr) {
            console.error(`Chunk part ${g + 1} merge failed:`, partErr);
          }
        }

        if (completedParts.length > 0) {
          setBurnResult(completedParts[0]);
          setLastRenderedVideo(completedParts[0]);
          setStatusMessage(`🎉 Created ${completedParts.length} chunk parts from ${renderedOutputFilenames.length} episodes!`);
          setRenderToast({
            type: 'success',
            message: `🎉 Created ${completedParts.length} Chunk Parts Successfully!`,
            data: { isBatch: true, chunks: true }
          });
        }
      } else {
        setStatusMessage(`⚡ Combining ${renderedOutputFilenames.length} episodes into 1 video...`);
        setRenderToast({
          type: 'info',
          message: `⚡ Combining ${renderedOutputFilenames.length} episodes into 1 master movie...`
        });

        const concatJobId = `job_concat_${Date.now()}`;
        try {
          let defaultCombinedName = renderOpts.combined_filename;
          if (!defaultCombinedName || defaultCombinedName === 'Combined_Full_Movie.mp4') {
            const firstFolder = itemsToProcess[0]?.folderName;
            const firstStem = (itemsToProcess[0]?.name || 'series')
              .replace(/\.[^/.]+$/, '')
              .replace(/^mk_sub_/, '')
              .replace(/_dubbed$/, '')
              .replace(/S\d+E\d+/i, '')
              .replace(/第?\d+集/g, '')
              .replace(/[-_ ]+$/, '')
              .trim();
            const baseName = firstFolder || firstStem || 'Series';
            defaultCombinedName = `${baseName}_Full_Movie.mp4`;
          }

          let finalMergeList = [...renderedOutputFilenames];
          if (renderOpts.intro_outro_scope === 'full_only') {
            if (renderOpts.enable_intro && renderOpts.intro_video_path) {
              finalMergeList.unshift(renderOpts.intro_video_path);
            }
            if (renderOpts.enable_outro && renderOpts.outro_video_path) {
              finalMergeList.push(renderOpts.outro_video_path);
            }
          }

          const concatRes = await fetch('/api/render/concat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              video_filenames: finalMergeList,
              custom_output_filename: defaultCombinedName,
              job_id: concatJobId
            })
          });

          if (!concatRes.ok) {
            const errData = await concatRes.json().catch(() => ({}));
            throw new Error(extractErrorMessage(errData, `Concat error (${concatRes.status})`));
          }

          const concatData = await concatRes.json();
          const masterFilename = concatData.export_filename;

          // If directory picker was selected, save master combined video directly
          if (dirHandle) {
            try {
              const masterFileHandle = await dirHandle.getFileHandle(masterFilename, { create: true });
              const blobRes = await fetch(concatData.download_url);
              const blob = await blobRes.blob();
              const writable = await masterFileHandle.createWritable();
              await writable.write(blob);
              await writable.close();
            } catch (writeErr) {
              console.warn(`Could not save ${masterFilename} directly to folder:`, writeErr);
            }
          }

          setBurnResult(concatData);
          setLastRenderedVideo(concatData);
          setStatusMessage(`🎉 Combined ${renderedOutputFilenames.length} episodes into 1 video: ${masterFilename}!`);
          setRenderToast({
            type: 'success',
            message: `🎉 Combined into 1 Video: ${masterFilename}!`,
            data: { isBatch: true, combined: true }
          });
        } catch (concatErr) {
          console.error('Video combination failed:', concatErr);
          setRenderToast({
            type: 'error',
            message: `Videos rendered, but combination failed: ${concatErr.message}`
          });
        }
      }
    } else {
      setStatusMessage(`🎉 Batch Render finished: ${successfullyRendered} videos rendered successfully!`);
      setRenderToast({
        type: 'success',
        message: `🎉 Batch Render Completed: ${successfullyRendered} video(s) rendered!`,
        data: { isBatch: true }
      });
    }

    setIsBatchRendering(false);
    await fetchStorageUsage();
  };

  // BGM Audio Upload Handler
  const handleBgmUpload = async (file) => {
    setIsProcessing(true);
    setStatusMessage('Loading background music...');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload/bgm', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.url) {
        setBgmUrl(data.url);
        setBgmFilename(data.filename);
        if (!bgmAudioRef.current) {
          bgmAudioRef.current = new Audio(data.url);
          bgmAudioRef.current.loop = true;
          bgmAudioRef.current.volume = 0.25;
        } else {
          bgmAudioRef.current.src = data.url;
        }
        alert(`BGM loaded: ${data.name}`);
        await fetchStorageUsage();
      }
    } catch (err) {
      alert(`BGM upload failed: ${err.message}`);
    } finally {
      setIsProcessing(false);
      setStatusMessage('');
    }
  };

  // UVR AI Vocal Removal (Speech Erasure) Handler
  const handleRemoveVocals = async () => {
    const filename = videoServerFilename || videoFilename;
    if (!videoUrl || !filename) {
      alert('Please select or upload a video first.');
      return;
    }
    setIsRemovingVocals(true);
    setStatusMessage('Isolating background audio and erasing speech (UVR AI)...');
    try {
      const res = await fetch('/api/audio/separate-vocals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ video_filename: filename })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(extractErrorMessage(errData, `Server returned ${res.status}`));
      }
      const data = await res.json();
      setCleanBgmUrl(data.instrumental_url);
      setCleanBgmFilename(data.instrumental_filename);
      setBgmUrl(data.instrumental_url);
      setBgmFilename(data.instrumental_filename);
      setCleanBgmTitle('Clean Movie Soundtrack (UVR AI)');
      setCleanBgmEnabled(true);

      try {
        localStorage.setItem('mk_clean_bgm_url', data.instrumental_url);
        localStorage.setItem('mk_clean_bgm_filename', data.instrumental_filename);
        localStorage.setItem('mk_clean_bgm_title', 'Clean Movie Soundtrack (UVR AI)');
      } catch (e) { }

      if (!bgmAudioRef.current) {
        bgmAudioRef.current = new Audio(data.instrumental_url);
        bgmAudioRef.current.loop = true;
      } else {
        bgmAudioRef.current.src = data.instrumental_url;
      }
      bgmAudioRef.current.volume = cleanBgmVolume;

      // Automatically mute original video's dialogue so only clean instrumental & dubbed voice play
      setIsAudioMutedToggle(true);
      setIsVideoMuted(true);
      if (videoRef.current) videoRef.current.muted = true;

      alert('Vocals removed! Original dialogue speech erased, clean BGM & sound effects isolated into Track B1.');
      await fetchStorageUsage();
    } catch (err) {
      alert(`Vocal removal failed: ${err.message}`);
    } finally {
      setIsRemovingVocals(false);
      setStatusMessage('');
    }
  };

  const handleToggleCleanBgm = () => {
    const nextState = !cleanBgmEnabled;
    setCleanBgmEnabled(nextState);
    if (bgmAudioRef.current) {
      bgmAudioRef.current.muted = !nextState;
    }
  };

  const handleCleanBgmVolumeChange = (newVol) => {
    setCleanBgmVolume(newVol);
    if (bgmAudioRef.current) {
      bgmAudioRef.current.volume = newVol;
    }
  };

  // Upload Custom Background Music (MP3, WAV, M4A) directly into Track B1
  const handleUploadCustomBgm = async (file) => {
    if (!file) return;
    setIsUploadingBgm(true);
    setStatusMessage(`Uploading BGM: ${file.name}...`);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload/bgm', {
        method: 'POST',
        body: formData
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(extractErrorMessage(errData, `Server returned ${res.status}`));
      }
      const data = await res.json();
      const displayName = file.name || data.name || data.filename || 'Custom BGM';

      setCleanBgmUrl(data.url);
      setCleanBgmFilename(data.filename);
      setBgmUrl(data.url);
      setBgmFilename(data.filename);
      setCleanBgmTitle(displayName);
      setCleanBgmEnabled(true);

      try {
        localStorage.setItem('mk_clean_bgm_url', data.url);
        localStorage.setItem('mk_clean_bgm_filename', data.filename);
        localStorage.setItem('mk_clean_bgm_title', displayName);
      } catch (e) { }

      if (!bgmAudioRef.current) {
        bgmAudioRef.current = new Audio(data.url);
        bgmAudioRef.current.loop = true;
      } else {
        bgmAudioRef.current.src = data.url;
      }
      bgmAudioRef.current.volume = cleanBgmVolume;
      bgmAudioRef.current.muted = false;

      setStatusMessage(`✅ Custom BGM "${displayName}" loaded into Track B1!`);
      setTimeout(() => setStatusMessage(''), 3000);
      await fetchStorageUsage();
    } catch (err) {
      console.error('BGM upload error:', err);
      alert(`BGM upload failed: ${err.message}`);
    } finally {
      setIsUploadingBgm(false);
      setStatusMessage('');
    }
  };

  // Remove BGM track
  const handleRemoveBgm = () => {
    if (bgmAudioRef.current) {
      bgmAudioRef.current.pause();
      bgmAudioRef.current.src = '';
    }
    setCleanBgmUrl(null);
    setCleanBgmFilename(null);
    setCleanBgmTitle(null);
    setBgmUrl(null);
    setBgmFilename(null);
    try {
      localStorage.removeItem('mk_clean_bgm_url');
      localStorage.removeItem('mk_clean_bgm_filename');
      localStorage.removeItem('mk_clean_bgm_title');
    } catch (e) { }
    setStatusMessage('BGM track cleared');
    setTimeout(() => setStatusMessage(''), 2000);
  };

  // Subtitle File Upload Handler (SRT, VTT, ASS)
  const handleSubtitleUpload = async (file) => {
    setIsProcessing(true);
    setStatusMessage('Parsing subtitle file...');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload/subtitles', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.items) {
        setSubtitles(
          data.items.map((it) => ({
            ...it,
            gender: it.gender || 'Female',
            audio_status: 'idle',
            speed: it.speed || 1.0
          }))
        );
        setSelectedIds(data.items.map((i) => i.id));
      }
    } catch (err) {
      alert(`Subtitle upload failed: ${err.message}`);
    } finally {
      setIsProcessing(false);
      setStatusMessage('');
    }
  };

  const handleUpdateSubtitle = (id, fields) => {
    setSubtitles((prev) => {
      const updated = prev.map((item) => {
        if (item.id !== id) return item;
        const up = { ...item, ...fields };
        // If gender changed, invalidate old opposite-gender audio
        if (fields.gender && fields.gender !== item.gender) {
          up.audio_url = null;
          up.audio_status = 'idle';
          if (audioSyncCache.current[id]) {
            try { audioSyncCache.current[id].pause(); } catch (_) {}
            delete audioSyncCache.current[id];
          }
          if (playingAudioId === id && currentAudioRef.current) {
            try { currentAudioRef.current.pause(); } catch (_) {}
            currentAudioRef.current = null;
            setPlayingAudioId(null);
          }
        }
        return up;
      });

      if (activeVideoId) {
        setVideoQueue((qPrev) =>
          qPrev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: updated } : v))
        );
      }
      return updated;
    });
  };

  const handleSetAllVoices = (gender) => {
    // Invalidate stale audio when gender changes so new matching voice is generated
    setSubtitles((prev) => {
      const updated = prev.map((s) => ({
        ...s,
        gender,
        audio_url: null,
        audio_status: 'idle'
      }));
      if (activeVideoId) {
        setVideoQueue((qPrev) =>
          qPrev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: updated } : v))
        );
      }
      return updated;
    });
    // Clear audio preview cache
    audioSyncCache.current = {};
    if (currentAudioRef.current) {
      try { currentAudioRef.current.pause(); } catch (_) {}
      currentAudioRef.current = null;
    }
    setPlayingAudioId(null);
  };

  // Merge multiple selected consecutive subtitle lines into 1 unified continuous line
  const handleMergeSelectedSubtitles = () => {
    if (selectedIds.length < 2) {
      alert('Please select at least 2 subtitle lines to merge.');
      return;
    }

    setSubtitles((prev) => {
      const selectedSet = new Set(selectedIds);
      const selectedItems = prev.filter((s) => selectedSet.has(s.id));
      if (selectedItems.length < 2) return prev;

      // Sort selected items chronologically
      selectedItems.sort((a, b) => a.start_time - b.start_time);

      const firstItem = selectedItems[0];
      const lastItem = selectedItems[selectedItems.length - 1];

      // Join original and translated text
      const mergedText = selectedItems
        .map((s) => (s.text || '').trim())
        .filter(Boolean)
        .join(' ');

      const mergedTranslated = selectedItems
        .map((s) => (s.translated_text || '').trim())
        .filter(Boolean)
        .join(' ');

      // Invalidate audio cache for merged lines
      selectedItems.forEach((s) => {
        if (audioSyncCache.current[s.id]) {
          try { audioSyncCache.current[s.id].pause(); } catch (_) {}
          delete audioSyncCache.current[s.id];
        }
      });

      const mergedId = `sub_${Date.now()}`;
      const mergedItem = {
        ...firstItem,
        id: mergedId,
        start_time: Number(firstItem.start_time.toFixed(2)),
        end_time: Number(lastItem.end_time.toFixed(2)),
        text: mergedText,
        translated_text: mergedTranslated || null,
        audio_url: null,
        audio_status: 'idle',
        audio_duration: null,
        audio_start: Number(firstItem.start_time.toFixed(2)),
        audio_end: null,
        speed: 1.0,
        is_duration_exceeded: false
      };

      // Replace items in array preserving position
      const firstIndex = prev.findIndex((s) => s.id === firstItem.id);
      const remaining = prev.filter((s) => !selectedSet.has(s.id));
      remaining.splice(firstIndex, 0, mergedItem);

      // Re-index all subtitles neatly 1, 2, 3...
      const reindexed = remaining.map((it, idx) => ({ ...it, index: idx + 1 }));

      setSelectedIds([mergedId]);

      if (activeVideoId) {
        setVideoQueue((qPrev) =>
          qPrev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: reindexed } : v))
        );
      }

      setRenderToast({
        type: 'success',
        message: `🔗 Merged ${selectedItems.length} lines into 1 continuous dialogue (${firstItem.start_time.toFixed(1)}s - ${lastItem.end_time.toFixed(1)}s)!`
      });
      setTimeout(() => setRenderToast(null), 3500);

      return reindexed;
    });
  };

  // Auto-merge adjacent lines spoken by the same character/gender with close pause gaps
  const handleAutoMergeBySpeaker = (gapThreshold = 1.0) => {
    if (subtitles.length < 2) return;

    setSubtitles((prev) => {
      const sorted = [...prev].sort((a, b) => a.start_time - b.start_time);
      const mergedList = [];
      let currentMerge = null;
      let totalMergedCount = 0;

      for (let i = 0; i < sorted.length; i++) {
        const item = sorted[i];

        if (!currentMerge) {
          currentMerge = { ...item };
          continue;
        }

        const sameSpeaker =
          (currentMerge.gender && item.gender && currentMerge.gender === item.gender) ||
          (currentMerge.speaker && item.speaker && currentMerge.speaker === item.speaker);

        const silenceGap = item.start_time - currentMerge.end_time;
        const isCloseEnough = silenceGap >= -0.2 && silenceGap <= gapThreshold;

        if (sameSpeaker && isCloseEnough) {
          currentMerge.end_time = Math.max(currentMerge.end_time, item.end_time);
          if (item.text) {
            currentMerge.text = (currentMerge.text ? currentMerge.text + ' ' : '') + item.text.trim();
          }
          if (item.translated_text) {
            currentMerge.translated_text = (currentMerge.translated_text ? currentMerge.translated_text + ' ' : '') + item.translated_text.trim();
          }
          currentMerge.audio_url = null;
          currentMerge.audio_status = 'idle';
          currentMerge.audio_duration = null;
          totalMergedCount++;
        } else {
          mergedList.push(currentMerge);
          currentMerge = { ...item };
        }
      }

      if (currentMerge) {
        mergedList.push(currentMerge);
      }

      if (totalMergedCount === 0) {
        setRenderToast({
          type: 'info',
          message: `Notice: No adjacent lines with gap ≤ ${gapThreshold}s found for the same character.`
        });
        setTimeout(() => setRenderToast(null), 3000);
        return prev;
      }

      audioSyncCache.current = {};
      const reindexed = mergedList.map((it, idx) => ({ ...it, index: idx + 1 }));

      if (activeVideoId) {
        setVideoQueue((qPrev) =>
          qPrev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: reindexed } : v))
        );
      }

      setRenderToast({
        type: 'success',
        message: `✨ Auto-merged ${totalMergedCount} lines into continuous character dialogues!`
      });
      setTimeout(() => setRenderToast(null), 4000);

      return reindexed;
    });
  };

  // Generate audio for selected items (using Edge-TTS Online or Meta MMS Offline)
  const handleGenerateSelectedAudio = async (mode = null, engineOverride = null) => {
    if (subtitles.length === 0) {
      alert('No subtitles found. Please transcribe or import subtitles first.');
      return;
    }

    const chosenEngine = engineOverride || (typeof mode === 'object' && mode?.engine) || ttsEngine || 'edge-tts';
    if (chosenEngine && chosenEngine !== ttsEngine) {
      setTtsEngine(chosenEngine);
    }

    // Determine target items based on explicit mode or current selection
    const targetMode = typeof mode === 'string' ? mode : (mode?.mode || null);
    let targets = subtitles;
    if (targetMode === 'selected') {
      targets = selectedIds.length > 0 ? subtitles.filter((s) => selectedIds.includes(s.id)) : subtitles;
    } else if (targetMode === 'all') {
      targets = subtitles;
    } else {
      const isSubset = selectedIds.length > 0 && selectedIds.length < subtitles.length;
      targets = isSubset ? subtitles.filter((s) => selectedIds.includes(s.id)) : subtitles;
    }

    if (targets.length === 0) {
      alert('No subtitle lines to generate audio for.');
      return;
    }

    const targetIdSet = new Set(targets.map((t) => t.id));

    // Invalidate stale cached audio for these targets so new audio is picked up immediately
    targets.forEach((t) => {
      if (audioSyncCache.current[t.id]) {
        try {
          audioSyncCache.current[t.id].pause();
        } catch (_) { }
        delete audioSyncCache.current[t.id];
      }
    });

    setIsGeneratingAudio(true);
    const engineLabel = chosenEngine === 'mms-offline' ? '⚡ Meta MMS Khmer Offline' : '🌐 Khmer Neural Voice (Online)';
    setStatusMessage(`Generating audio for ${targets.length} lines (${engineLabel})...`);
    setRenderToast({
      type: 'info',
      message: `🎙️ Generating ${engineLabel} audio for ${targets.length} lines...`
    });

    setSubtitles((prev) =>
      prev.map((s) => (targetIdSet.has(s.id) ? { ...s, audio_status: 'generating' } : s))
    );

    try {
      const generatedItems = await requestTtsBatch(targets, {
        useTranslation: true,
        engine: chosenEngine,
        throwOnAllFailed: true
      });
      if (generatedItems.length > 0) {
        const lookup = {};
        generatedItems.forEach((it) => {
          lookup[it.id] = it;
          if (audioSyncCache.current[it.id]) {
            try {
              audioSyncCache.current[it.id].pause();
            } catch (_) { }
            delete audioSyncCache.current[it.id];
          }
        });
        const merged = subtitles.map((s) => (lookup[s.id] ? { ...s, ...lookup[s.id] } : s));
        // Default to Strict Lip-Sync: audio starts exactly on time with character speech in video
        setSubtitles(merged);

        // Synchronize with active video in queue
        if (activeVideoId) {
          setVideoQueue((prev) =>
            prev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: merged } : v))
          );
        }

        await fetchStorageUsage();
        setRenderToast({
          type: 'success',
          message: `🎙️ Generated Khmer AI audio for ${targets.length} subtitle lines!`
        });
        setTimeout(() => setRenderToast(null), 3500);
      }
    } catch (err) {
      console.error('Audio generation failed:', err);
      alert(`Audio generation failed: ${err.message}`);
      setSubtitles((prev) =>
        prev.map((s) => (targetIdSet.has(s.id) ? { ...s, audio_status: 'error' } : s))
      );
      setRenderToast({ type: 'error', message: `Audio generation failed: ${err.message}` });
      setTimeout(() => setRenderToast(null), 4000);
    } finally {
      setIsGeneratingAudio(false);
      setStatusMessage('');
    }
  };

  // Ripple Chaining: Pin and align all audio clips sequentially so no sentence is cut off mid-speech
  const handleAutoFixAudioOverlaps = () => {
    if (!subtitles || subtitles.length === 0) return;
    const aligned = autoFixAudioOverlaps(subtitles);
    setSubtitles(aligned);
    if (activeVideoId) {
      setVideoQueue((prev) =>
        prev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: aligned } : v))
      );
    }
    setRenderToast({
      type: 'info',
      message: '⚡ Sequential Align (Ripple): Voice tracks chained one after another.'
    });
    setTimeout(() => setRenderToast(null), 3500);
  };

  // 🎯 Reset Audio Lip-Sync (Snap all audio start times directly to character video speech start_time)
  const handleResetAudioAlignment = () => {
    if (!subtitles || subtitles.length === 0) return;
    const aligned = resetAudioAlignment(subtitles);
    setSubtitles(aligned);
    if (activeVideoId) {
      setVideoQueue((prev) =>
        prev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: aligned } : v))
      );
    }
    setRenderToast({
      type: 'success',
      message: '🎯 Lip-Sync Restored: All audio clips snapped to character video speech timing!'
    });
    setTimeout(() => setRenderToast(null), 3500);
  };

  // Play single audio preview
  const handlePlayAudioItem = (item) => {
    if (!item.audio_url) {
      alert(`No audio file generated yet for line #${item.index}. Click "Generate Selected Audio" first.`);
      return;
    }

    if (playingAudioId === item.id && currentAudioRef.current) {
      currentAudioRef.current.pause();
      currentAudioRef.current = null;
      setPlayingAudioId(null);
      return;
    }

    if (currentAudioRef.current) {
      try {
        currentAudioRef.current.pause();
      } catch (e) { }
      currentAudioRef.current = null;
    }

    const audioUrl = item.audio_url.startsWith('http')
      ? item.audio_url
      : `${window.location.origin}${item.audio_url}`;

    const audio = new Audio(audioUrl);
    currentAudioRef.current = audio;
    setPlayingAudioId(item.id);

    audio.onended = () => {
      setPlayingAudioId(null);
      currentAudioRef.current = null;
    };

    audio.onerror = (e) => {
      console.error('Audio playback error:', e);
      alert(`Could not play audio from ${audioUrl}. Please ensure server is running.`);
      setPlayingAudioId(null);
      currentAudioRef.current = null;
    };

    audio.play().catch((err) => {
      console.error('Playback promise failed:', err);
      setPlayingAudioId(null);
      currentAudioRef.current = null;
    });
  };

  // Start Whisper speech-to-text
  const handleStartWhisper = async (params) => {
    // 1. Determine active video item from queue or active state
    const activeItem = videoQueue.find((v) => v.id === activeVideoId);
    if (activeItem && activeItem.status === 'uploading') {
      alert('The selected video is still preparing/uploading. Please wait a moment before transcribing.');
      return;
    }

    const targetVideo =
      activeItem?.filePath ||
      activeItem?.serverFilename ||
      videoServerFilename ||
      activeItem?.name ||
      videoFilename ||
      '';

    if (!targetVideo) {
      alert('No video is currently loaded to transcribe. Please select or add a video first.');
      return;
    }

    setIsTranscribing(true);
    setStatusMessage('Transcribing video speech with Whisper AI...');
    try {
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_filename: targetVideo,
          ...params
        })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(extractErrorMessage(errorData, `Server returned error ${res.status}`));
      }

      const data = await res.json();
      if (data.items && data.items.length > 0) {
        const formattedItems = data.items.map((it) => ({
          ...it,
          gender: it.gender || 'Female',
          audio_status: 'idle',
          speed: 1.0,
          translated_text: it.translated_text || null
        }));
        setSubtitles(formattedItems);
        setSelectedIds(formattedItems.map((i) => i.id));
        // Also update subtitles in videoQueue for active item
        if (activeVideoId) {
          setVideoQueue((prev) =>
            prev.map((v) =>
              v.id === activeVideoId ? { ...v, subtitles: formattedItems, status: 'completed' } : v
            )
          );
        }
        setAiModalOpen(false);
      } else {
        alert('Whisper finished transcription, but no spoken dialogue was detected.');
        setAiModalOpen(false);
      }
    } catch (err) {
      alert(`Whisper transcription failed: ${err.message}`);
    } finally {
      setIsTranscribing(false);
      setStatusMessage('');
    }
  };

  // 🎙️ Transcribe a specific timeline range (STT for missed dialogue or selected timeline region)
  const handleTranscribeTimelineRange = async (startTime, endTime) => {
    const activeItem = videoQueue.find((v) => v.id === activeVideoId);
    const targetVideo =
      activeItem?.filePath ||
      activeItem?.serverFilename ||
      videoServerFilename ||
      activeItem?.name ||
      videoFilename ||
      '';

    if (!targetVideo) {
      alert('No video is currently loaded to transcribe. Please select or add a video first.');
      return;
    }

    const sTime = Math.max(0, parseFloat(Number(startTime).toFixed(2)));
    const eTime = parseFloat(Number(endTime).toFixed(2));
    if (eTime <= sTime) {
      alert('Invalid selection range for transcription.');
      return;
    }

    setIsTranscribing(true);
    triggerOsd(`🎙️ Transcribing ${formatTime(sTime)} ➔ ${formatTime(eTime)} with Whisper AI...`);
    try {
      const res = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_filename: targetVideo,
          start_time: sTime,
          end_time: eTime,
          model_size: 'base',
          language: 'auto',
          engine: 'faster-whisper',
          auto_translate_to_khmer: true,
          vad_filter: false
        })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(extractErrorMessage(errorData, `Server returned error ${res.status}`));
      }

      const data = await res.json();
      if (data.items && data.items.length > 0) {
        const newFormatted = data.items.map((it) => ({
          ...it,
          gender: it.gender || 'Female',
          audio_status: 'idle',
          speed: 1.0,
          translated_text: it.translated_text || null
        }));

        setSubtitles((prev) => {
          // Filter out existing placeholder or blank lines inside this exact range if user is re-transcribing
          const remaining = prev.filter(
            (p) => !(p.start_time >= sTime - 0.1 && p.end_time <= eTime + 0.1 && (!p.text || p.text.trim() === ''))
          );
          const combined = [...remaining, ...newFormatted].sort((a, b) => a.start_time - b.start_time);
          return combined.map((it, idx) => ({ ...it, index: idx + 1 }));
        });

        const newIds = newFormatted.map((it) => it.id);
        setSelectedIds(newIds);
        triggerOsd(`✅ Transcribed ${newFormatted.length} line(s) at ${formatTime(sTime)} ➔ ${formatTime(eTime)}`);
      } else {
        triggerOsd(`⚠️ Whisper did not detect any speech in range ${formatTime(sTime)} ➔ ${formatTime(eTime)}`);
      }
    } catch (err) {
      alert(`Whisper transcription failed: ${err.message}`);
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleAddSubtitleAtRange = (start, end) => {
    const newId = `sub_${Date.now()}`;
    const newStart = Math.max(0, parseFloat(Number(start).toFixed(2)));
    const newEnd = parseFloat(Number(end).toFixed(2));
    const newItem = {
      id: newId,
      index: subtitles.length + 1,
      start_time: newStart,
      end_time: Math.max(newStart + 0.5, newEnd),
      text: '',
      translated_text: '',
      gender: 'Female',
      speed: 1.0,
      audio_status: 'idle'
    };
    setSubtitles((prev) => {
      const combined = [...prev, newItem].sort((a, b) => a.start_time - b.start_time);
      return combined.map((it, idx) => ({ ...it, index: idx + 1 }));
    });
    setSelectedIds([newId]);
    triggerOsd(`➕ Added subtitle block at ${formatTime(newStart)} ➔ ${formatTime(newEnd)}`);
  };

  const handleOpenHardsubOcr = (range = null) => {
    setOcrTargetRange(range);
    setHardsubOcrModalOpen(true);
  };

  const handleApplyOcrSubtitles = (newOcrItems) => {
    if (!newOcrItems || newOcrItems.length === 0) return;

    setSubtitles((prev) => {
      if (!prev || prev.length === 0) {
        return newOcrItems;
      }
      const combined = [...prev, ...newOcrItems].sort((a, b) => (a.start_time || 0) - (b.start_time || 0));
      return combined.map((it, idx) => ({ ...it, index: idx + 1 }));
    });

    setVideoQueue((prev) =>
      prev.map((v) => {
        if (v.id === activeVideoId) {
          const combined = [...(v.subtitles || []), ...newOcrItems].sort((a, b) => (a.start_time || 0) - (b.start_time || 0));
          return {
            ...v,
            status: 'completed',
            subtitles: combined.map((it, idx) => ({ ...it, index: idx + 1 }))
          };
        }
        return v;
      })
    );

    setRenderToast({
      type: 'success',
      title: 'ស្រង់អក្សរបានជោគជ័យ! (Hardsub OCR Applied)',
      message: `បានបញ្ចូល ${newOcrItems.length} Subtitles ពីសាច់វីដេអូទៅក្នុង Timeline រួចរាល់។`
    });
  };

  // Translate subtitles (Google Free or Gemini AI)
  const handleStartTranslate = async (params = {}) => {
    if (subtitles.length === 0) {
      alert('No subtitles loaded to translate. Please transcribe or import subtitles first.');
      return;
    }

    const options = typeof params === 'string' ? { mode: params } : (params || {});
    const targetMode = options.mode || null;

    let targetItems = subtitles;
    if (targetMode === 'selected') {
      targetItems = selectedIds.length > 0 ? subtitles.filter((s) => selectedIds.includes(s.id)) : subtitles;
    } else if (targetMode === 'all') {
      targetItems = subtitles;
    } else {
      const isSubset = selectedIds.length > 0 && selectedIds.length < subtitles.length;
      targetItems = isSubset ? subtitles.filter((s) => selectedIds.includes(s.id)) : subtitles;
    }

    if (targetItems.length === 0) {
      alert('No subtitle lines to translate.');
      return;
    }

    const provider = options.provider || 'google_free';
    const sourceLang = options.source_lang || 'auto';
    const targetLang = options.target_lang || 'km';
    const geminiApiKey = options.gemini_api_key || null;

    setIsTranslating(true);
    setStatusMessage(`Translating ${targetItems.length} lines to Khmer...`);
    setRenderToast({
      type: 'info',
      message: `🌐 Translating ${targetItems.length} lines to Khmer...`
    });

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: sanitizeSubtitleItems(targetItems),
          provider: provider,
          source_lang: sourceLang,
          target_lang: targetLang,
          gemini_api_key: geminiApiKey,
          dub_fit: options.dub_fit !== undefined ? options.dub_fit : true
        })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errMsg = extractErrorMessage(errorData, `Server returned status ${res.status}`);
        throw new Error(errMsg);
      }

      const data = await res.json();
      if (data.items) {
        const lookup = {};
        data.items.forEach((it) => {
          lookup[it.id] = it.translated_text;
        });
        const updated = subtitles.map((s) =>
          lookup[s.id] !== undefined ? { ...s, translated_text: lookup[s.id] } : s
        );
        setSubtitles(updated);

        // Synchronize with active video in queue
        if (activeVideoId) {
          setVideoQueue((prev) =>
            prev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: updated } : v))
          );
        }

        setAiModalOpen(false);
        setRenderToast({
          type: 'success',
          message: `🌐 Translated ${targetItems.length} lines to Khmer!`
        });
        setTimeout(() => setRenderToast(null), 3500);
      }
    } catch (err) {
      console.error('Translation failed:', err);
      alert(`Translation failed: ${err.message}`);
      setRenderToast({ type: 'error', message: `Translation failed: ${err.message}` });
      setTimeout(() => setRenderToast(null), 4000);
    } finally {
      setIsTranslating(false);
      setStatusMessage('');
    }
  };

  // ⚡ AI Dub-Fit Polish (Condense and adapt Khmer translated lines to fit speech slots)
  const handleDubFitPolish = async (mode = 'all') => {
    if (subtitles.length === 0) {
      alert('No subtitles loaded to fit.');
      return;
    }

    let targetItems = subtitles;
    if (mode === 'selected') {
      targetItems = selectedIds.length > 0 ? subtitles.filter((s) => selectedIds.includes(s.id)) : subtitles;
    } else if (mode === 'overlapping') {
      const { overlapMap } = computeAudioOverlaps(subtitles);
      targetItems = subtitles.filter((s) => overlapMap[s.id] || s.is_duration_exceeded);
      if (targetItems.length === 0) {
        targetItems = subtitles;
      }
    }

    if (targetItems.length === 0) {
      alert('No subtitle lines selected for Dub-Fit.');
      return;
    }

    setIsDubFitting(true);
    setStatusMessage(`⚡ AI Dub-Fitting ${targetItems.length} lines to speech timing...`);
    setRenderToast({
      type: 'info',
      message: `⚡ Dub-Fitting ${targetItems.length} lines to exact speech slots...`
    });

    try {
      const sanitizedPayload = targetItems.map((item, idx) => ({
        id: String(item.id || `sub_${idx + 1}`),
        index: typeof item.index === 'number' ? item.index : idx + 1,
        start_time: typeof item.start_time === 'number' ? item.start_time : parseFloat(item.start_time) || 0,
        end_time: typeof item.end_time === 'number' ? item.end_time : parseFloat(item.end_time) || 0,
        text: item.text !== undefined && item.text !== null ? String(item.text) : '',
        translated_text: item.translated_text || null,
        gender: item.gender || 'Female',
        audio_status: item.audio_status || 'idle',
        speed: typeof item.speed === 'number' ? item.speed : 1.0,
        speaker: item.speaker || 'Narrator'
      }));

      const geminiApiKey = localStorage.getItem('mk_gemini_api_key') || null;

      const res = await fetch('/api/translate/dub-fit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: sanitizedPayload,
          target_lang: 'km',
          gemini_api_key: geminiApiKey
        })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errMsg = extractErrorMessage(errorData, `Server returned status ${res.status}`);
        throw new Error(errMsg);
      }

      const data = await res.json();
      if (data.items) {
        const lookup = {};
        data.items.forEach((it) => {
          lookup[it.id] = it.translated_text;
        });
        const updated = subtitles.map((s) =>
          lookup[s.id] !== undefined ? { ...s, translated_text: lookup[s.id] } : s
        );
        setSubtitles(updated);

        if (activeVideoId) {
          setVideoQueue((prev) =>
            prev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: updated } : v))
          );
        }

        setRenderToast({
          type: 'success',
          message: `⚡ AI Dub-Fit polished ${targetItems.length} lines!`
        });
        setTimeout(() => setRenderToast(null), 3500);
      }
    } catch (err) {
      console.error('Dub-Fit failed:', err);
      alert(`Dub-Fit failed: ${err.message}`);
      setRenderToast({ type: 'error', message: `Dub-Fit failed: ${err.message}` });
      setTimeout(() => setRenderToast(null), 4000);
    } finally {
      setIsDubFitting(false);
      setStatusMessage('');
    }
  };

  // 🎭 Series Cast Manager handlers
  const handleSaveCast = (newCast) => {
    setCastMembers(newCast);
    try {
      localStorage.setItem('mk_series_cast', JSON.stringify(newCast));
    } catch (e) {
      console.warn('Failed saving cast to localStorage', e);
    }
  };

  const handleAssignCastToItems = (castMember, itemIds) => {
    const updated = subtitles.map((s) => {
      if (itemIds.includes(s.id)) {
        return {
          ...s,
          speaker: castMember.name,
          gender: castMember.gender
        };
      }
      return s;
    });
    setSubtitles(updated);
    if (activeVideoId) {
      setVideoQueue((prev) =>
        prev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: updated } : v))
      );
    }
    setRenderToast({
      type: 'success',
      message: `🎭 Assigned ${itemIds.length} lines to ${castMember.name} (${castMember.gender})`
    });
    setTimeout(() => setRenderToast(null), 3000);
  };

  // ⚡ Auto Pitch-Preserved Speed-Stretch (Stretches exceeded audio clips to fit exactly inside subtitle slots)
  const handleAutoSpeedFit = async (mode = 'exceeded', singleId = null) => {
    if (subtitles.length === 0) {
      alert('No subtitles loaded.');
      return;
    }

    let targetItems = subtitles;
    if (mode === 'single' && singleId) {
      targetItems = subtitles.filter((s) => s.id === singleId);
    } else if (mode === 'selected') {
      targetItems = selectedIds.length > 0 ? subtitles.filter((s) => selectedIds.includes(s.id)) : subtitles;
    } else if (mode === 'exceeded') {
      const { overlapMap } = computeAudioOverlaps(subtitles);
      targetItems = subtitles.filter(
        (s) => (s.audio_url && s.is_duration_exceeded) || overlapMap[s.id]
      );
      if (targetItems.length === 0) {
        targetItems = subtitles.filter((s) => s.audio_url);
      }
    }

    const itemsWithAudio = targetItems.filter((s) => s.audio_url);
    if (itemsWithAudio.length === 0) {
      alert('No audio clips to speed-stretch. Please generate voice audio first.');
      return;
    }

    setIsSpeedFitting(true);
    setStatusMessage(`⚡ Auto Speed-Stretching ${itemsWithAudio.length} audio clips to fit slots...`);
    setRenderToast({
      type: 'info',
      message: `⚡ Speed-Stretching ${itemsWithAudio.length} audio clips (Pitch-Preserved)...`
    });

    try {
      const res = await fetch('/api/tts/auto-speed-fit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: itemsWithAudio,
          max_tempo: 1.45,
          min_slot_duration: 0.4
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Server status ${res.status}`);
      }

      const data = await res.json();
      if (data.items) {
        const lookup = {};
        data.items.forEach((it) => {
          lookup[it.id] = it;
        });

        const updated = subtitles.map((s) => {
          if (lookup[s.id]) {
            const fit = lookup[s.id];
            const startTime = Number(s.start_time || 0);
            return {
              ...s,
              audio_start: startTime,
              audio_url: fit.audio_url,
              audio_duration: fit.audio_duration,
              audio_end: Number((startTime + fit.audio_duration).toFixed(2)),
              speed: fit.speed,
              is_duration_exceeded: fit.is_duration_exceeded
            };
          }
          return s;
        });

        setSubtitles(updated);
        if (activeVideoId) {
          setVideoQueue((prev) =>
            prev.map((v) => (v.id === activeVideoId ? { ...v, subtitles: updated } : v))
          );
        }

        setRenderToast({
          type: 'success',
          message: `⚡ Auto Speed-Fit complete for ${itemsWithAudio.length} lines!`
        });
        setTimeout(() => setRenderToast(null), 3500);
      }
    } catch (err) {
      console.error('Auto speed fit error:', err);
      alert(`Auto Speed-Fit failed: ${err.message}`);
      setRenderToast({ type: 'error', message: `Speed-Fit failed: ${err.message}` });
      setTimeout(() => setRenderToast(null), 4000);
    } finally {
      setIsSpeedFitting(false);
      setStatusMessage('');
    }
  };

  // Clear Track T1 or A1
  const handleClearTrack = (trackName) => {
    if (trackName === 'T1') {
      if (window.confirm('Clear all subtitles from T1 track?')) {
        setSubtitles([]);
        setSelectedIds([]);
      }
    } else if (trackName === 'A1') {
      if (window.confirm('Clear all generated audio from A1 track?')) {
        setSubtitles((prev) =>
          prev.map((s) => ({
            ...s,
            audio_url: null,
            audio_duration: null,
            audio_status: 'idle'
          }))
        );
      }
    }
  };

  // Purge temporary files from backend storage
  const handlePurgeStorage = async (silent = false) => {
    try {
      const res = await fetch('/api/storage/clean?clean_audio_cache=true&clean_exports=true&clean_uploads=true', {
        method: 'POST'
      });
      const data = await res.json();
      await fetchStorageUsage();
      if (!silent) {
        alert(`Storage purged! Freed ${data.freed_mb} MB (Deleted ${data.deleted_count} temp files).`);
      }
    } catch (err) {
      if (!silent) alert(`Failed to purge storage: ${err.message}`);
    }
  };

  // Clear All Data
  const handleClearAllData = async () => {
    if (window.confirm('Are you sure you want to clear all video, subtitle, and temporary audio data?')) {
      stopVideo();
      setVideoQueue([]);
      setActiveVideoId(null);
      setSubtitles([]);
      setSelectedIds([]);
      setVideoUrl(null);
      setVideoFilename('');
      setVideoServerFilename('');
      setVideoDuration(0);
      setBgmUrl(null);
      setBgmFilename(null);
      setCleanBgmUrl(null);
      setCleanBgmFilename(null);
      setCleanBgmTitle(null);
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        bgmAudioRef.current.src = '';
      }
      try {
        localStorage.removeItem('mk_clean_bgm_url');
        localStorage.removeItem('mk_clean_bgm_filename');
        localStorage.removeItem('mk_clean_bgm_title');
      } catch (e) { }
      setCurrentTime(0);
      audioSyncCache.current = {};
      await handlePurgeStorage(true);
    }
  };

  // Export SRT asking user where to save on Windows
  const handleExportSRT = async () => {
    if (subtitles.length === 0) {
      alert('No subtitles available to export.');
      return;
    }
    const suggestedName = videoFilename ? `${videoFilename.replace(/\.[^/.]+$/, '')}.srt` : 'subtitles.srt';
    try {
      const res = await fetch(`/api/subtitles/export?format=srt&use_translation=true`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subtitles)
      });
      const text = await res.text();

      if (window.showSaveFilePicker) {
        const fileHandle = await window.showSaveFilePicker({
          suggestedName,
          types: [{
            description: 'SRT Subtitles File',
            accept: { 'text/plain': ['.srt'] }
          }]
        });
        const writable = await fileHandle.createWritable();
        await writable.write(text);
        await writable.close();
      } else {
        await downloadFile({
          content: text,
          filename: suggestedName,
          openFolder: false
        });
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        alert(`Export failed: ${err.message}`);
      }
    }
  };

  // Save Rendered Video: prompts native Windows Save File dialog (showSaveFilePicker)
  const handleSaveRenderedVideo = async (targetVideo = null) => {
    const videoToSave = targetVideo || lastRenderedVideo || burnResult;
    if (!videoToSave) return;

    const rawBase = videoFilename || videoServerFilename || 'video';
    const originalEpStem = rawBase.replace(/\.[^/.]+$/, '').replace(/^mk_sub_/, '');
    const suggestedName = videoToSave.export_filename || `${originalEpStem}_dubbed.mp4`;

    try {
      let saved = false;
      if (typeof window.showSaveFilePicker === 'function') {
        try {
          const fileHandle = await window.showSaveFilePicker({
            suggestedName,
            types: [{
              description: 'MP4 Video File (*.mp4)',
              accept: { 'video/mp4': ['.mp4'] }
            }]
          });

          setRenderToast({ type: 'info', message: `💾 Saving ${suggestedName}...` });
          const resp = await fetch(videoToSave.download_url);
          if (!resp.ok) throw new Error(`Download response status: ${resp.status}`);
          const blob = await resp.blob();
          const writable = await fileHandle.createWritable();
          await writable.write(blob);
          await writable.close();
          saved = true;

          setRenderToast({
            type: 'success',
            message: `✅ Saved to chosen folder: ${suggestedName}`,
            data: videoToSave
          });
        } catch (pickerErr) {
          if (pickerErr.name === 'AbortError') {
            return;
          }
          console.warn('File picker unsupported or failed, falling back to download:', pickerErr);
        }
      }

      if (!saved) {
        await downloadFile({
          downloadUrl: videoToSave.download_url,
          filename: suggestedName,
          openFolder: true
        });

        setRenderToast({
          type: 'success',
          message: `✅ Saved to Downloads: ${suggestedName}`,
          data: videoToSave
        });
      }
    } catch (err) {
      setRenderToast({ type: 'error', message: `Save failed: ${err.message}` });
    }
  };

  // One-Click Render with Real-Time Progress (%) and Native Save As Location Picker
  const handleOneClickRender = async (customOptions = null) => {
    const filename = videoServerFilename || videoFilename;
    if (!videoUrl || !filename) {
      setRenderToast({ type: 'error', message: 'Please select or upload a video first.' });
      setTimeout(() => setRenderToast(null), 4000);
      return;
    }
    if (subtitles.length === 0) {
      setRenderToast({ type: 'error', message: 'No subtitles to render. Transcribe or import subtitles first.' });
      setTimeout(() => setRenderToast(null), 4000);
      return;
    }

    const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    setIsRendering(true);
    setRenderProgress(0);
    setRenderToast({ type: 'info', message: '⚡ Rendering video (AMD AMF GPU)... 0%' });
    setStatusMessage('Rendering video with AMD AMF GPU encoding (0%)...');

    let progressInterval = null;

    try {
      progressInterval = setInterval(async () => {
        try {
          const progRes = await fetch(`/api/render/progress/${jobId}`);
          if (progRes.ok) {
            const pData = await progRes.json();
            if (pData && pData.progress !== undefined) {
              const pct = Math.max(0, Math.min(100, pData.progress));
              setRenderProgress(pct);
              setStatusMessage(`Rendering video with AMD AMF GPU encoding (${pct}%)...`);
              setRenderToast({
                type: 'info',
                message: `⚡ Rendering video (AMD AMF GPU)... ${pct}%`
              });
            }
          }
        } catch (pollErr) {
          // ignore transient polling blips
        }
      }, 350);

      const isCustomObject = customOptions && typeof customOptions === 'object' && !customOptions.nativeEvent;
      const wantDubbing = isCustomObject && customOptions.include_dubbing !== undefined
        ? Boolean(customOptions.include_dubbing)
        : true; // Default to dubbing enabled
      const wantMuteOriginal = isCustomObject && customOptions.mute_original_audio !== undefined
        ? Boolean(customOptions.mute_original_audio)
        : true;

      let renderItems = subtitles;
      let hasKhmerVoice = renderItems.some((s) => s.audio_url || s.audio_status === 'ready');

      // Auto-generate Khmer voice if dubbing is requested but subtitles have no audio yet
      if (wantDubbing && !hasKhmerVoice && renderItems.length > 0) {
        setStatusMessage('Generating Khmer neural voiceover for subtitles...');
        setRenderToast({ type: 'info', message: '🎙️ Generating Khmer voiceover...' });
        try {
          const generatedItems = await requestTtsBatch(renderItems, {
            useTranslation: isCustomObject && customOptions.use_translation !== undefined ? customOptions.use_translation : true,
            engine: ttsEngine || 'edge-tts',
            throwOnAllFailed: false
          });
          if (generatedItems.length > 0) {
            renderItems = generatedItems;
            setSubtitles(renderItems);
            hasKhmerVoice = renderItems.some((s) => s.audio_url || s.audio_status === 'ready');
          }
        } catch (ttsErr) {
          console.warn('Auto TTS generation error:', ttsErr);
        }
      }

      const smartOptions = {
        subtitle_style: subSettings.stylePreset || 'modern_yellow',
        font_name: subSettings.fontName || 'Kantumruy Pro',
        font_size: subSettings.fontSize || 24,
        subtitle_position: subSettings.position || 'bottom',
        vertical_offset: subSettings.verticalOffset || 55,
        subtitle_mode: subSettings.subtitleMode || 'khmer',
        burn_subtitles: subSettings.subtitleMode !== 'none',
        use_translation: subSettings.subtitleMode === 'khmer',
        include_dubbing: wantDubbing,
        mute_original_audio: subSettings.muteOriginalAudio !== undefined ? Boolean(subSettings.muteOriginalAudio) : (wantDubbing ? wantMuteOriginal : false),
        add_logo_watermark: Boolean(subSettings.addLogoWatermark),
        watermark_custom_path: subSettings.watermarkCustomPath || null,
        watermark_position: subSettings.watermarkPosition || 'top_right',
        watermark_size: subSettings.watermarkSize || 90,
        watermark_opacity: (subSettings.watermarkOpacity || 85) / 100,
        watermark_margin: subSettings.watermarkMargin || 20,
        enable_text_watermark: Boolean(subSettings.enableTextWatermark),
        text_watermark_text: subSettings.textWatermarkContent || '',
        text_watermark_position: subSettings.textWatermarkPosition || 'top_right',
        text_watermark_font_size: subSettings.textWatermarkSize || 22,
        text_watermark_opacity: (subSettings.textWatermarkOpacity || 80) / 100,
        watermark_auto_move: Boolean(subSettings.textWatermarkAutoMove),
        watermark_move_interval: subSettings.watermarkMoveInterval || 10,
        enable_delogo: Boolean(subSettings.enableDelogo),
        delogo_mode: subSettings.delogoMode || 'blur',
        delogo_area: subSettings.delogoArea || 'bottom_subtitles',
        delogo_height_pct: (parseFloat(subSettings.delogoHeightPct) || 14) / 100,
        delogo_x_pct: (parseFloat(subSettings.delogoXPct) || 0) / 100,
        delogo_y_pct: (parseFloat(subSettings.delogoYPct) || 86) / 100,
        delogo_w_pct: (parseFloat(subSettings.delogoWPct) || 100) / 100,
        delogo_shape: subSettings.delogoShape || 'rectangle',
        enable_anti_copyright: Boolean(subSettings.enableAntiCopyright),
        anti_copyright_flip: subSettings.antiCopyrightFlip !== undefined ? subSettings.antiCopyrightFlip : true,
        anti_copyright_zoom: parseFloat(subSettings.antiCopyrightZoom) || 1.03,
        anti_copyright_color: subSettings.antiCopyrightColor !== undefined ? subSettings.antiCopyrightColor : true,
        anti_copyright_speed: parseFloat(subSettings.antiCopyrightSpeed) || 1.03,
        mirror_horizontal: Boolean(subSettings.antiCopyrightFlip),
        flip_vertical: Boolean(subSettings.flipVertical),
        rotate_angle: subSettings.rotateAngle || 0,
        aspect_ratio: subSettings.videoAspect || '16:9',
        enable_episode_badge: Boolean(subSettings.enableEpisodeBadge),
        episode_badge_text: subSettings.episodeBadgeText || 'EP',
        episode_badge_start: parseInt(subSettings.episodeBadgeStart, 10) || 1,
        episode_badge_position: subSettings.episodeBadgePosition || 'top_left',
        episode_badge_style: subSettings.episodeBadgeStyle || 'modern_pill',
        smart_ducking: subSettings.smartDucking !== false,
        background_ducking_volume: subSettings.backgroundDuckingVolume !== undefined ? subSettings.backgroundDuckingVolume : ((subSettings.duckingVol || 25) / 100),
        original_audio_volume: subSettings.originalAudioVolume !== undefined ? (subSettings.originalAudioVolume > 1.5 ? subSettings.originalAudioVolume / 100 : subSettings.originalAudioVolume) : 1.0,
        dubbing_volume: subSettings.dubbingVolume !== undefined ? (subSettings.dubbingVolume > 1.5 ? subSettings.dubbingVolume / 100 : subSettings.dubbingVolume) : 1.0,
        bgm_crossfade: subSettings.bgmCrossfade !== false,
        bgm_fade_in: parseFloat(subSettings.bgmFadeIn) || 2.0,
        bgm_fade_out: parseFloat(subSettings.bgmFadeOut) || 3.0,
        use_amf_gpu: subSettings.useAmfGpu !== false,
        primary_color: subSettings.stylePreset === 'anime_bold'
          ? '&H0000FFFF'
          : subSettings.stylePreset === 'cinema_gold'
          ? '&H0014D7FF'
          : subSettings.stylePreset === 'horror_red'
          ? '&H002A2AFF'
          : (subSettings.stylePreset === 'modern_yellow' || subSettings.stylePreset === 'box_yellow')
          ? '&H0000FFFF'
          : '&H00FFFFFF',
        outline_color: '&H00000000',
        ...(isCustomObject ? customOptions : {})
      };

      // Safeguard: if dubbing is explicitly turned off by the user, never mute original video audio
      if (!smartOptions.include_dubbing) {
        smartOptions.mute_original_audio = false;
      }

      // Pre-upload custom logo if selected as raw file and not yet uploaded
      if (smartOptions.add_logo_watermark && smartOptions.watermark_custom_file && !smartOptions.watermark_custom_path) {
        try {
          const formData = new FormData();
          formData.append('file', smartOptions.watermark_custom_file);
          const lRes = await fetch('/api/upload/logo', { method: 'POST', body: formData });
          if (lRes.ok) {
            const lData = await lRes.json();
            smartOptions.watermark_custom_path = lData.filename;
          }
        } catch (err) {
          console.warn('Could not upload watermark logo:', err);
        }
      }

      const currentQueueItem = videoQueue.find((v) => v.id === activeVideoId) || videoQueue[0];
      const directFilePath = (isCustomObject && customOptions.video_file_path) || currentQueueItem?.filePath || null;

      const res = await fetch('/api/render/burn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_filename: filename,
          video_file_path: directFilePath,
          custom_output_filename: videoFilename || filename,
          job_id: jobId,
          items: renderItems,
          bgm_filename: cleanBgmFilename || bgmFilename,
          ...smartOptions
        })
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(extractErrorMessage(errorData, `Server error ${res.status}`));
      }

      const data = await res.json();
      if (!data.download_url) {
        throw new Error('Server returned invalid download URL.');
      }

      setRenderProgress(100);
      setLastRenderedVideo(data);
      setBurnResult(data);

      // Name video derived from original video's episode name
      const rawBase = videoFilename || videoServerFilename || 'video';
      const originalEpStem = rawBase.replace(/\.[^/.]+$/, '').replace(/^mk_sub_/, '');
      const suggestedName = data.export_filename || `${originalEpStem}_dubbed.mp4`;

      // Prompt user to select destination folder on computer
      let savedDirectly = false;
      if (typeof window.showSaveFilePicker === 'function') {
        try {
          const fileHandle = await window.showSaveFilePicker({
            suggestedName: suggestedName,
            types: [{
              description: 'MP4 Video File (*.mp4)',
              accept: { 'video/mp4': ['.mp4'] }
            }]
          });

          setRenderToast({
            type: 'info',
            message: `💾 Saving ${suggestedName} to chosen location...`
          });

          const blobRes = await fetch(data.download_url);
          if (!blobRes.ok) throw new Error(`Download response status: ${blobRes.status}`);
          const blob = await blobRes.blob();
          const writable = await fileHandle.createWritable();
          await writable.write(blob);
          await writable.close();
          savedDirectly = true;

          setRenderToast({
            type: 'success',
            message: `✅ Saved to chosen folder: ${suggestedName}`,
            data: data
          });
        } catch (pickerErr) {
          if (pickerErr.name === 'AbortError') {
            // User cancelled picker dialog
            savedDirectly = true;
            setRenderToast({
              type: 'info',
              message: `✅ Render complete! Click "Save to PC 💾" or "Folder 📂" anytime to choose location.`,
              data: data
            });
          } else {
            console.warn('File picker unsupported or failed:', pickerErr);
          }
        }
      }

      if (!savedDirectly) {
        // Fallback to direct download with episode filename
        await downloadFile({
          downloadUrl: data.download_url,
          filename: suggestedName,
          openFolder: false
        });

        setRenderToast({
          type: 'success',
          message: `✅ Render Complete (Saved to Downloads): ${suggestedName}`,
          data: data
        });
      }

      await fetchStorageUsage();
    } catch (err) {
      setRenderToast({ type: 'error', message: `Render failed: ${err.message}` });
    } finally {
      if (progressInterval) clearInterval(progressInterval);
      setIsRendering(false);
      setStatusMessage('');
      setTimeout(() => {
        setRenderToast((prev) => (prev && prev.type === 'info' ? null : prev));
      }, 4000);
    }
  };

  const handleOpenExportsFolder = async () => {
    try {
      const res = await fetch('/api/exports/open-folder', { method: 'POST' });
      const data = await res.json();
      if (data.status !== 'success') {
        if (lastRenderedVideo && lastRenderedVideo.download_url) {
          window.open(lastRenderedVideo.download_url, '_blank');
        }
      }
    } catch (e) {
      if (lastRenderedVideo && lastRenderedVideo.download_url) {
        window.open(lastRenderedVideo.download_url, '_blank');
      }
    }
  };

  // Global Keyboard Shortcuts System
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      const target = e.target;
      const tag = target ? target.tagName.toLowerCase() : '';
      const isInput = tag === 'input' || tag === 'textarea' || (target && target.isContentEditable);

      // 1. Modal Close (Escape) - works even inside inputs
      if (e.key === 'Escape') {
        if (shortcutsModalOpen) { setShortcutsModalOpen(false); return; }
        if (settingsModalOpen) { setSettingsModalOpen(false); return; }
        if (exportModalOpen) { setExportModalOpen(false); return; }
        if (aiModalOpen) { setAiModalOpen(false); return; }
        return;
      }

      // 2. Open Shortcuts Cheat Sheet (? or F1)
      if ((e.key === '?' || e.key === 'F1') && !isInput) {
        e.preventDefault();
        setShortcutsModalOpen((prev) => !prev);
        return;
      }

      // 3. Open Settings (Ctrl + ,)
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsModalOpen((prev) => !prev);
        return;
      }

      // 4. Batch Render All (Ctrl + Shift + R)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        handleBatchRenderVideos();
        return;
      }

      // 5. 1-Click Render Single Video (Ctrl + R)
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        handleOneClickRender();
        return;
      }

      // 6. Generate Selected Khmer Audio (Ctrl + G)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'g' || e.key === 'G')) {
        e.preventDefault();
        handleGenerateSelectedAudio();
        return;
      }

      // 7. Translate to Khmer (Ctrl + T)
      if ((e.ctrlKey || e.metaKey) && (e.key === 't' || e.key === 'T')) {
        e.preventDefault();
        handleStartTranslate();
        return;
      }

      // 8. One-Click Render Video (Ctrl + E)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault();
        handleOneClickRender();
        return;
      }

      // 8.1. Merge Selected Subtitles (Ctrl + M)
      if ((e.ctrlKey || e.metaKey) && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        handleMergeSelectedSubtitles();
        return;
      }

      // 9. Add Subtitle at Current Playhead (Ctrl + Enter) - works even inside input!
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        const newId = `sub_${Date.now()}`;
        const newStart = parseFloat(currentTime.toFixed(2));
        const newEnd = parseFloat((currentTime + 2.5).toFixed(2));
        const newItem = {
          id: newId,
          index: subtitles.length + 1,
          start_time: newStart,
          end_time: newEnd,
          text: '',
          translated_text: '',
          gender: 'Female',
          speed: 1.0,
          audio_status: 'idle'
        };
        setSubtitles((prev) => [...prev, newItem].sort((a, b) => a.start_time - b.start_time));
        setSelectedIds([newId]);
        return;
      }

      // 10. Play Audio of Selected Subtitle (Ctrl + Space)
      if ((e.ctrlKey || e.metaKey) && e.code === 'Space') {
        e.preventDefault();
        const activeItem = subtitles.find((s) => selectedIds.includes(s.id));
        if (activeItem && activeItem.audio_url) {
          handlePlayAudio(activeItem);
        }
        return;
      }

      // 11. Queue Navigation (Alt + Up / Down, PageUp / PageDown)
      if ((e.altKey && e.key === 'ArrowUp') || e.key === 'PageUp') {
        if (videoQueue.length > 1) {
          e.preventDefault();
          const currIdx = videoQueue.findIndex((v) => v.id === activeVideoId);
          const prevIdx = (currIdx - 1 + videoQueue.length) % videoQueue.length;
          handleSelectVideo(videoQueue[prevIdx].id);
        }
        return;
      }
      if ((e.altKey && e.key === 'ArrowDown') || e.key === 'PageDown') {
        if (videoQueue.length > 1) {
          e.preventDefault();
          const currIdx = videoQueue.findIndex((v) => v.id === activeVideoId);
          const nextIdx = (currIdx + 1) % videoQueue.length;
          handleSelectVideo(videoQueue[nextIdx].id);
        }
        return;
      }

      // ==========================================
      // GUARD AGAINST TEXT INPUTS:
      // If user is actively typing text, do not intercept single keys!
      // ==========================================
      if (isInput) return;

      // 12. Play / Pause Video (Space)
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
        return;
      }

      // 13. Preview Khmer Voice (P or p)
      if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        const activeItem = subtitles.find((s) => selectedIds.includes(s.id));
        if (activeItem) {
          if (activeItem.audio_url) {
            handlePlayAudio(activeItem);
          } else {
            handleGenerateSelectedAudio();
          }
        }
        return;
      }

      // 14. Delete Selected Subtitle(s) (Delete)
      if (e.key === 'Delete') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          setSubtitles((prev) => prev.filter((s) => !selectedIds.includes(s.id)));
          setSelectedIds([]);
        }
        return;
      }

      // 15. Set Start Time ([) or End Time (]) to current playhead
      if (e.key === '[' || e.key === ']') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          const targetId = selectedIds[0];
          const roundedTime = parseFloat(currentTime.toFixed(2));
          setSubtitles((prev) =>
            prev.map((s) => {
              if (s.id !== targetId) return s;
              if (e.key === '[') {
                return { ...s, start_time: Math.min(roundedTime, Math.max(0, s.end_time - 0.1)) };
              } else {
                return { ...s, end_time: Math.max(roundedTime, s.start_time + 0.1) };
              }
            })
          );
          return;
        } else {
          // VLC Hotkey: Adjust Speed with [ and ]
          e.preventDefault();
          if (e.key === ']') {
            handleSetSpeed(playbackSpeed + 0.25);
          } else {
            handleSetSpeed(playbackSpeed - 0.25);
          }
          return;
        }
      }

      // 16. VLC Hotkey: Toggle Fullscreen (F)
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        handleToggleFullscreen();
        return;
      }

      // 17. VLC Hotkey: Toggle Mute (M)
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        if (videoRef.current) {
          const nextMute = !isVideoMuted;
          videoRef.current.muted = nextMute;
          setIsVideoMuted(nextMute);
          triggerOsd(nextMute ? '🔇 Muted' : `🔊 ${volumeLevel}% Volume`);
        }
        return;
      }

      // 18. VLC Hotkey: Frame Step Backward (,)
      if (e.key === ',' || e.key === '<') {
        e.preventDefault();
        handleFrameStep(-1);
        return;
      }

      // 19. VLC Hotkey: Frame Step Forward (.)
      if (e.key === '.' || e.key === '>') {
        e.preventDefault();
        handleFrameStep(1);
        return;
      }

      // 20. VLC Hotkey: Jump Relative 3s (Left / Right Arrow)
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSeekRelative(-3);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSeekRelative(3);
        return;
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
    };
  }, [
    shortcutsModalOpen,
    settingsModalOpen,
    exportModalOpen,
    aiModalOpen,
    subtitles,
    selectedIds,
    currentTime,
    videoQueue,
    activeVideoId,
    isPlaying
  ]);

  const activeSub = subtitles.find(
    (s) => currentTime >= s.start_time && currentTime <= s.end_time
  );

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        backgroundColor: 'var(--bg-base)',
        color: 'var(--text-primary)',
        overflow: 'hidden'
      }}
    >
      {/* 0. Top Global Studio Bar */}
      <header
        style={{
          height: '46px',
          backgroundColor: 'var(--bg-panel)',
          borderBottom: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 14px',
          flexShrink: 0,
          gap: '12px',
          zIndex: 20
        }}
      >
        {/* Left: Brand Logo & Current Video Name */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <img
              src="/logo.png"
              alt="MK Movie Logo"
              style={{
                width: '26px',
                height: '26px',
                borderRadius: '50%',
                objectFit: 'cover',
                boxShadow: '0 0 8px rgba(239, 68, 68, 0.4)',
                border: '1px solid rgba(239, 68, 68, 0.6)'
              }}
            />
            <span style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.04em', color: '#ffffff' }}>
              MK <span style={{ color: '#ef4444' }}>MOVIE</span>
            </span>
          </div>

          <div
            style={{
              height: '16px',
              width: '1px',
              backgroundColor: 'var(--border-color)',
              margin: '0 4px'
            }}
          />



          {/* Current Video File Pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              backgroundColor: 'var(--bg-base)',
              padding: '3px 8px',
              borderRadius: '6px',
              border: '1px solid var(--border-light)',
              maxWidth: '220px',
              overflow: 'hidden'
            }}
            title={videoFilename || 'No video loaded'}
          >
            <Film size={12} style={{ color: '#ef4444', flexShrink: 0 }} />
            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-bright)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {videoFilename || 'No video active'}
            </span>
          </div>
        </div>

        {/* Center: The Guided 4-Step Workflow Stepper */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {/* Step 1: Whisper STT */}
          <button
            type="button"
            onClick={() => {
              setAiModalMode('whisper');
              setAiModalOpen(true);
            }}
            disabled={!videoUrl || isTranscribing}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 8px',
              borderRadius: '5px',
              fontSize: '10px',
              fontWeight: 600,
              cursor: !videoUrl || isTranscribing ? 'not-allowed' : 'pointer',
              border: `1px solid ${subtitles.length > 0 ? '#10b981' : !videoUrl ? 'var(--border-color)' : '#ef4444'}`,
              backgroundColor: subtitles.length > 0 ? 'rgba(16, 185, 129, 0.15)' : !videoUrl ? 'var(--bg-base)' : 'rgba(239, 68, 68, 0.15)',
              color: subtitles.length > 0 ? '#34d399' : !videoUrl ? 'var(--text-muted)' : '#f87171',
              transition: 'all 0.15s ease'
            }}
            title="Step 1: Extract subtitles with Whisper STT"
          >
            {isTranscribing ? (
              <RefreshCw size={11} className="animate-spin" />
            ) : subtitles.length > 0 ? (
              <Check size={11} style={{ color: '#34d399' }} />
            ) : (
              <Mic size={11} />
            )}
            <span>1. Auto-Sub</span>
            {subtitles.length > 0 && <span style={{ fontSize: '9px', opacity: 0.8 }}>({subtitles.length})</span>}
          </button>

          <ChevronRight size={11} style={{ color: 'var(--text-muted)', opacity: 0.5 }} />

          {/* Step 2: Translate to Khmer */}
          <button
            type="button"
            onClick={() => handleStartTranslate({ provider: 'google_free', mode: 'all' })}
            disabled={subtitles.length === 0 || isTranslating}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 8px',
              borderRadius: '5px',
              fontSize: '10px',
              fontWeight: 600,
              cursor: subtitles.length === 0 || isTranslating ? 'not-allowed' : 'pointer',
              border: `1px solid ${subtitles.some(s => s.translated_text) ? '#10b981' : subtitles.length > 0 ? '#f59e0b' : 'var(--border-color)'}`,
              backgroundColor: subtitles.some(s => s.translated_text) ? 'rgba(16, 185, 129, 0.15)' : subtitles.length > 0 ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-base)',
              color: subtitles.some(s => s.translated_text) ? '#34d399' : subtitles.length > 0 ? '#fbbf24' : 'var(--text-muted)',
              transition: 'all 0.15s ease'
            }}
            title="Step 2: Translate original text to Khmer"
          >
            {isTranslating ? (
              <RefreshCw size={11} className="animate-spin" />
            ) : subtitles.some(s => s.translated_text) ? (
              <Check size={11} style={{ color: '#34d399' }} />
            ) : (
              <Languages size={11} />
            )}
            <span>2. Translate Khmer</span>
          </button>

          <ChevronRight size={11} style={{ color: 'var(--text-muted)', opacity: 0.5 }} />

          {/* Step 3: AI Dubbing Voiceover */}
          <button
            type="button"
            onClick={() => handleGenerateSelectedAudio('all')}
            disabled={subtitles.length === 0 || isGeneratingAudio}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 8px',
              borderRadius: '5px',
              fontSize: '10px',
              fontWeight: 600,
              cursor: subtitles.length === 0 || isGeneratingAudio ? 'not-allowed' : 'pointer',
              border: `1px solid ${subtitles.some(s => s.audio_url || s.audio_status === 'ready') ? '#10b981' : subtitles.some(s => s.translated_text) ? '#c084fc' : 'var(--border-color)'}`,
              backgroundColor: subtitles.some(s => s.audio_url || s.audio_status === 'ready') ? 'rgba(16, 185, 129, 0.15)' : subtitles.some(s => s.translated_text) ? 'rgba(168, 85, 247, 0.15)' : 'var(--bg-base)',
              color: subtitles.some(s => s.audio_url || s.audio_status === 'ready') ? '#34d399' : subtitles.some(s => s.translated_text) ? '#c084fc' : 'var(--text-muted)',
              transition: 'all 0.15s ease'
            }}
            title="Step 3: Generate Khmer Edge-TTS Audio Dubbing"
          >
            {isGeneratingAudio ? (
              <RefreshCw size={11} className="animate-spin" />
            ) : subtitles.some(s => s.audio_url || s.audio_status === 'ready') ? (
              <Check size={11} style={{ color: '#34d399' }} />
            ) : (
              <Volume2 size={11} />
            )}
            <span>3. AI Dubbing</span>
          </button>

          <ChevronRight size={11} style={{ color: 'var(--text-muted)', opacity: 0.5 }} />

          {/* Step 4: One-Click Render Video with Dropdown Options */}
          <div ref={renderDropdownRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'stretch',
                borderRadius: '5px',
                overflow: 'hidden',
                background: !videoUrl
                  ? 'var(--bg-base)'
                  : (isRendering || isBatchRendering)
                    ? '#1e3a8a'
                    : lastRenderedVideo
                      ? 'linear-gradient(135deg, #059669 0%, #10b981 100%)'
                      : 'linear-gradient(135deg, #ef4444 0%, #ea580c 100%)',
                boxShadow: !videoUrl ? 'none' : '0 1px 6px rgba(239, 68, 68, 0.3)',
                border: !videoUrl ? '1px solid var(--border-color)' : 'none'
              }}
            >
              {/* Main Render Button: Executes default render or toggles dropdown if multiple videos */}
              <button
                type="button"
                onClick={() => {
                  if (videoQueue.length > 1) {
                    setRenderDropdownOpen((prev) => !prev);
                  } else {
                    handleOneClickRender();
                  }
                }}
                disabled={!videoUrl || isRendering || isBatchRendering}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '2px 8px',
                  fontSize: '10px',
                  fontWeight: 700,
                  cursor: !videoUrl || isRendering || isBatchRendering ? 'not-allowed' : 'pointer',
                  border: 'none',
                  background: 'transparent',
                  color: !videoUrl ? 'var(--text-muted)' : '#ffffff',
                  transition: 'all 0.15s ease'
                }}
                title={videoQueue.length > 1 ? "Click to choose Current Video or Batch Render All" : "One-Click Render Video with AMF GPU"}
              >
                {(isRendering || isBatchRendering) ? (
                  <RefreshCw size={11} className="animate-spin" style={{ color: '#ffffff' }} />
                ) : (
                  <Flame size={11} style={{ color: !videoUrl ? 'var(--text-muted)' : '#ffffff' }} />
                )}
                <span>
                  {isBatchRendering
                    ? 'Batch Rendering...'
                    : isRendering
                    ? `Rendering ${renderProgress}%`
                    : '4. Render Video'}
                </span>
              </button>

              {/* Dropdown Caret Arrow */}
              <button
                type="button"
                onClick={() => setRenderDropdownOpen((prev) => !prev)}
                disabled={!videoUrl || isRendering || isBatchRendering}
                style={{
                  padding: '2px 5px',
                  background: 'rgba(0, 0, 0, 0.2)',
                  border: 'none',
                  borderLeft: '1px solid rgba(255, 255, 255, 0.2)',
                  color: !videoUrl ? 'var(--text-muted)' : '#ffffff',
                  cursor: !videoUrl || isRendering || isBatchRendering ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'background 0.15s'
                }}
                title="Render Options (Current Video, Batch All Episodes, Combine Movie)"
              >
                <ChevronDown size={11} />
              </button>
            </div>

            {/* Dropdown Menu Popup */}
            {renderDropdownOpen && (
              <div
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  left: 0,
                  minWidth: '290px',
                  backgroundColor: 'var(--bg-panel, #1e222b)',
                  border: '1px solid var(--border-color, #2d3343)',
                  borderRadius: '8px',
                  padding: '6px',
                  boxShadow: '0 12px 28px rgba(0, 0, 0, 0.6), 0 0 1px rgba(255, 255, 255, 0.15)',
                  zIndex: 99999,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  backdropFilter: 'blur(10px)'
                }}
              >
                {/* Option 1: Render Current Video */}
                <button
                  type="button"
                  onClick={() => {
                    setRenderDropdownOpen(false);
                    handleOneClickRender();
                  }}
                  disabled={!videoUrl || isRendering || isBatchRendering}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: '#f1f5f9',
                    textAlign: 'left',
                    cursor: 'pointer',
                    transition: 'background 0.15s'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.15)')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  <div
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '5px',
                      backgroundColor: 'rgba(239, 68, 68, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#f87171',
                      flexShrink: 0,
                      marginTop: '1px'
                    }}
                  >
                    <Flame size={13} />
                  </div>
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#f87171' }}>
                      ⚡ Render ភាគបច្ចុប្បន្ន (Current Video Only)
                    </div>
                    <div style={{ fontSize: '10px', color: '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {videoFilename || 'វីដេអូសកម្ម'}
                    </div>
                  </div>
                </button>

                {/* Option 2: Batch Render All in Queue */}
                <button
                  type="button"
                  onClick={() => {
                    setRenderDropdownOpen(false);
                    handleBatchRenderVideos();
                  }}
                  disabled={videoQueue.length === 0 || isRendering || isBatchRendering}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: '1px solid rgba(16, 185, 129, 0.25)',
                    backgroundColor: 'rgba(16, 185, 129, 0.08)',
                    color: '#f1f5f9',
                    textAlign: 'left',
                    cursor: videoQueue.length === 0 ? 'not-allowed' : 'pointer',
                    transition: 'background 0.15s'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(16, 185, 129, 0.2)')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'rgba(16, 185, 129, 0.08)')}
                >
                  <div
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '5px',
                      backgroundColor: 'rgba(16, 185, 129, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#34d399',
                      flexShrink: 0,
                      marginTop: '1px'
                    }}
                  >
                    <Layers size={13} />
                  </div>
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: '#34d399' }}>
                        🚀 Render គ្រប់ភាគទាំងអស់ក្នុង Queue
                      </span>
                      <span
                        style={{
                          fontSize: '9px',
                          fontWeight: 700,
                          padding: '1px 5px',
                          borderRadius: '4px',
                          backgroundColor: 'rgba(16, 185, 129, 0.25)',
                          color: '#34d399'
                        }}
                      >
                        {videoQueue.length} Videos
                      </span>
                    </div>
                    <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                      Auto-Sub + Dubbing + GPU Render ចូល Folder តែម្ដង
                    </div>
                  </div>
                </button>

                {/* Option 3: Combine All into 1 Movie */}
                <button
                  type="button"
                  onClick={() => {
                    setRenderDropdownOpen(false);
                    handleBatchRenderVideos(null, { combine_into_one: true, batch_output_mode: 'combine' });
                  }}
                  disabled={videoQueue.length === 0 || isRendering || isBatchRendering}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: '#f1f5f9',
                    textAlign: 'left',
                    cursor: videoQueue.length === 0 ? 'not-allowed' : 'pointer',
                    transition: 'background 0.15s'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(139, 92, 246, 0.15)')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  <div
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '5px',
                      backgroundColor: 'rgba(139, 92, 246, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#a78bfa',
                      flexShrink: 0,
                      marginTop: '1px'
                    }}
                  >
                    <Film size={13} />
                  </div>
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#c4b5fd' }}>
                      🎞️ Render & ផ្គុំចូលគ្នាជា ១ រឿងពេញ (Full Movie)
                    </div>
                    <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                      តភ្ជាប់គ្រប់ភាគចូលគ្នាជា ១ វីដេអូវែងតែមួយ
                    </div>
                  </div>
                </button>

                {/* Divider */}
                <div style={{ height: '1px', backgroundColor: 'var(--border-color, #333)', margin: '2px 0' }} />

                {/* Option 4: Open Export Studio Modal */}
                <button
                  type="button"
                  onClick={() => {
                    setRenderDropdownOpen(false);
                    setExportModalOpen(true);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    color: '#94a3b8',
                    textAlign: 'left',
                    cursor: 'pointer',
                    fontSize: '11px',
                    transition: 'background 0.15s'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
                    e.currentTarget.style.color = '#f1f5f9';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#94a3b8';
                  }}
                >
                  <Sliders size={13} />
                  <span>⚙️ កំណត់ជម្រើស Render កម្រិតខ្ពស់ (Export Studio)</span>
                </button>
              </div>
            )}
          </div>

          {/* Hardsub OCR Video Text Extractor */}
          <button
            type="button"
            onClick={() => handleOpenHardsubOcr(null)}
            disabled={!videoUrl}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              padding: '2px 8px',
              borderRadius: '5px',
              fontSize: '10px',
              fontWeight: 600,
              cursor: !videoUrl ? 'not-allowed' : 'pointer',
              border: '1px solid rgba(139, 92, 246, 0.4)',
              backgroundColor: 'rgba(139, 92, 246, 0.15)',
              color: '#c4b5fd',
              transition: 'all 0.15s ease'
            }}
            title="Video OCR: Extract hardcoded subtitles directly from video frames"
          >
            <ScanText size={11} style={{ color: '#a78bfa' }} />
            <span>Hardsub OCR</span>
          </button>
        </div>

        {/* Right: Shortcuts & Settings */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={() => setShortcutsModalOpen(true)}
            className="btn-secondary"
            style={{ padding: '4px 8px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
            title="Keyboard Shortcuts (?)"
          >
            <HelpCircle size={13} />
            <span style={{ fontSize: '10px' }}>Shortcuts</span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsModalOpen(true)}
            className="btn-secondary"
            style={{ padding: '4px 8px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}
            title="Studio Settings & Storage Management"
          >
            <Settings size={13} />
            <span style={{ fontSize: '10px' }}>Settings</span>
          </button>
        </div>
      </header>

      {/* Main Studio Body */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          overflow: 'hidden',
          minHeight: 0
        }}
      >
        {/* Main Studio Body: Video Queue Sidebar + Video Player & Tools + Subtitle Table */}
        <div style={{ display: 'flex', flex: 1, overflow: 'hidden', minHeight: 0 }}>
          {/* 1. Far-Left Multi-Video Queue Sidebar */}
        <VideoQueueSidebar
          queue={videoQueue}
          activeVideoId={activeVideoId}
          onSelectVideo={handleSelectVideo}
          onUploadVideos={handleUploadVideos}
          onRemoveVideo={handleRemoveVideo}
          onClearQueue={handleClearQueue}
          onBatchProcessAll={handleBatchProcessAll}
          isBatchProcessing={isBatchProcessing}
          onBatchRenderAll={handleBatchRenderVideos}
          isBatchRendering={isBatchRendering}
          onCancelBatch={handleCancelBatch}
          subSettings={subSettings}
          onUpdateSubSettings={handleUpdateSubSettings}
          onOpenSettings={() => setSettingsModalOpen(true)}
          onOpenShortcuts={() => setShortcutsModalOpen(true)}
          onOpenExportModal={() => {
            setExportType('merge');
            setExportModalOpen(true);
          }}
        />

        {/* 2. Middle Column: Video Player & Workspace Tools (Resizable & Flexible) */}
        <div
          style={{
            width: `${videoColWidth}px`,
            backgroundColor: 'var(--bg-panel)',
            borderRight: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
            overflowX: 'hidden',
            flexShrink: 0,
            height: '100%'
          }}
        >
          <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px', minHeight: 'min-content', boxSizing: 'border-box' }}>
            {/* Video Canvas Box with VLC Double-click Fullscreen & OSD */}
            <div
              ref={videoContainerRef}
              onDoubleClick={handleToggleFullscreen}
              style={{
                aspectRatio: subSettings.videoAspect === '9:16' ? '9/16' : '16/9',
                maxHeight: isFullscreen ? 'none' : (subSettings.videoAspect === '9:16' ? '280px' : '205px'),
                backgroundColor: '#000',
                borderRadius: isFullscreen ? '0' : '8px',
                border: isFullscreen ? 'none' : '1px solid var(--border-color)',
                overflow: 'hidden',
                position: 'relative',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                cursor: videoUrl ? 'pointer' : 'default'
              }}
              title={videoUrl ? "Double-click to toggle Fullscreen (F)" : ""}
            >
              {videoUrl ? (
                <>
                  {/* 9:16 Blurred Background Video for TikTok / Shorts / Reels */}
                  {subSettings.videoAspect === '9:16' && (
                    <video
                      src={videoUrl}
                      muted
                      style={{
                        position: 'absolute',
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        filter: 'blur(16px) brightness(0.65)',
                        transform: (subSettings.enableAntiCopyright && subSettings.antiCopyrightFlip) ? 'scaleX(-1.2) scaleY(1.2)' : 'scale(1.2)',
                        pointerEvents: 'none',
                        zIndex: 1
                      }}
                      ref={(el) => {
                        if (el && videoRef.current && Math.abs(el.currentTime - videoRef.current.currentTime) > 0.3) {
                          el.currentTime = videoRef.current.currentTime;
                          if (videoRef.current.paused) el.pause(); else el.play().catch(() => {});
                        }
                      }}
                    />
                  )}

                  <video
                    ref={videoRef}
                    src={videoUrl}
                    muted={isAudioMutedToggle || isVideoMuted}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'contain',
                      position: 'relative',
                      zIndex: 2,
                      transform: `${(subSettings.enableAntiCopyright && subSettings.antiCopyrightFlip) ? 'scaleX(-1)' : 'scaleX(1)'} ${subSettings.flipVertical ? 'scaleY(-1)' : 'scaleY(1)'} rotate(${subSettings.rotateAngle || 0}deg)`,
                      transition: 'transform 0.2s ease'
                    }}
                    onTimeUpdate={() => {
                      if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
                    }}
                    onLoadedMetadata={() => {
                      if (videoRef.current) {
                        setVideoDuration(videoRef.current.duration);
                        videoRef.current.playbackRate = playbackSpeed;
                      }
                    }}
                    onClick={togglePlay}
                  />

                  {/* Anti-Copyright Safe Shield (Mirrored Indicator) */}
                  {subSettings.enableAntiCopyright && subSettings.antiCopyrightFlip && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '8px',
                        left: '8px',
                        fontSize: '9px',
                        color: '#34d399',
                        backgroundColor: 'rgba(5, 150, 105, 0.6)',
                        border: '1px solid rgba(5, 150, 105, 0.8)',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px',
                        zIndex: 10,
                        fontWeight: 700,
                        pointerEvents: 'none',
                        backdropFilter: 'blur(4px)'
                      }}
                    >
                      <Shield size={10} />
                      <span>MIRROR FLIP</span>
                    </div>
                  )}

                  {/* Interactive Draggable & Resizable Delogo / Shape Blur Box */}
                  {subSettings.enableDelogo && (
                    <div
                      onMouseDown={handleBlurMouseDown}
                      style={{
                        position: 'absolute',
                        left: `${subSettings.delogoXPct ?? 0}%`,
                        top: `${subSettings.delogoYPct ?? 86}%`,
                        width: `${subSettings.delogoWPct ?? 100}%`,
                        height: `${subSettings.delogoHeightPct ?? 14}%`,
                        borderRadius: subSettings.delogoShape === 'pill' ? '9999px' : '4px',
                        cursor: isDraggingBlur ? 'grabbing' : 'grab',
                        boxSizing: 'border-box',
                        zIndex: 8,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        userSelect: 'none',
                        transition: isDraggingBlur || isResizingBlur ? 'none' : 'all 0.1s ease',
                        ...(subSettings.delogoMode === 'black_bar'
                          ? { backgroundColor: 'rgba(0, 0, 0, 0.95)', border: '1.5px dashed #ef4444' }
                          : subSettings.delogoMode === 'pixelate'
                          ? {
                              backgroundColor: 'rgba(15, 23, 42, 0.7)',
                              backdropFilter: 'blur(3px)',
                              backgroundImage: 'radial-gradient(rgba(255,255,255,0.7) 1px, transparent 1px), radial-gradient(rgba(0,0,0,0.8) 1px, transparent 1px)',
                              backgroundSize: '8px 8px, 8px 8px',
                              border: '1.5px dashed #38bdf8'
                            }
                          : subSettings.delogoMode === 'frosted'
                          ? { backgroundColor: 'rgba(0, 0, 0, 0.55)', backdropFilter: 'blur(10px) saturate(140%)', border: '1.5px dashed #a855f7' }
                          : { backgroundColor: 'rgba(30, 41, 59, 0.55)', backdropFilter: 'blur(14px) saturate(160%)', border: '1.5px dashed #f59e0b' })
                      }}
                      title="Click & Drag to move • Drag corner (↘) to resize"
                    >
                      <div
                        style={{
                          fontSize: '9px',
                          fontWeight: 700,
                          color: subSettings.delogoMode === 'black_bar' ? '#fca5a5' : subSettings.delogoMode === 'pixelate' ? '#7dd3fc' : '#fde047',
                          backgroundColor: 'rgba(0, 0, 0, 0.75)',
                          padding: '2px 5px',
                          borderRadius: '4px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '3px',
                          pointerEvents: 'none'
                        }}
                      >
                        <Move size={8} />
                        <span>
                          {subSettings.delogoMode === 'blur' ? 'BLUR' : subSettings.delogoMode === 'pixelate' ? 'PIXEL' : 'BAR'}
                        </span>
                        <span style={{ opacity: 0.8, fontSize: '8px' }}>
                          ({Math.round(subSettings.delogoWPct ?? 100)}%×{Math.round(subSettings.delogoHeightPct ?? 14)}%)
                        </span>
                      </div>
                      <div
                        onMouseDown={handleResizeMouseDown}
                        style={{
                          position: 'absolute',
                          right: 0,
                          bottom: 0,
                          width: '14px',
                          height: '14px',
                          cursor: 'nwse-resize',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: '#f59e0b',
                          color: '#000',
                          borderRadius: '3px 0 3px 0',
                          fontSize: '10px',
                          fontWeight: 900,
                          lineHeight: 1,
                          userSelect: 'none',
                          zIndex: 10
                        }}
                        title="Drag corner to resize shape blur"
                      >
                        ↘
                      </div>
                    </div>
                  )}

                  {/* Live Logo Watermark Overlay */}
                  {subSettings.addLogoWatermark && (
                    <div
                      style={{
                        position: 'absolute',
                        ...(subSettings.watermarkPosition === 'top_left'
                          ? { top: `${Math.round((subSettings.watermarkMargin || 20) * 0.35)}px`, left: `${Math.round((subSettings.watermarkMargin || 20) * 0.35)}px` }
                          : subSettings.watermarkPosition === 'bottom_left'
                          ? { bottom: `${Math.round((subSettings.watermarkMargin || 20) * 0.35 + 30)}px`, left: `${Math.round((subSettings.watermarkMargin || 20) * 0.35)}px` }
                          : subSettings.watermarkPosition === 'bottom_right'
                          ? { bottom: `${Math.round((subSettings.watermarkMargin || 20) * 0.35 + 30)}px`, right: `${Math.round((subSettings.watermarkMargin || 20) * 0.35)}px` }
                          : { top: `${Math.round((subSettings.watermarkMargin || 20) * 0.35)}px`, right: `${Math.round((subSettings.watermarkMargin || 20) * 0.35)}px` }),
                        opacity: (subSettings.watermarkOpacity || 85) / 100,
                        zIndex: 7,
                        pointerEvents: 'none'
                      }}
                    >
                      <img
                        src={subSettings.watermarkCustomUrl || (subSettings.watermarkCustomPath ? `/api/video/${subSettings.watermarkCustomPath}` : '/assets/logo.png')}
                        alt="Watermark"
                        style={{
                          width: `${Math.max(35, Math.min(100, Math.round((subSettings.watermarkSize || 90) * 0.55)))}px`,
                          height: 'auto',
                          objectFit: 'contain',
                          filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.8))'
                        }}
                        onError={(e) => { e.target.style.display = 'none'; }}
                      />
                    </div>
                  )}

                  {/* Live Text Watermark Overlay */}
                  {subSettings.enableTextWatermark && subSettings.textWatermarkContent && (
                    <div
                      style={{
                        position: 'absolute',
                        ...(subSettings.textWatermarkPosition === 'top_left'
                          ? { top: '8px', left: '8px' }
                          : subSettings.textWatermarkPosition === 'bottom_left'
                          ? { bottom: '38px', left: '8px' }
                          : subSettings.textWatermarkPosition === 'bottom_right'
                          ? { bottom: '38px', right: '8px' }
                          : { top: '8px', right: '8px' }),
                        opacity: (subSettings.textWatermarkOpacity || 80) / 100,
                        fontSize: `${Math.round((subSettings.textWatermarkSize || 22) * 0.55)}px`,
                        fontWeight: 700,
                        color: '#ffffff',
                        textShadow: '0 1px 3px rgba(0,0,0,0.9), 0 0 4px rgba(0,0,0,0.8)',
                        zIndex: 7,
                        pointerEvents: 'none'
                      }}
                    >
                      {subSettings.textWatermarkContent}
                    </div>
                  )}

                  {/* Live Episode Badge Overlay */}
                  {subSettings.enableEpisodeBadge && (
                    <div
                      style={{
                        position: 'absolute',
                        ...(subSettings.episodeBadgePosition === 'top_right'
                          ? { top: '8px', right: '8px' }
                          : subSettings.episodeBadgePosition === 'top_center'
                          ? { top: '8px', left: '50%', transform: 'translateX(-50%)' }
                          : subSettings.episodeBadgePosition === 'bottom_left'
                          ? { bottom: '38px', left: '8px' }
                          : subSettings.episodeBadgePosition === 'bottom_right'
                          ? { bottom: '38px', right: '8px' }
                          : { top: '8px', left: '8px' }),
                        padding: '3px 8px',
                        borderRadius: subSettings.episodeBadgeStyle === 'modern_pill' ? '9999px' : '4px',
                        fontSize: '10px',
                        fontWeight: 700,
                        zIndex: 8,
                        pointerEvents: 'none',
                        backgroundColor: subSettings.episodeBadgeStyle === 'cinema_red'
                          ? 'rgba(220, 38, 38, 0.85)'
                          : subSettings.episodeBadgeStyle === 'gold_badge'
                          ? 'rgba(217, 119, 6, 0.85)'
                          : subSettings.episodeBadgeStyle === 'dark_box'
                          ? 'rgba(0, 0, 0, 0.85)'
                          : 'rgba(255, 255, 255, 0.2)',
                        backdropFilter: 'blur(4px)',
                        color: '#ffffff',
                        border: '1px solid rgba(255, 255, 255, 0.3)',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.5)'
                      }}
                    >
                      {subSettings.episodeBadgeText || 'ភាគទី'} {subSettings.episodeBadgeStart || 1}
                    </div>
                  )}

                  {/* VLC On-Screen Display (OSD) Badge */}
                  {speedOsd && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '10px',
                        right: '10px',
                        backgroundColor: 'rgba(0, 0, 0, 0.85)',
                        border: '1px solid rgba(249, 115, 22, 0.6)',
                        color: '#fb923c',
                        padding: '3px 8px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 700,
                        letterSpacing: '0.5px',
                        zIndex: 10,
                        pointerEvents: 'none',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.6)'
                      }}
                    >
                      {speedOsd}
                    </div>
                  )}

                  {/* Subtitle Overlay with Live Preview of Size, Position & Style */}
                  {activeSub && subSettings.subtitleMode !== 'none' && (
                    <div
                      className="font-khmer"
                      style={{
                        position: 'absolute',
                        left: '50%',
                        fontFamily: subSettings.fontName
                          ? `"${subSettings.fontName}", var(--font-khmer), sans-serif`
                          : 'var(--font-khmer)',
                        transform: subSettings.position === 'middle' ? 'translate(-50%, -50%)' : 'translateX(-50%)',
                        ...(subSettings.position === 'top'
                          ? { top: `${Math.max(6, Math.min(48, Math.round((subSettings.verticalOffset || 55) * 0.28)))}px` }
                          : subSettings.position === 'middle'
                            ? { top: '50%' }
                            : { bottom: `${Math.max(6, Math.min(48, Math.round((subSettings.verticalOffset || 55) * 0.28)))}px` }
                        ),
                        backgroundColor: (subSettings.stylePreset === 'box_dark' || subSettings.stylePreset === 'box_yellow')
                          ? 'rgba(0, 0, 0, 0.90)'
                          : 'transparent',
                        color: subSettings.stylePreset === 'anime_bold'
                          ? '#fef08a'
                          : subSettings.stylePreset === 'cinema_gold'
                          ? '#ffd700'
                          : subSettings.stylePreset === 'horror_red'
                          ? '#ef4444'
                          : (subSettings.stylePreset === 'modern_yellow' || subSettings.stylePreset === 'box_yellow')
                          ? '#facc15'
                          : '#ffffff',
                        fontSize: `${Math.max(10, Math.min(18, Math.round((subSettings.fontSize || 24) * 0.55)))}px`,
                        fontWeight: subSettings.stylePreset === 'anime_bold' ? 800 : 700,
                        padding: (subSettings.stylePreset === 'box_dark' || subSettings.stylePreset === 'box_yellow') ? '2px 8px' : '1px 4px',
                        borderRadius: (subSettings.stylePreset === 'box_dark' || subSettings.stylePreset === 'box_yellow') ? '4px' : '0',
                        textAlign: 'center',
                        maxWidth: '92%',
                        pointerEvents: 'none',
                        lineHeight: 1.3,
                        zIndex: 9,
                        boxShadow: (subSettings.stylePreset === 'box_dark' || subSettings.stylePreset === 'box_yellow') ? '0 2px 6px rgba(0,0,0,0.8)' : 'none',
                        textShadow: subSettings.stylePreset === 'anime_bold'
                          ? '2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 0 3px 6px rgba(0,0,0,0.95)'
                          : subSettings.stylePreset === 'cinema_gold'
                          ? '0 0 8px rgba(255, 215, 0, 0.6), 1.5px 1.5px 0 #000, -1.5px -1.5px 0 #000, 0 2px 5px rgba(0,0,0,0.9)'
                          : subSettings.stylePreset === 'horror_red'
                          ? '0 0 8px rgba(239, 68, 68, 0.6), 1.5px 1.5px 0 #000, -1.5px -1.5px 0 #000, 0 2px 5px rgba(0,0,0,0.9)'
                          : (subSettings.stylePreset === 'box_dark' || subSettings.stylePreset === 'box_yellow')
                          ? '1px 1px 2px rgba(0,0,0,0.8)'
                          : '1.5px 1.5px 0 #000, -1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 0 2px 4px rgba(0,0,0,0.9)'
                      }}
                    >
                      {subSettings.subtitleMode === 'original'
                        ? (activeSub.text || '')
                        : (activeSub.translated_text || activeSub.text || '')}
                    </div>
                  )}
                </>
              ) : (
                <label
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    cursor: 'pointer',
                    width: '100%',
                    height: '100%',
                    color: 'var(--text-muted)'
                  }}
                >
                  <input
                    type="file"
                    multiple
                    accept="video/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files && e.target.files.length > 0) {
                        handleUploadVideos(Array.from(e.target.files));
                      }
                    }}
                  />
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '50%',
                      backgroundColor: 'rgba(239, 68, 68, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#ef4444'
                    }}
                  >
                    <Film size={22} />
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 500 }}>Click or Drop Video(s)</span>
                </label>
              )}
            </div>

            {/* Video Controls & Timestamps */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', flexShrink: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontFamily: 'monospace' }}>
                <span style={{ color: 'var(--text-bright)', fontWeight: 600 }}>{formatTime(currentTime)}</span>
                <span style={{ color: 'var(--text-muted)' }}>{formatTime(videoDuration)}</span>
              </div>

              {/* Progress Slider */}
              <input
                type="range"
                min="0"
                max={videoDuration || 100}
                step="0.05"
                value={currentTime}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setCurrentTime(val);
                  if (videoRef.current) videoRef.current.currentTime = val;
                }}
                style={{
                  width: '100%',
                  accentColor: 'var(--accent-primary)',
                  cursor: 'pointer',
                  height: '3px'
                }}
              />

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px', gap: '4px', flexWrap: 'wrap' }}>
                {/* Left VLC Playback Controls: Play, Stop, Frame-step, Jump */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <button
                    onClick={togglePlay}
                    className="btn-secondary"
                    style={{ padding: '3px 6px' }}
                    title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                    disabled={!videoUrl}
                  >
                    {isPlaying ? <Pause size={12} /> : <Play size={12} />}
                  </button>
                  <button
                    onClick={stopVideo}
                    className="btn-secondary"
                    style={{ padding: '3px 6px' }}
                    title="Stop"
                    disabled={!videoUrl}
                  >
                    <Square size={11} />
                  </button>

                  {/* Frame-by-Frame Step (-1f / +1f) */}
                  <button
                    onClick={() => handleFrameStep(-1)}
                    className="btn-secondary"
                    style={{ padding: '3px 5px', fontSize: '10px' }}
                    title="Step backward 1 frame (,)"
                    disabled={!videoUrl}
                  >
                    ⏮
                  </button>
                  <button
                    onClick={() => handleFrameStep(1)}
                    className="btn-secondary"
                    style={{ padding: '3px 5px', fontSize: '10px' }}
                    title="Step forward 1 frame (.)"
                    disabled={!videoUrl}
                  >
                    ⏭
                  </button>

                  {/* Jump -3s / +3s */}
                  <button
                    onClick={() => handleSeekRelative(-3)}
                    className="btn-secondary"
                    style={{ padding: '3px 5px', fontSize: '9px', fontWeight: 600, color: 'var(--text-muted)' }}
                    title="Jump back 3 seconds (Left Arrow)"
                    disabled={!videoUrl}
                  >
                    -3s
                  </button>
                  <button
                    onClick={() => handleSeekRelative(3)}
                    className="btn-secondary"
                    style={{ padding: '3px 5px', fontSize: '9px', fontWeight: 600, color: 'var(--text-muted)' }}
                    title="Jump forward 3 seconds (Right Arrow)"
                    disabled={!videoUrl}
                  >
                    +3s
                  </button>
                </div>

                {/* Right Controls: Speed, Subs, VLC Volume (0-150%), Fullscreen */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  {/* VLC Speed Switcher */}
                  <button
                    onClick={handleCycleSpeed}
                    className="btn-secondary"
                    style={{
                      padding: '3px 6px',
                      fontSize: '10px',
                      fontWeight: 600,
                      color: playbackSpeed !== 1.0 ? '#fb923c' : 'var(--text-muted)',
                      borderColor: playbackSpeed !== 1.0 ? 'rgba(249, 115, 22, 0.4)' : 'var(--border-color)',
                      backgroundColor: playbackSpeed !== 1.0 ? 'rgba(249, 115, 22, 0.1)' : 'transparent'
                    }}
                    title="VLC Speed: Click to cycle [0.5x, 0.75x, 1x, 1.25x, 1.5x, 2x]"
                    disabled={!videoUrl}
                  >
                    <span>{playbackSpeed}x</span>
                  </button>

                  {/* VLC Volume Boost (0% - 150%) */}
                  <div
                    style={{ position: 'relative', display: 'flex', alignItems: 'center' }}
                    onMouseEnter={() => setShowVolumeSlider(true)}
                    onMouseLeave={() => setShowVolumeSlider(false)}
                  >
                    <button
                      onClick={() => {
                        if (videoRef.current) {
                          const nextMute = !isVideoMuted;
                          videoRef.current.muted = nextMute;
                          setIsVideoMuted(nextMute);
                          triggerOsd(nextMute ? '🔇 Muted' : `🔊 ${volumeLevel}% Volume`);
                        }
                      }}
                      className="btn-secondary"
                      style={{
                        padding: '3px 6px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px',
                        color: volumeLevel > 100 ? '#fb923c' : 'inherit',
                        borderColor: volumeLevel > 100 ? 'rgba(249, 115, 22, 0.4)' : 'var(--border-color)'
                      }}
                      title={`Volume: ${volumeLevel}% (Scroll or hover to adjust, boost up to 150%)`}
                      disabled={!videoUrl}
                    >
                      {isVideoMuted || volumeLevel === 0 ? <VolumeX size={12} /> : <Volume2 size={12} />}
                      <span style={{ fontSize: '9px', fontWeight: 600 }}>{volumeLevel}%</span>
                    </button>

                    {/* Popover Volume Slider */}
                    {showVolumeSlider && (
                      <div
                        style={{
                          position: 'absolute',
                          bottom: '100%',
                          right: 0,
                          backgroundColor: 'var(--bg-base)',
                          border: '1px solid var(--border-color)',
                          borderRadius: '6px',
                          padding: '8px 10px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                          zIndex: 20,
                          boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
                          width: '120px'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'var(--text-muted)' }}>
                          <span>Volume:</span>
                          <span style={{ color: volumeLevel > 100 ? '#fb923c' : '#34d399', fontWeight: 700 }}>
                            {volumeLevel}% {volumeLevel > 100 && '⚡ Boost'}
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="150"
                          step="5"
                          value={volumeLevel}
                          onChange={(e) => handleVolumeChange(e.target.value)}
                          style={{
                            width: '100%',
                            accentColor: volumeLevel > 100 ? '#fb923c' : 'var(--accent-primary)',
                            cursor: 'pointer',
                            height: '4px'
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Picture-in-Picture Button */}
                  <button
                    onClick={handleTogglePiP}
                    className="btn-secondary"
                    style={{ padding: '3px 6px' }}
                    title="Picture-in-Picture Floating Window"
                    disabled={!videoUrl}
                  >
                    <Tv size={11} />
                  </button>

                  {/* Fullscreen Button */}
                  <button
                    onClick={handleToggleFullscreen}
                    className="btn-secondary"
                    style={{ padding: '3px 6px' }}
                    title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
                    disabled={!videoUrl}
                  >
                    {isFullscreen ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
                  </button>
                </div>
              </div>
            </div>

            {/* Aspect Ratio (TikTok / Reels 9:16) & Audio Mixer Quick Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '4px 8px',
                borderRadius: '6px',
                backgroundColor: 'var(--bg-base)',
                border: '1px solid var(--border-light)',
                flexShrink: 0
              }}
            >
              {/* Aspect Ratio Switcher */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-muted)' }}>ទម្រង់:</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '2px', backgroundColor: 'var(--bg-elevated)', padding: '1px', borderRadius: '4px' }}>
                  {[
                    { id: '16:9', label: '16:9 ផ្តេក', icon: '🖥️' },
                    { id: '9:16', label: '9:16 TikTok / Reels', icon: '📱' },
                    { id: '1:1', label: '1:1 ការ៉េ', icon: '⏹️' }
                  ].map((r) => {
                    const isActive = (subSettings.videoAspect || '16:9') === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleUpdateSubSettings({ videoAspect: r.id })}
                        style={{
                          padding: '2px 6px',
                          fontSize: '9px',
                          fontWeight: isActive ? 700 : 500,
                          borderRadius: '3px',
                          border: 'none',
                          backgroundColor: isActive ? (r.id === '9:16' ? '#ec4899' : 'var(--bg-base)') : 'transparent',
                          color: isActive ? '#fff' : 'var(--text-muted)',
                          boxShadow: isActive ? '0 1px 3px rgba(0,0,0,0.3)' : 'none',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '3px',
                          transition: 'all 0.15s ease'
                        }}
                        title={`Switch Canvas Aspect Ratio to ${r.id}`}
                      >
                        <span>{r.icon}</span>
                        <span>{r.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Audio Mixer Quick Trigger */}
              <button
                type="button"
                onClick={() => setAudioMixerModalOpen(true)}
                style={{
                  padding: '2px 8px',
                  borderRadius: '4px',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  backgroundColor: 'rgba(56, 189, 248, 0.12)',
                  color: '#38bdf8',
                  fontSize: '10px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
                title="Open Multi-Track Audio Mixer Panel"
              >
                <Sliders size={11} />
                <span>🎚️ Mixer</span>
              </button>
            </div>

            {/* CapCut-Style Unified Studio Tools Panel */}
            <div
              style={{
                backgroundColor: 'var(--bg-base)',
                border: '1px solid var(--border-light)',
                borderRadius: '8px',
                padding: '6px 8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                flexShrink: 0
              }}
            >
              {/* Studio Tabs Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '2px',
                  backgroundColor: 'var(--bg-elevated)',
                  padding: '2px',
                  borderRadius: '6px',
                  overflowX: 'auto'
                }}
              >
                {[
                  { id: 'blur', label: '🔲 Blur Box', activeColor: '#f59e0b' },
                  { id: 'watermark', label: '🏷️ Watermark', activeColor: '#38bdf8' },
                  { id: 'mirror', label: '🪞 Mirror/Shield', activeColor: '#34d399' },
                  { id: 'audio', label: '🔊 Audio/BGM', activeColor: '#a855f7' },
                  { id: 'style', label: '🎨 Subtitles', activeColor: '#fbbf24' },
                  { id: 'badge', label: '🎬 Ep Badge', activeColor: '#f43f5e' },
                  { id: 'tools', label: '⚡ Tools/GPU', activeColor: '#06b6d4' }
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectStudioToolTab(t.id)}
                    style={{
                      flex: '1 0 auto',
                      padding: '3px 6px',
                      fontSize: '10px',
                      fontWeight: studioToolTab === t.id ? 700 : 500,
                      borderRadius: '4px',
                      border: 'none',
                      backgroundColor: studioToolTab === t.id ? 'var(--bg-base)' : 'transparent',
                      color: studioToolTab === t.id ? t.activeColor : 'var(--text-muted)',
                      boxShadow: studioToolTab === t.id ? '0 1px 4px rgba(0,0,0,0.4)' : 'none',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Hidden File Input for Custom Watermark Logo */}
              <input
                type="file"
                ref={logoFileInputRef}
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleLogoUpload(e.target.files[0]);
                  }
                }}
              />

              {/* Tab 1: 🔲 Blur Box / Delogo Mask */}
              {studioToolTab === 'blur' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-bright)' }}>Delogo Blur Mask:</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateSubSettings({ enableDelogo: !subSettings.enableDelogo })}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: `1px solid ${subSettings.enableDelogo ? '#10b981' : 'var(--border-color)'}`,
                          backgroundColor: subSettings.enableDelogo ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-elevated)',
                          color: subSettings.enableDelogo ? '#34d399' : 'var(--text-muted)'
                        }}
                      >
                        {subSettings.enableDelogo ? '● ON (Active)' : '○ OFF'}
                      </button>
                    </div>
                    <span style={{ fontSize: '9px', color: '#f59e0b' }}>Drag & resize on player above ↗</span>
                  </div>

                  {subSettings.enableDelogo && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '40px' }}>Mode:</span>
                        {[
                          { id: 'blur', label: '🌫️ Blur' },
                          { id: 'pixelate', label: '🔲 Pixel' },
                          { id: 'black_bar', label: '⬛ Cinema Bar' }
                        ].map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => handleUpdateSubSettings({ delogoMode: m.id })}
                            style={{
                              flex: 1,
                              padding: '2px 4px',
                              fontSize: '9px',
                              fontWeight: 600,
                              borderRadius: '4px',
                              cursor: 'pointer',
                              border: `1px solid ${subSettings.delogoMode === m.id ? '#f59e0b' : 'var(--border-color)'}`,
                              backgroundColor: subSettings.delogoMode === m.id ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-elevated)',
                              color: subSettings.delogoMode === m.id ? '#fbbf24' : 'var(--text-muted)'
                            }}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '40px' }}>Shape:</span>
                        {[
                          { id: 'rectangle', label: '▭ Rectangle' },
                          { id: 'pill', label: '💊 Pill' }
                        ].map((sh) => (
                          <button
                            key={sh.id}
                            type="button"
                            onClick={() => handleUpdateSubSettings({ delogoShape: sh.id })}
                            style={{
                              flex: 1,
                              padding: '2px 4px',
                              fontSize: '9px',
                              fontWeight: 600,
                              borderRadius: '4px',
                              cursor: 'pointer',
                              border: `1px solid ${subSettings.delogoShape === sh.id ? '#f59e0b' : 'var(--border-color)'}`,
                              backgroundColor: subSettings.delogoShape === sh.id ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-elevated)',
                              color: subSettings.delogoShape === sh.id ? '#fbbf24' : 'var(--text-muted)'
                            }}
                          >
                            {sh.label}
                          </button>
                        ))}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '40px' }}>Area:</span>
                        {[
                          { label: 'Bottom', x: 0, y: 86, w: 100, h: 14 },
                          { label: 'Top Banner', x: 0, y: 0, w: 100, h: 14 },
                          { label: 'Top-Right', x: 76, y: 0, w: 24, h: 13 },
                          { label: 'Top-Left', x: 0, y: 0, w: 24, h: 13 }
                        ].map((preset, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleUpdateSubSettings({
                              delogoXPct: preset.x,
                              delogoYPct: preset.y,
                              delogoWPct: preset.w,
                              delogoHeightPct: preset.h
                            })}
                            style={{
                              flex: 1,
                              padding: '2px 3px',
                              fontSize: '8px',
                              fontWeight: 500,
                              borderRadius: '4px',
                              border: '1px solid var(--border-color)',
                              backgroundColor: 'var(--bg-elevated)',
                              color: '#38bdf8',
                              cursor: 'pointer'
                            }}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: 🏷️ Logo & Text Watermark */}
              {studioToolTab === 'watermark' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px' }}>
                  {/* Brand Image Logo */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '5px', borderRadius: '6px', backgroundColor: 'var(--bg-base)', border: '1px solid var(--border-light)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-bright)' }}>Brand Logo:</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateSubSettings({ addLogoWatermark: !subSettings.addLogoWatermark })}
                          style={{
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '10px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            border: `1px solid ${subSettings.addLogoWatermark ? '#38bdf8' : 'var(--border-color)'}`,
                            backgroundColor: subSettings.addLogoWatermark ? 'rgba(56, 189, 248, 0.2)' : 'var(--bg-elevated)',
                            color: subSettings.addLogoWatermark ? '#38bdf8' : 'var(--text-muted)'
                          }}
                        >
                          {subSettings.addLogoWatermark ? '● ON' : '○ OFF'}
                        </button>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <button
                          type="button"
                          onClick={() => logoFileInputRef.current?.click()}
                          style={{
                            padding: '2px 6px',
                            borderRadius: '4px',
                            fontSize: '9px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            border: '1px solid rgba(56, 189, 248, 0.4)',
                            backgroundColor: 'rgba(56, 189, 248, 0.1)',
                            color: '#38bdf8'
                          }}
                          title="Upload custom PNG/JPG logo"
                        >
                          📁 {subSettings.watermarkCustomPath ? 'Change Logo' : 'Upload Logo'}
                        </button>
                        {subSettings.watermarkCustomPath && (
                          <button
                            type="button"
                            onClick={() => handleUpdateSubSettings({ watermarkCustomPath: null, watermarkCustomUrl: null })}
                            style={{
                              padding: '2px 5px',
                              borderRadius: '4px',
                              fontSize: '9px',
                              border: '1px solid var(--border-color)',
                              backgroundColor: 'var(--bg-elevated)',
                              color: 'var(--text-muted)',
                              cursor: 'pointer'
                            }}
                            title="Reset to default MK logo"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    </div>

                    {subSettings.addLogoWatermark && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '45px' }}>Position:</span>
                          {[
                            { id: 'top_left', label: '↖ TL' },
                            { id: 'top_right', label: '↗ TR' },
                            { id: 'bottom_left', label: '↙ BL' },
                            { id: 'bottom_right', label: '↘ BR' }
                          ].map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handleUpdateSubSettings({ watermarkPosition: p.id })}
                              style={{
                                flex: 1,
                                padding: '2px 3px',
                                fontSize: '8px',
                                fontWeight: 600,
                                borderRadius: '4px',
                                cursor: 'pointer',
                                border: `1px solid ${subSettings.watermarkPosition === p.id ? '#38bdf8' : 'var(--border-color)'}`,
                                backgroundColor: subSettings.watermarkPosition === p.id ? 'rgba(56, 189, 248, 0.2)' : 'var(--bg-elevated)',
                                color: subSettings.watermarkPosition === p.id ? '#38bdf8' : 'var(--text-muted)'
                              }}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '30px' }}>Size:</span>
                            <input
                              type="range"
                              min="40"
                              max="180"
                              step="5"
                              value={subSettings.watermarkSize || 90}
                              onChange={(e) => handleUpdateSubSettings({ watermarkSize: parseInt(e.target.value, 10) })}
                              style={{ flex: 1, height: '3px', accentColor: '#38bdf8' }}
                            />
                            <span style={{ fontSize: '8px', color: '#38bdf8', minWidth: '24px' }}>
                              {subSettings.watermarkSize || 90}px
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '38px' }}>Opacity:</span>
                            <input
                              type="range"
                              min="20"
                              max="100"
                              step="5"
                              value={subSettings.watermarkOpacity || 85}
                              onChange={(e) => handleUpdateSubSettings({ watermarkOpacity: parseInt(e.target.value, 10) })}
                              style={{ flex: 1, height: '3px', accentColor: '#38bdf8' }}
                            />
                            <span style={{ fontSize: '8px', color: '#38bdf8', minWidth: '24px' }}>
                              {subSettings.watermarkOpacity || 85}%
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Text Watermark & Channel Handle */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '5px', borderRadius: '6px', backgroundColor: 'var(--bg-base)', border: '1px solid var(--border-light)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-bright)' }}>Text Watermark:</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateSubSettings({ enableTextWatermark: !subSettings.enableTextWatermark })}
                          style={{
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '10px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            border: `1px solid ${subSettings.enableTextWatermark ? '#38bdf8' : 'var(--border-color)'}`,
                            backgroundColor: subSettings.enableTextWatermark ? 'rgba(56, 189, 248, 0.2)' : 'var(--bg-elevated)',
                            color: subSettings.enableTextWatermark ? '#38bdf8' : 'var(--text-muted)'
                          }}
                        >
                          {subSettings.enableTextWatermark ? '● ON' : '○ OFF'}
                        </button>
                      </div>

                      {subSettings.enableTextWatermark && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '9px', color: subSettings.textWatermarkAutoMove ? '#34d399' : 'var(--text-muted)', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={Boolean(subSettings.textWatermarkAutoMove)}
                            onChange={(e) => handleUpdateSubSettings({ textWatermarkAutoMove: e.target.checked })}
                            style={{ accentColor: '#34d399', width: '10px', height: '10px' }}
                          />
                          <span>Anti-Theft Move</span>
                        </label>
                      )}
                    </div>

                    {subSettings.enableTextWatermark && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <input
                            type="text"
                            placeholder="@ChannelHandle or Watermark"
                            value={subSettings.textWatermarkContent || ''}
                            onChange={(e) => handleUpdateSubSettings({ textWatermarkContent: e.target.value })}
                            style={{
                              flex: 1,
                              padding: '2px 6px',
                              fontSize: '10px',
                              borderRadius: '4px',
                              border: '1px solid var(--border-color)',
                              backgroundColor: 'var(--bg-elevated)',
                              color: 'var(--text-primary)'
                            }}
                          />
                          {[
                            { id: 'top_left', label: '↖ TL' },
                            { id: 'top_right', label: '↗ TR' },
                            { id: 'bottom_left', label: '↙ BL' },
                            { id: 'bottom_right', label: '↘ BR' }
                          ].map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handleUpdateSubSettings({ textWatermarkPosition: p.id })}
                              style={{
                                padding: '2px 4px',
                                fontSize: '8px',
                                fontWeight: 600,
                                borderRadius: '4px',
                                cursor: 'pointer',
                                border: `1px solid ${subSettings.textWatermarkPosition === p.id ? '#38bdf8' : 'var(--border-color)'}`,
                                backgroundColor: subSettings.textWatermarkPosition === p.id ? 'rgba(56, 189, 248, 0.2)' : 'var(--bg-elevated)',
                                color: subSettings.textWatermarkPosition === p.id ? '#38bdf8' : 'var(--text-muted)'
                              }}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '30px' }}>Size:</span>
                            <input
                              type="range"
                              min="14"
                              max="36"
                              step="2"
                              value={subSettings.textWatermarkSize || 22}
                              onChange={(e) => handleUpdateSubSettings({ textWatermarkSize: parseInt(e.target.value, 10) })}
                              style={{ flex: 1, height: '3px', accentColor: '#38bdf8' }}
                            />
                            <span style={{ fontSize: '8px', color: '#38bdf8', minWidth: '24px' }}>
                              {subSettings.textWatermarkSize || 22}px
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '38px' }}>Opacity:</span>
                            <input
                              type="range"
                              min="20"
                              max="100"
                              step="5"
                              value={subSettings.textWatermarkOpacity || 80}
                              onChange={(e) => handleUpdateSubSettings({ textWatermarkOpacity: parseInt(e.target.value, 10) })}
                              style={{ flex: 1, height: '3px', accentColor: '#38bdf8' }}
                            />
                            <span style={{ fontSize: '8px', color: '#38bdf8', minWidth: '24px' }}>
                              {subSettings.textWatermarkOpacity || 80}%
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 3: 🪞 Mirror & Content-ID Shield */}
              {studioToolTab === 'mirror' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-bright)' }}>🛡️ Content-ID Shield:</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          const next = !subSettings.antiCopyrightFlip;
                          handleUpdateSubSettings({
                            enableAntiCopyright: next || subSettings.antiCopyrightColor,
                            antiCopyrightFlip: next
                          });
                        }}
                        style={{
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '9px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: `1px solid ${subSettings.antiCopyrightFlip ? '#34d399' : 'var(--border-color)'}`,
                          backgroundColor: subSettings.antiCopyrightFlip ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-elevated)',
                          color: subSettings.antiCopyrightFlip ? '#34d399' : 'var(--text-muted)'
                        }}
                      >
                        {subSettings.antiCopyrightFlip ? '↔ Flip ON' : '↔ Flip OFF'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const next = !subSettings.antiCopyrightColor;
                          handleUpdateSubSettings({
                            enableAntiCopyright: next || subSettings.antiCopyrightFlip,
                            antiCopyrightColor: next
                          });
                        }}
                        style={{
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '9px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: `1px solid ${subSettings.antiCopyrightColor ? '#34d399' : 'var(--border-color)'}`,
                          backgroundColor: subSettings.antiCopyrightColor ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-elevated)',
                          color: subSettings.antiCopyrightColor ? '#34d399' : 'var(--text-muted)'
                        }}
                      >
                        {subSettings.antiCopyrightColor ? '🎨 Color Curve' : '🎨 Color OFF'}
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '35px' }}>Zoom:</span>
                      <input
                        type="range"
                        min="100"
                        max="108"
                        step="1"
                        value={Math.round((parseFloat(subSettings.antiCopyrightZoom) || 1.03) * 100)}
                        onChange={(e) => handleUpdateSubSettings({
                          enableAntiCopyright: true,
                          antiCopyrightZoom: parseFloat(e.target.value) / 100
                        })}
                        style={{ flex: 1, height: '3px', accentColor: '#34d399' }}
                      />
                      <span style={{ fontSize: '9px', color: '#34d399', fontWeight: 600, minWidth: '30px' }}>
                        {Math.round((parseFloat(subSettings.antiCopyrightZoom) || 1.03) * 100)}%
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '35px' }}>Speed:</span>
                      <input
                        type="range"
                        min="100"
                        max="108"
                        step="1"
                        value={Math.round((parseFloat(subSettings.antiCopyrightSpeed) || 1.03) * 100)}
                        onChange={(e) => handleUpdateSubSettings({
                          enableAntiCopyright: true,
                          antiCopyrightSpeed: parseFloat(e.target.value) / 100
                        })}
                        style={{ flex: 1, height: '3px', accentColor: '#34d399' }}
                      />
                      <span style={{ fontSize: '9px', color: '#34d399', fontWeight: 600, minWidth: '30px' }}>
                        {((parseFloat(subSettings.antiCopyrightSpeed) || 1.03)).toFixed(2)}x
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '2px', borderTop: '1px solid var(--border-light)' }}>
                    <button
                      type="button"
                      onClick={() => handleUpdateSubSettings({ flipVertical: !subSettings.flipVertical })}
                      style={{
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontSize: '9px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: `1px solid ${subSettings.flipVertical ? '#34d399' : 'var(--border-color)'}`,
                        backgroundColor: subSettings.flipVertical ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-elevated)',
                        color: subSettings.flipVertical ? '#34d399' : 'var(--text-muted)'
                      }}
                    >
                      ↕ Vertical Flip
                    </button>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                      <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Rotate:</span>
                      {[0, 90, 180, 270].map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => handleUpdateSubSettings({ rotateAngle: deg })}
                          style={{
                            padding: '2px 4px',
                            fontSize: '8px',
                            fontWeight: 600,
                            borderRadius: '3px',
                            cursor: 'pointer',
                            border: `1px solid ${subSettings.rotateAngle === deg ? '#34d399' : 'var(--border-color)'}`,
                            backgroundColor: subSettings.rotateAngle === deg ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-elevated)',
                            color: subSettings.rotateAngle === deg ? '#34d399' : 'var(--text-muted)'
                          }}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 4: 🔊 Audio & BGM Mixing */}
              {studioToolTab === 'audio' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-bright)' }}>Smart BGM Ducking:</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateSubSettings({ smartDucking: !subSettings.smartDucking })}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: `1px solid ${subSettings.smartDucking !== false ? '#a855f7' : 'var(--border-color)'}`,
                          backgroundColor: subSettings.smartDucking !== false ? 'rgba(168, 85, 247, 0.2)' : 'var(--bg-elevated)',
                          color: subSettings.smartDucking !== false ? '#c084fc' : 'var(--text-muted)'
                        }}
                      >
                        {subSettings.smartDucking !== false ? '● ON (Active)' : '○ OFF'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleUpdateSubSettings({ muteOriginalAudio: !subSettings.muteOriginalAudio })}
                      style={{
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontSize: '9px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: `1px solid ${subSettings.muteOriginalAudio ? '#ec4899' : 'var(--border-color)'}`,
                        backgroundColor: subSettings.muteOriginalAudio ? 'rgba(236, 72, 153, 0.15)' : 'var(--bg-elevated)',
                        color: subSettings.muteOriginalAudio ? '#f472b6' : 'var(--text-muted)'
                      }}
                      title="Mute original movie dialogue during dubbing"
                    >
                      {subSettings.muteOriginalAudio ? '🔇 Mute Original Voices' : '🔊 Keep Original'}
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '65px' }}>Ducking Music:</span>
                    <input
                      type="range"
                      min="10"
                      max="50"
                      step="5"
                      value={subSettings.duckingVol || 25}
                      onChange={(e) => handleUpdateSubSettings({ duckingVol: parseInt(e.target.value, 10) })}
                      style={{ flex: 1, height: '3px', accentColor: '#a855f7' }}
                    />
                    <span style={{ fontSize: '9px', color: '#c084fc', fontWeight: 600, minWidth: '28px' }}>
                      {subSettings.duckingVol || 25}%
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '2px', borderTop: '1px solid var(--border-light)' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '9px', cursor: 'pointer', color: subSettings.bgmCrossfade !== false ? '#c084fc' : 'var(--text-muted)' }}>
                      <input
                        type="checkbox"
                        checked={subSettings.bgmCrossfade !== false}
                        onChange={(e) => handleUpdateSubSettings({ bgmCrossfade: e.target.checked })}
                        style={{ accentColor: '#a855f7', width: '11px', height: '11px' }}
                      />
                      <span>BGM Auto-Crossfade</span>
                    </label>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                        <span style={{ fontSize: '8px', color: 'var(--text-muted)' }}>Fade In:</span>
                        <input
                          type="number"
                          min="0"
                          max="5"
                          step="0.5"
                          value={subSettings.bgmFadeIn ?? 2.0}
                          onChange={(e) => handleUpdateSubSettings({ bgmFadeIn: parseFloat(e.target.value) || 0 })}
                          style={{ width: '38px', padding: '1px 3px', fontSize: '9px', borderRadius: '3px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                        />
                        <span style={{ fontSize: '8px', color: 'var(--text-muted)' }}>s</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                        <span style={{ fontSize: '8px', color: 'var(--text-muted)' }}>Out:</span>
                        <input
                          type="number"
                          min="0"
                          max="5"
                          step="0.5"
                          value={subSettings.bgmFadeOut ?? 3.0}
                          onChange={(e) => handleUpdateSubSettings({ bgmFadeOut: parseFloat(e.target.value) || 0 })}
                          style={{ width: '38px', padding: '1px 3px', fontSize: '9px', borderRadius: '3px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                        />
                        <span style={{ fontSize: '8px', color: 'var(--text-muted)' }}>s</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setAudioMixerModalOpen(true)}
                    style={{
                      width: '100%',
                      padding: '5px 0',
                      borderRadius: '5px',
                      border: '1px solid rgba(168, 85, 247, 0.4)',
                      backgroundColor: 'rgba(168, 85, 247, 0.15)',
                      color: '#d8b4fe',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      marginTop: '2px'
                    }}
                  >
                    <Sliders size={12} />
                    <span>🎚️ បើកផ្ទាំងលាយសំឡេង (Open Multi-Track Audio Mixer)</span>
                  </button>
                </div>
              )}

              {/* Tab 5: 🎨 Subtitle Styling & Mode */}
              {studioToolTab === 'style' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {/* Subtitle Mode Selector */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '3px' }}>
                    {[
                      { id: 'khmer', label: '🇰🇭 Khmer' },
                      { id: 'bilingual', label: '🌐 Bilingual' },
                      { id: 'original', label: '🔤 Original' },
                      { id: 'none', label: '🚫 Hide' }
                    ].map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => handleUpdateSubSettings({ subtitleMode: mode.id })}
                        style={{
                          padding: '2px 3px',
                          fontSize: '9px',
                          fontWeight: subSettings.subtitleMode === mode.id ? 700 : 400,
                          borderRadius: '4px',
                          border: `1px solid ${subSettings.subtitleMode === mode.id ? '#fbbf24' : 'var(--border-color)'}`,
                          backgroundColor: subSettings.subtitleMode === mode.id ? 'rgba(251, 191, 36, 0.15)' : 'var(--bg-elevated)',
                          color: subSettings.subtitleMode === mode.id ? '#fbbf24' : 'var(--text-secondary)',
                          cursor: 'pointer',
                          textAlign: 'center'
                        }}
                      >
                        {mode.label}
                      </button>
                    ))}
                  </div>

                  {/* Style Presets */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '3px' }}>
                    {[
                      { id: 'modern_yellow', label: '⭐ Yellow' },
                      { id: 'box_dark', label: '⬛ Box Dark' },
                      { id: 'clean_white', label: '⚪ White' },
                      { id: 'anime_bold', label: '⚡ Anime' },
                      { id: 'cinema_gold', label: '🏆 Gold' },
                      { id: 'horror_red', label: '🩸 Red' }
                    ].map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleUpdateSubSettings({ stylePreset: preset.id })}
                        style={{
                          padding: '3px 2px',
                          fontSize: '9px',
                          fontWeight: subSettings.stylePreset === preset.id ? 700 : 400,
                          borderRadius: '4px',
                          border: `1px solid ${subSettings.stylePreset === preset.id ? '#f59e0b' : 'var(--border-color)'}`,
                          backgroundColor: subSettings.stylePreset === preset.id ? 'rgba(245, 158, 11, 0.15)' : 'var(--bg-elevated)',
                          color: subSettings.stylePreset === preset.id ? '#fbbf24' : 'var(--text-secondary)',
                          cursor: 'pointer',
                          textAlign: 'center'
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {/* Size & Position Offset Sliders */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '28px' }}>Size:</span>
                      <input
                        type="range"
                        min="16"
                        max="48"
                        step="2"
                        value={subSettings.fontSize || 24}
                        onChange={(e) => handleUpdateSubSettings({ fontSize: parseInt(e.target.value, 10) })}
                        style={{ flex: 1, accentColor: '#f59e0b', height: '3px' }}
                      />
                      <span style={{ fontSize: '9px', fontWeight: 600, color: '#f59e0b', minWidth: '24px' }}>
                        {subSettings.fontSize || 24}px
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '34px' }}>Offset:</span>
                      <input
                        type="range"
                        min="10"
                        max="100"
                        step="5"
                        value={subSettings.verticalOffset || 55}
                        onChange={(e) => handleUpdateSubSettings({ verticalOffset: parseInt(e.target.value, 10) })}
                        style={{ flex: 1, accentColor: '#f59e0b', height: '3px' }}
                      />
                      <span style={{ fontSize: '9px', fontWeight: 600, color: '#f59e0b', minWidth: '24px' }}>
                        {subSettings.verticalOffset || 55}px
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 6: 🎬 Dynamic Episode Badge */}
              {studioToolTab === 'badge' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '11px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-bright)' }}>Episode Badge Overlay:</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateSubSettings({ enableEpisodeBadge: !subSettings.enableEpisodeBadge })}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: `1px solid ${subSettings.enableEpisodeBadge ? '#f43f5e' : 'var(--border-color)'}`,
                          backgroundColor: subSettings.enableEpisodeBadge ? 'rgba(244, 63, 94, 0.2)' : 'var(--bg-elevated)',
                          color: subSettings.enableEpisodeBadge ? '#f43f5e' : 'var(--text-muted)'
                        }}
                      >
                        {subSettings.enableEpisodeBadge ? '● ON (Active)' : '○ OFF'}
                      </button>
                    </div>

                    {subSettings.enableEpisodeBadge && (
                      <span style={{ fontSize: '9px', color: '#f43f5e', fontWeight: 600 }}>
                        {subSettings.episodeBadgeText || 'ភាគទី'} {subSettings.episodeBadgeStart || 1}
                      </span>
                    )}
                  </div>

                  {subSettings.enableEpisodeBadge && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '35px' }}>Prefix:</span>
                        <input
                          type="text"
                          value={subSettings.episodeBadgeText || 'ភាគទី'}
                          onChange={(e) => handleUpdateSubSettings({ episodeBadgeText: e.target.value })}
                          placeholder="ភាគទី / EP"
                          style={{
                            flex: 1,
                            padding: '2px 6px',
                            fontSize: '10px',
                            borderRadius: '4px',
                            border: '1px solid var(--border-color)',
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-primary)'
                          }}
                        />
                        <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '40px' }}>Start Ep:</span>
                        <input
                          type="number"
                          min="1"
                          value={subSettings.episodeBadgeStart || 1}
                          onChange={(e) => handleUpdateSubSettings({ episodeBadgeStart: parseInt(e.target.value, 10) || 1 })}
                          style={{
                            width: '45px',
                            padding: '2px 4px',
                            fontSize: '10px',
                            borderRadius: '4px',
                            border: '1px solid var(--border-color)',
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-primary)'
                          }}
                        />
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '35px' }}>Style:</span>
                        {[
                          { id: 'modern_pill', label: '💊 Pill' },
                          { id: 'cinema_red', label: '🎬 Red' },
                          { id: 'gold_badge', label: '🏆 Gold' },
                          { id: 'dark_box', label: '⬛ Dark' }
                        ].map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => handleUpdateSubSettings({ episodeBadgeStyle: st.id })}
                            style={{
                              flex: 1,
                              padding: '2px 3px',
                              fontSize: '8px',
                              fontWeight: 600,
                              borderRadius: '4px',
                              cursor: 'pointer',
                              border: `1px solid ${subSettings.episodeBadgeStyle === st.id ? '#f43f5e' : 'var(--border-color)'}`,
                              backgroundColor: subSettings.episodeBadgeStyle === st.id ? 'rgba(244, 63, 94, 0.2)' : 'var(--bg-elevated)',
                              color: subSettings.episodeBadgeStyle === st.id ? '#f43f5e' : 'var(--text-muted)'
                            }}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ fontSize: '9px', color: 'var(--text-muted)', minWidth: '35px' }}>Pos:</span>
                        {[
                          { id: 'top_left', label: '↖ TL' },
                          { id: 'top_right', label: '↗ TR' },
                          { id: 'top_center', label: '⬆ TC' },
                          { id: 'bottom_left', label: '↙ BL' }
                        ].map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleUpdateSubSettings({ episodeBadgePosition: p.id })}
                            style={{
                              flex: 1,
                              padding: '2px 3px',
                              fontSize: '8px',
                              fontWeight: 600,
                              borderRadius: '4px',
                              cursor: 'pointer',
                              border: `1px solid ${subSettings.episodeBadgePosition === p.id ? '#f43f5e' : 'var(--border-color)'}`,
                              backgroundColor: subSettings.episodeBadgePosition === p.id ? 'rgba(244, 63, 94, 0.2)' : 'var(--bg-elevated)',
                              color: subSettings.episodeBadgePosition === p.id ? '#f43f5e' : 'var(--text-muted)'
                            }}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 7: ⚡ Hardware Acceleration & Cut/Merge/SRT Tools */}
              {studioToolTab === 'tools' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {/* GPU Encoding Engine Toggle */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 6px', borderRadius: '5px', backgroundColor: 'var(--bg-base)', border: '1px solid var(--border-light)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '10px', fontWeight: 600, color: 'var(--text-bright)' }}>Encoding Engine:</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateSubSettings({ useAmfGpu: !subSettings.useAmfGpu })}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '9px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          border: `1px solid ${subSettings.useAmfGpu !== false ? '#10b981' : 'var(--border-color)'}`,
                          backgroundColor: subSettings.useAmfGpu !== false ? 'rgba(16, 185, 129, 0.2)' : 'var(--bg-elevated)',
                          color: subSettings.useAmfGpu !== false ? '#34d399' : 'var(--text-muted)'
                        }}
                      >
                        {subSettings.useAmfGpu !== false ? '⚡ AMD AMF GPU (Ultra-Fast)' : '🖥️ CPU Software (libx264)'}
                      </button>
                    </div>
                    <span style={{ fontSize: '8px', color: 'var(--text-muted)' }}>Hardware Accelerated</span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px' }}>
                    <button
                      onClick={handleExportSRT}
                      disabled={subtitles.length === 0}
                      style={{
                        padding: '5px 2px',
                        fontSize: '10px',
                        fontWeight: 600,
                        borderRadius: '5px',
                        border: '1px solid var(--border-light)',
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        cursor: subtitles.length === 0 ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '2px'
                      }}
                    >
                      <Download size={11} style={{ color: '#06b6d4' }} />
                      <span>Export SRT</span>
                    </button>

                    <label
                      style={{
                        padding: '5px 2px',
                        fontSize: '10px',
                        fontWeight: 600,
                        borderRadius: '5px',
                        border: '1px solid var(--border-light)',
                        backgroundColor: 'var(--bg-elevated)',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '2px'
                      }}
                    >
                      <input
                        type="file"
                        accept=".srt,.vtt,.ass"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            handleSubtitleUpload(e.target.files[0]);
                          }
                        }}
                      />
                      <FileText size={11} style={{ color: '#f59e0b' }} />
                      <span>Import SRT</span>
                    </label>

                    <button
                      onClick={() => {
                        setExportType('merge');
                        setExportModalOpen(true);
                      }}
                      style={{
                        padding: '5px 2px',
                        fontSize: '10px',
                        fontWeight: 600,
                        borderRadius: '5px',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        backgroundColor: 'rgba(56, 189, 248, 0.08)',
                        color: '#38bdf8',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '2px'
                      }}
                    >
                      <Layers size={11} style={{ color: '#38bdf8' }} />
                      <span>Merge</span>
                    </button>

                    <button
                      onClick={() => {
                        setExportType('split');
                        setExportModalOpen(true);
                      }}
                      style={{
                        padding: '5px 2px',
                        fontSize: '10px',
                        fontWeight: 600,
                        borderRadius: '5px',
                        border: '1px solid rgba(168, 85, 247, 0.35)',
                        backgroundColor: 'rgba(168, 85, 247, 0.08)',
                        color: '#c084fc',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '2px'
                      }}
                    >
                      <Scissors size={11} style={{ color: '#c084fc' }} />
                      <span>Split</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Actions: One-Click Zero-Popup Render & Clear All Data */}
            <div style={{ marginTop: 'auto', paddingTop: '6px', display: 'flex', flexDirection: 'column', gap: '6px', flexShrink: 0 }}>
              {/* Notification Banner */}
              {renderToast && (
                <div
                  style={{
                    padding: '6px 8px',
                    borderRadius: '6px',
                    fontSize: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    backgroundColor:
                      renderToast.type === 'success'
                        ? 'rgba(16, 185, 129, 0.2)'
                        : renderToast.type === 'error'
                          ? 'rgba(239, 68, 68, 0.2)'
                          : 'rgba(59, 130, 246, 0.2)',
                    color:
                      renderToast.type === 'success'
                        ? '#34d399'
                        : renderToast.type === 'error'
                          ? '#f87171'
                          : '#60a5fa',
                    border: `1px solid ${renderToast.type === 'success'
                        ? 'rgba(16, 185, 129, 0.4)'
                        : renderToast.type === 'error'
                          ? 'rgba(239, 68, 68, 0.4)'
                          : 'rgba(59, 130, 246, 0.4)'
                      }`
                  }}
                >
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {renderToast.message}
                  </span>
                </div>
              )}

              {/* ONE-CLICK ZERO-POPUP RENDER BUTTON WITH DROPDOWN */}
              <div ref={panelRenderDropdownRef} style={{ position: 'relative', width: '100%' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'stretch',
                    width: '100%',
                    borderRadius: '6px',
                    overflow: 'hidden',
                    background: (isRendering || isBatchRendering)
                      ? '#1e3a8a'
                      : lastRenderedVideo
                        ? 'linear-gradient(135deg, #059669 0%, #10b981 100%)'
                        : 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                    boxShadow: (isRendering || isBatchRendering) ? 'none' : '0 2px 8px rgba(239, 68, 68, 0.3)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {/* Main Action Button */}
                  <button
                    onClick={() => handleOneClickRender()}
                    disabled={isRendering || isBatchRendering || !videoUrl || subtitles.length === 0}
                    style={{
                      position: 'relative',
                      overflow: 'hidden',
                      flex: 1,
                      padding: '6px 10px',
                      border: 'none',
                      background: 'transparent',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: isRendering || isBatchRendering || !videoUrl || subtitles.length === 0 ? 'not-allowed' : 'pointer',
                      opacity: !videoUrl || subtitles.length === 0 ? 0.5 : 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      color: '#ffffff'
                    }}
                    title="One-Click Render Video directly with GPU encoding"
                  >
                    {/* Live percentage fill bar overlay */}
                    {isRendering && (
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          top: 0,
                          bottom: 0,
                          width: `${renderProgress}%`,
                          backgroundColor: 'rgba(59, 130, 246, 0.75)',
                          transition: 'width 0.3s ease',
                          zIndex: 0
                        }}
                      />
                    )}
                    <div style={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', gap: '5px' }}>
                      {isBatchRendering ? (
                        <>
                          <RefreshCw size={12} className="animate-spin" />
                          <span>Batch Rendering Queue...</span>
                        </>
                      ) : isRendering ? (
                        <>
                          <RefreshCw size={12} className="animate-spin" />
                          <span>Rendering AMF GPU ({renderProgress}%)...</span>
                        </>
                      ) : lastRenderedVideo ? (
                        <>
                          <CheckCircle2 size={13} />
                          <span>Render Again (One-Click)</span>
                        </>
                      ) : (
                        <>
                          <Flame size={13} />
                          <span>One-Click Render Video</span>
                        </>
                      )}
                    </div>
                  </button>

                  {/* Dropdown Toggle Caret */}
                  <button
                    type="button"
                    onClick={() => setPanelRenderDropdownOpen((prev) => !prev)}
                    disabled={isRendering || isBatchRendering || !videoUrl}
                    style={{
                      padding: '0 8px',
                      background: 'rgba(0, 0, 0, 0.2)',
                      border: 'none',
                      borderLeft: '1px solid rgba(255, 255, 255, 0.2)',
                      color: !videoUrl ? 'var(--text-muted)' : '#ffffff',
                      cursor: isRendering || isBatchRendering || !videoUrl ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'background 0.15s'
                    }}
                    title="Render Options (Single Video, Batch Queue, Combine All)"
                  >
                    <ChevronDown size={12} />
                  </button>
                </div>

                {/* Dropdown Menu Popup (Opens upwards) */}
                {panelRenderDropdownOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 'calc(100% + 6px)',
                      left: 0,
                      right: 0,
                      minWidth: '280px',
                      backgroundColor: 'var(--bg-panel, #1e222b)',
                      border: '1px solid var(--border-color, #2d3343)',
                      borderRadius: '8px',
                      padding: '6px',
                      boxShadow: '0 12px 30px rgba(0, 0, 0, 0.7), 0 0 1px rgba(255, 255, 255, 0.15)',
                      zIndex: 99999,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px',
                      backdropFilter: 'blur(10px)'
                    }}
                  >
                    {/* Option 1: Render video only */}
                    <button
                      type="button"
                      onClick={() => {
                        setPanelRenderDropdownOpen(false);
                        handleOneClickRender();
                      }}
                      disabled={!videoUrl || isRendering || isBatchRendering}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        padding: '7px 9px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: 'transparent',
                        color: '#f1f5f9',
                        textAlign: 'left',
                        cursor: !videoUrl || isRendering || isBatchRendering ? 'not-allowed' : 'pointer',
                        opacity: !videoUrl ? 0.5 : 1,
                        transition: 'background 0.15s'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.15)')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <div style={{ color: '#f87171', marginTop: '1px' }}>⚡</div>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#f87171' }}>
                          Render video only (ភាគនេះប៉ុណ្ណោះ)
                        </div>
                        <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                          Render តែវីដេអូដែលកំពុងបើកលើផ្ទាំងកែសម្រួល
                        </div>
                      </div>
                    </button>

                    {/* Option 2: Render all queue */}
                    <button
                      type="button"
                      onClick={() => {
                        setPanelRenderDropdownOpen(false);
                        handleBatchRenderVideos();
                      }}
                      disabled={videoQueue.length === 0 || isRendering || isBatchRendering}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        padding: '7px 9px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: 'transparent',
                        color: '#f1f5f9',
                        textAlign: 'left',
                        cursor: videoQueue.length === 0 || isRendering || isBatchRendering ? 'not-allowed' : 'pointer',
                        opacity: videoQueue.length === 0 ? 0.5 : 1,
                        transition: 'background 0.15s'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(16, 185, 129, 0.15)')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <div style={{ color: '#34d399', marginTop: '1px' }}>🚀</div>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#34d399' }}>
                          Render all queue ({videoQueue.length} ភាគទាំងអស់)
                        </div>
                        <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                          Render គ្រប់ភាគទាំងអស់ក្នុង Queue ជា File ដាច់ដោយឡែក
                        </div>
                      </div>
                    </button>

                    {/* Option 3: Render video and combine all video */}
                    <button
                      type="button"
                      onClick={() => {
                        setPanelRenderDropdownOpen(false);
                        handleBatchRenderVideos(null, { combine_into_one: true, batch_output_mode: 'combine' });
                      }}
                      disabled={videoQueue.length === 0 || isRendering || isBatchRendering}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '8px',
                        padding: '7px 9px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: 'transparent',
                        color: '#f1f5f9',
                        textAlign: 'left',
                        cursor: videoQueue.length === 0 || isRendering || isBatchRendering ? 'not-allowed' : 'pointer',
                        opacity: videoQueue.length === 0 ? 0.5 : 1,
                        transition: 'background 0.15s'
                      }}
                      onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(139, 92, 246, 0.15)')}
                      onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                    >
                      <div style={{ color: '#a78bfa', marginTop: '1px' }}>🎞️</div>
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 700, color: '#c4b5fd' }}>
                          Render video and combine all video
                        </div>
                        <div style={{ fontSize: '10px', color: '#94a3b8' }}>
                          Render គ្រប់ភាគទាំងអស់ និងផ្គុំបញ្ចូលគ្នាជា ១ រឿងពេញ (Full Movie)
                        </div>
                      </div>
                    </button>

                    <div style={{ height: '1px', backgroundColor: 'var(--border-color, #2d3343)', margin: '2px 0' }} />

                    {/* Option 4: Open Full Export Studio */}
                    <button
                      type="button"
                      onClick={() => {
                        setPanelRenderDropdownOpen(false);
                        setShowExportModal(true);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 9px',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: 'transparent',
                        color: '#94a3b8',
                        textAlign: 'left',
                        cursor: 'pointer',
                        fontSize: '11px',
                        fontWeight: 600,
                        transition: 'background 0.15s, color 0.15s'
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.05)';
                        e.currentTarget.style.color = '#f1f5f9';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.color = '#94a3b8';
                      }}
                    >
                      <Download size={12} />
                      <span>Export Studio (ជម្រើសកម្រិតខ្ពស់ / Resolution / Watermark)</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Quick Actions after Render: Save to PC (Choose Location) & Open Folder */}
              {lastRenderedVideo && (
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    onClick={() => handleSaveRenderedVideo(lastRenderedVideo)}
                    style={{
                      flex: 1,
                      padding: '6px 8px',
                      backgroundColor: 'rgba(16, 185, 129, 0.15)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      borderRadius: '6px',
                      color: '#34d399',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '4px'
                    }}
                    title="Choose location on your computer to save the rendered video"
                  >
                    <Download size={12} /> Save to PC 💾
                  </button>
                  <button
                    onClick={handleOpenExportsFolder}
                    style={{
                      padding: '6px 8px',
                      backgroundColor: '#1f2937',
                      border: '1px solid #374151',
                      borderRadius: '6px',
                      color: '#cbd5e1',
                      fontSize: '11px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                    title="Open Exports Folder in Windows Explorer"
                  >
                    <FolderCheck size={12} /> Folder 📂
                  </button>
                </div>
              )}

              {/* Clear Workspace Data (Single deduplicated button) */}
              <button
                onClick={handleClearAllData}
                style={{
                  width: '100%',
                  padding: '5px 8px',
                  backgroundColor: 'transparent',
                  border: '1px solid var(--border-light)',
                  borderRadius: '6px',
                  color: '#f87171',
                  fontSize: '10px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '4px',
                  transition: 'background-color 0.15s ease'
                }}
                title="Clear all subtitles and workspace data"
              >
                <Trash2 size={11} /> Clear Workspace
              </button>
            </div>
          </div>
        </div>

        {/* Draggable Divider to Resize Video Column */}
        <div
          onMouseDown={handleDividerMouseDown}
          style={{
            width: '6px',
            cursor: 'col-resize',
            backgroundColor: isDraggingDivider ? 'var(--accent-primary)' : 'transparent',
            borderLeft: '1px solid var(--border-color)',
            transition: 'background-color 0.15s ease',
            userSelect: 'none',
            flexShrink: 0
          }}
          title="Drag to resize video player"
        />

        {/* Right Side: Subtitle Data Table (Clean Slate Ready) */}
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, height: '100%' }}>
          <SubtitleDataTable
            subtitles={subtitles}
            selectedIds={selectedIds}
            onSelectIds={setSelectedIds}
            onUpdateSubtitle={handleUpdateSubtitle}
            onSetAllVoices={handleSetAllVoices}
            currentTime={currentTime}
            onSeekTime={setCurrentTime}
            onPlayAudioItem={handlePlayAudioItem}
            playingAudioId={playingAudioId}
            onTranslateClick={(mode) => handleStartTranslate({ provider: 'google_free', mode })}
            onOpenTranslateModal={() => {
              setAiModalMode('translate');
              setAiModalOpen(true);
            }}
            isTranslating={isTranslating}
            onDubFitClick={handleDubFitPolish}
            isDubFitting={isDubFitting}
            castMembers={castMembers}
            onOpenCastModal={() => setIsCastModalOpen(true)}
            onAutoSpeedFit={handleAutoSpeedFit}
            isSpeedFitting={isSpeedFitting}
            onGenerateAudioClick={(mode, engine) => handleGenerateSelectedAudio(mode, engine)}
            isGeneratingAudio={isGeneratingAudio}
            ttsEngine={ttsEngine}
            onTtsEngineChange={setTtsEngine}
            onSubtitleUpload={handleSubtitleUpload}
            onOpenWhisperModal={() => {
              setAiModalMode('whisper');
              setAiModalOpen(true);
            }}
            hasVideoLoaded={Boolean(videoUrl)}
            onAutoFixOverlaps={handleAutoFixAudioOverlaps}
            onResetAudioAlignment={handleResetAudioAlignment}
            onMergeSelected={handleMergeSelectedSubtitles}
            onAutoMergeSameSpeaker={handleAutoMergeBySpeaker}
          />
        </div>
      </div>

      {/* Bottom Area: Timeline Editor */}
      <TimelineEditor
        subtitles={subtitles}
        selectedIds={selectedIds}
        onSelectIds={setSelectedIds}
        currentTime={currentTime}
        onSeekTime={handleTimelineSeek}
        totalDuration={videoDuration}
        isPlaying={isPlaying}
        onTranscribeClick={() => {
          setAiModalMode('whisper');
          setAiModalOpen(true);
        }}
        onUpdateSubtitle={handleUpdateSubtitle}
        onClearTrack={handleClearTrack}
        onPlayAudioItem={handlePlayAudioItem}
        playingAudioId={playingAudioId}
        isTranscribing={isTranscribing}
        onRemoveVocalsClick={handleRemoveVocals}
        isRemovingVocals={isRemovingVocals}
        hasCleanBgm={Boolean(cleanBgmUrl)}
        cleanBgmFilename={cleanBgmFilename}
        cleanBgmTitle={cleanBgmTitle}
        onUploadCustomBgm={handleUploadCustomBgm}
        onRemoveBgm={handleRemoveBgm}
        isUploadingBgm={isUploadingBgm}
        onToggleCleanBgm={handleToggleCleanBgm}
        cleanBgmEnabled={cleanBgmEnabled}
        bgmVolume={cleanBgmVolume}
        onBgmVolumeChange={handleCleanBgmVolumeChange}
        hasVideoLoaded={Boolean(videoUrl)}
        onAutoFixOverlaps={handleAutoFixAudioOverlaps}
        onResetAudioAlignment={handleResetAudioAlignment}
        castMembers={castMembers}
        onOpenCastModal={() => setIsCastModalOpen(true)}
        onAutoSpeedFit={handleAutoSpeedFit}
        isSpeedFitting={isSpeedFitting}
        onTranscribeRange={handleTranscribeTimelineRange}
        onAddSubtitleAtRange={handleAddSubtitleAtRange}
        onOpenAudioMixer={() => setAudioMixerModalOpen(true)}
        onOpenHardsubOcr={handleOpenHardsubOcr}
        subSettings={subSettings}
        onUpdateSubSettings={handleUpdateSubSettings}
      />

      {/* Very Bottom Status Bar */}
      <div
        style={{
          height: '24px',
          backgroundColor: '#020617',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 12px',
          fontSize: '11px',
          color: 'var(--text-muted)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <span style={{ color: '#10b981', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <img src="/logo.png" alt="MK" style={{ width: '13px', height: '13px', borderRadius: '50%' }} />
            MK Movie Ready
          </span>
          <span
            style={{
              color: isOnline ? '#10b981' : '#f59e0b',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              fontWeight: 500
            }}
            title={isOnline ? 'Online: All features (including Edge-TTS & Translation) ready' : 'Offline: Video editing, Whisper STT, and Video Rendering work 100% locally'}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: isOnline ? '#10b981' : '#f59e0b'
              }}
            />
            {isOnline ? 'Online' : 'Offline Mode'}
          </span>
          <span>Project: {videoFilename || 'Untitled Project'}</span>
          <span style={{ color: storageUsage.total_mb > 0 ? '#38bdf8' : 'var(--text-muted)' }}>
            • Temp Storage: {storageUsage.total_mb} MB
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
            💡 <kbd style={{ padding: '1px 4px', background: 'var(--bg-elevated)', borderRadius: '3px', border: '1px solid var(--border-color)', fontSize: '10px' }}>Space</kbd> Play/Pause &nbsp;•&nbsp;
            <kbd style={{ padding: '1px 4px', background: 'var(--bg-elevated)', borderRadius: '3px', border: '1px solid var(--border-color)', fontSize: '10px' }}>Tab</kbd> Next &nbsp;•&nbsp;
            <kbd style={{ padding: '1px 4px', background: 'var(--bg-elevated)', borderRadius: '3px', border: '1px solid var(--border-color)', fontSize: '10px' }}>,</kbd> / <kbd style={{ padding: '1px 4px', background: 'var(--bg-elevated)', borderRadius: '3px', border: '1px solid var(--border-color)', fontSize: '10px' }}>.</kbd> Frame Step
          </span>
        </div>
      </div>
      </div>



      {/* Modals */}
      <AIModal
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        mode={aiModalMode}
        videoLoaded={!!videoUrl}
        videoDisplayName={videoFilename}
        onUploadVideo={handleVideoUpload}
        onStartWhisper={handleStartWhisper}
        onStartTranslate={handleStartTranslate}
        isProcessing={isTranscribing || isTranslating || isProcessing}
      />

      <ExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        type={exportType}
        videoUrl={videoUrl || (videoQueue.find((v) => v.id === activeVideoId)?.url) || (videoQueue[0]?.url) || (videoServerFilename ? `/api/video/${videoServerFilename}` : null)}
        currentTime={currentTime}
        onExportSubs={handleExportSRT}
        onRenderBurn={handleOneClickRender}
        onSaveRenderedVideo={handleSaveRenderedVideo}
        isProcessing={isRendering || isProcessing}
        downloadResult={burnResult}
        subtitles={subtitles}
        queue={videoQueue}
        onBatchRender={handleBatchRenderVideos}
        isBatchRendering={isBatchRendering}
        subSettings={subSettings}
        onUpdateSubSettings={handleUpdateSubSettings}
        onResetRenderResult={() => setBurnResult(null)}
      />

      <SettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        currentTheme={currentTheme}
        onSelectTheme={(themeId) => setCurrentTheme(themeId)}
        currentAccent={currentAccent}
        onSelectAccent={(accentId) => setCurrentAccent(accentId)}
        storageUsage={storageUsage}
        onPurgeStorage={handlePurgeStorage}
      />

      <ShortcutsModal
        isOpen={shortcutsModalOpen}
        onClose={() => setShortcutsModalOpen(false)}
      />

      <CastManagerModal
        isOpen={isCastModalOpen}
        onClose={() => setIsCastModalOpen(false)}
        castMembers={castMembers}
        onSaveCast={handleSaveCast}
        subtitles={subtitles}
        selectedIds={selectedIds}
        onAssignCastToItems={handleAssignCastToItems}
      />

      <AudioMixerModal
        isOpen={audioMixerModalOpen}
        onClose={() => setAudioMixerModalOpen(false)}
        subSettings={subSettings}
        onUpdateSubSettings={handleUpdateSubSettings}
        hasCleanBgm={Boolean(cleanBgmUrl)}
        cleanBgmTitle={cleanBgmTitle}
        onTriggerUvr={handleRemoveVocals}
        isRemovingVocals={isRemovingVocals}
        subtitles={subtitles}
        isPlaying={isPlaying}
      />

      <HardsubOcrModal
        isOpen={hardsubOcrModalOpen}
        onClose={() => {
          setHardsubOcrModalOpen(false);
          setOcrTargetRange(null);
        }}
        videoFilename={
          videoServerFilename ||
          videoFilename ||
          videoQueue.find((v) => v.id === activeVideoId)?.serverFilename ||
          videoQueue.find((v) => v.id === activeVideoId)?.filePath ||
          videoQueue.find((v) => v.id === activeVideoId)?.name ||
          ''
        }
        videoUrl={videoUrl}
        currentTime={currentTime}
        videoDuration={videoDuration}
        timelineRange={ocrTargetRange}
        onApplySubtitles={handleApplyOcrSubtitles}
        geminiApiKey={typeof window !== 'undefined' ? (localStorage.getItem('mk_gemini_api_key') || '') : ''}
      />
    </div>
  );
}
