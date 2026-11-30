import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ScanText,
  Play,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Eye,
  Sliders,
  Languages,
  Clock,
  Layers,
  Search,
  Check,
  ChevronRight,
  Flame,
  ArrowRight
} from 'lucide-react';
import { formatTime } from '../utils/time_formatter';

export default function HardsubOcrModal({
  isOpen,
  onClose,
  videoFilename,
  videoUrl,
  currentTime = 0,
  videoDuration = 0,
  timelineRange = null,
  onApplySubtitles,
  geminiApiKey = ''
}) {
  // ROI Bounding Box (% of video dimensions)
  const [roi, setRoi] = useState({
    x: 5,
    y: 75,
    width: 90,
    height: 20
  });

  // Range options: 'full' or 'range'
  const [rangeMode, setRangeMode] = useState(() => (timelineRange?.start !== undefined ? 'range' : 'full'));
  const [customStart, setCustomStart] = useState(() => (timelineRange?.start !== undefined ? timelineRange.start : 0));
  const [customEnd, setCustomEnd] = useState(() => (timelineRange?.end !== undefined ? timelineRange.end : (videoDuration || 0)));

  // Scan config
  const [sampleFps, setSampleFps] = useState(2.0);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.42);
  const [autoTranslate, setAutoTranslate] = useState(true);
  const [translateProvider, setTranslateProvider] = useState(() => (geminiApiKey ? 'gemini' : 'google_free'));

  // Live frame test state
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewResult, setPreviewResult] = useState(null);
  const [previewError, setPreviewError] = useState(null);

  // Full scan job state
  const [jobId, setJobId] = useState(null);
  const [jobStatus, setJobStatus] = useState('idle'); // 'idle' | 'scanning' | 'translating' | 'completed' | 'failed' | 'cancelled'
  const [jobProgress, setJobProgress] = useState(0);
  const [processedSeconds, setProcessedSeconds] = useState(0);
  const [totalSeconds, setTotalSeconds] = useState(0);
  const [subtitlesFound, setSubtitlesFound] = useState(0);
  const [extractedSubtitles, setExtractedSubtitles] = useState([]);
  const [jobError, setJobError] = useState(null);

  const pollIntervalRef = useRef(null);

  // Sync range if timelineRange changes
  useEffect(() => {
    if (timelineRange?.start !== undefined && timelineRange?.end !== undefined) {
      setCustomStart(timelineRange.start);
      setCustomEnd(timelineRange.end);
      setRangeMode('range');
    } else if (videoDuration > 0 && customEnd === 0) {
      setCustomEnd(videoDuration);
    }
  }, [timelineRange, videoDuration]);

  // Clean up polling on unmount
  useEffect(() => {
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
  }, []);

  if (!isOpen) return null;

  // Preset ROI templates
  const applyPresetRoi = (preset) => {
    switch (preset) {
      case 'bottom_sub':
        setRoi({ x: 5, y: 74, width: 90, height: 22 });
        break;
      case 'bottom_tight':
        setRoi({ x: 10, y: 78, width: 80, height: 17 });
        break;
      case 'lower_half':
        setRoi({ x: 5, y: 50, width: 90, height: 46 });
        break;
      case 'top_header':
        setRoi({ x: 5, y: 4, width: 90, height: 22 });
        break;
      case 'center_screen':
        setRoi({ x: 10, y: 38, width: 80, height: 24 });
        break;
      default:
        break;
    }
    setPreviewResult(null);
  };

  // Test single frame at current video time
  const handleTestFrame = async () => {
    if (!videoFilename) {
      setPreviewError('សូមជ្រើសរើសវីដេអូជាមុនសិន');
      return;
    }
    setPreviewLoading(true);
    setPreviewError(null);
    setPreviewResult(null);

    try {
      const resp = await fetch('/api/video/ocr-preview-frame', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_filename: videoFilename,
          current_time: currentTime,
          roi: roi
        })
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.detail || 'បរាជ័យក្នុងការចាប់ទាញ Frame វីដេអូ');
      }

      const data = await resp.json();
      setPreviewResult(data);
    } catch (e) {
      setPreviewError(e.message);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Start full hardsub extraction
  const handleStartExtraction = async () => {
    if (!videoFilename) return;

    setJobStatus('scanning');
    setJobProgress(0);
    setSubtitlesFound(0);
    setExtractedSubtitles([]);
    setJobError(null);

    const scanStart = rangeMode === 'range' ? customStart : 0.0;
    const scanEnd = rangeMode === 'range' ? customEnd : (videoDuration || null);

    try {
      const resp = await fetch('/api/video/ocr-hardsub', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          video_filename: videoFilename,
          roi: roi,
          start_time: scanStart,
          end_time: scanEnd,
          sample_fps: sampleFps,
          confidence_threshold: confidenceThreshold,
          min_duration: 0.5,
          auto_translate_to_khmer: autoTranslate,
          translation_provider: translateProvider,
          gemini_api_key: geminiApiKey || null
        })
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.detail || 'មិនអាចចាប់ផ្តើមដំណើរការ OCR បានទេ');
      }

      const data = await resp.json();
      const currentJobId = data.job_id;
      setJobId(currentJobId);

      // Start polling
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = setInterval(async () => {
        try {
          const pollResp = await fetch(`/api/video/ocr-progress/${currentJobId}`);
          if (!pollResp.ok) return;
          const statusData = await pollResp.json();

          setJobStatus(statusData.status);
          setJobProgress(statusData.progress || 0);
          setProcessedSeconds(statusData.processed_seconds || 0);
          setTotalSeconds(statusData.total_seconds || 0);
          setSubtitlesFound(statusData.subtitles_found || 0);

          if (statusData.status === 'completed') {
            clearInterval(pollIntervalRef.current);
            setExtractedSubtitles(statusData.subtitles || []);
          } else if (statusData.status === 'failed') {
            clearInterval(pollIntervalRef.current);
            setJobError(statusData.error || 'ដំណើរការ OCR មានបញ្ហា');
          } else if (statusData.status === 'cancelled') {
            clearInterval(pollIntervalRef.current);
          }
        } catch (pollErr) {
          console.error('Polling error:', pollErr);
        }
      }, 700);
    } catch (e) {
      setJobStatus('failed');
      setJobError(e.message);
    }
  };

  // Cancel running job
  const handleCancelJob = async () => {
    if (!jobId) return;
    try {
      await fetch(`/api/video/ocr-cancel/${jobId}`, { method: 'POST' });
      setJobStatus('cancelled');
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    } catch (e) {
      console.error('Cancel error:', e);
    }
  };

  // Apply extracted subtitles to timeline
  const handleApply = () => {
    if (!extractedSubtitles || extractedSubtitles.length === 0) return;
    if (onApplySubtitles) {
      onApplySubtitles(extractedSubtitles);
    }
    onClose();
  };

  const isScanning = jobStatus === 'scanning' || jobStatus === 'translating' || jobStatus === 'pending';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(5px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: 'var(--bg-panel, #1e222b)',
          border: '1px solid var(--border-color, #2d3343)',
          borderRadius: '12px',
          width: '100%',
          maxWidth: '860px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.6)',
          overflow: 'hidden',
          color: 'var(--text-primary, #f1f5f9)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid var(--border-color, #2d3343)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(90deg, rgba(59, 130, 246, 0.15) 0%, rgba(139, 92, 246, 0.1) 100%)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                backgroundColor: 'rgba(59, 130, 246, 0.2)',
                border: '1px solid rgba(59, 130, 246, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#60a5fa'
              }}
            >
              <ScanText size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, letterSpacing: '0.3px' }}>
                Video OCR: Hardsub Text Extractor (ស្រង់អក្សរពីរូបភាពវីដេអូ)
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '11px', color: 'var(--text-muted, #94a3b8)' }}>
                អានអក្សរដែលជាប់លើរូបភាពវីដេអូ (ចិន, អង់គ្លេស, ថៃ...) រួចបម្លែងជា Subtitle & បកប្រែជាភាសាខ្មែរស្វ័យប្រវត្តិ
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isScanning}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted, #94a3b8)',
              cursor: isScanning ? 'not-allowed' : 'pointer',
              padding: '6px',
              borderRadius: '6px'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div
          style={{
            padding: '20px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px'
          }}
        >
          {/* Main Grid: 2 Columns */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', gap: '16px' }}>
            {/* Left Column: Subtitle Bounding Box (ROI) & Test Preview */}
            <div
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.25)',
                border: '1px solid var(--border-color, #2d3343)',
                borderRadius: '8px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sliders size={14} color="#60a5fa" /> តំបន់ Subtitle (ROI Bounding Box)
                </span>
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Frame: {formatTime(currentTime)}
                </span>
              </div>

              {/* Quick Presets */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => applyPresetRoi('bottom_sub')}
                  style={{
                    fontSize: '11px',
                    padding: '4px 8px',
                    borderRadius: '4px',
                    backgroundColor: 'rgba(59, 130, 246, 0.15)',
                    border: '1px solid rgba(59, 130, 246, 0.3)',
                    color: '#93c5fd',
                    cursor: 'pointer'
                  }}
                >
                  📍 បាតក្រោមស្តង់ដារ (74%-96%)
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetRoi('bottom_tight')}
                  style={{
                    fontSize: '11px',
                    padding: '4px 8px',
                    borderRadius: '4px',
                    backgroundColor: 'var(--bg-hover, rgba(255,255,255,0.05))',
                    border: '1px solid var(--border-color, #333)',
                    color: 'var(--text-secondary, #ccc)',
                    cursor: 'pointer'
                  }}
                >
                  📍 បាតក្រោមតូច (78%-95%)
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetRoi('lower_half')}
                  style={{
                    fontSize: '11px',
                    padding: '4px 8px',
                    borderRadius: '4px',
                    backgroundColor: 'var(--bg-hover, rgba(255,255,255,0.05))',
                    border: '1px solid var(--border-color, #333)',
                    color: 'var(--text-secondary, #ccc)',
                    cursor: 'pointer'
                  }}
                >
                  📍 ពាក់កណ្តាលក្រោម (50%-96%)
                </button>
                <button
                  type="button"
                  onClick={() => applyPresetRoi('top_header')}
                  style={{
                    fontSize: '11px',
                    padding: '4px 8px',
                    borderRadius: '4px',
                    backgroundColor: 'var(--bg-hover, rgba(255,255,255,0.05))',
                    border: '1px solid var(--border-color, #333)',
                    color: 'var(--text-secondary, #ccc)',
                    cursor: 'pointer'
                  }}
                >
                  📍 ខាងលើ (4%-26%)
                </button>
              </div>

              {/* ROI Sliders */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8' }}>
                    <span>គម្លាតពីលើ (Top Y)</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>{roi.y}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="90"
                    step="1"
                    value={roi.y}
                    onChange={(e) => setRoi((prev) => ({ ...prev, y: parseFloat(e.target.value) }))}
                    style={{ width: '100%', accentColor: '#3b82f6', height: '4px' }}
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8' }}>
                    <span>កម្ពស់តំបន់ (Height)</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>{roi.height}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="50"
                    step="1"
                    value={roi.height}
                    onChange={(e) => setRoi((prev) => ({ ...prev, height: parseFloat(e.target.value) }))}
                    style={{ width: '100%', accentColor: '#3b82f6', height: '4px' }}
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8' }}>
                    <span>គម្លាតឆ្វេង (Left X)</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>{roi.x}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="50"
                    step="1"
                    value={roi.x}
                    onChange={(e) => setRoi((prev) => ({ ...prev, x: parseFloat(e.target.value) }))}
                    style={{ width: '100%', accentColor: '#3b82f6', height: '4px' }}
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8' }}>
                    <span>ទទឹង (Width)</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>{roi.width}%</span>
                  </div>
                  <input
                    type="range"
                    min="20"
                    max="100"
                    step="1"
                    value={roi.width}
                    onChange={(e) => setRoi((prev) => ({ ...prev, width: parseFloat(e.target.value) }))}
                    style={{ width: '100%', accentColor: '#3b82f6', height: '4px' }}
                  />
                </div>
              </div>

              {/* Test Button & Live Frame Preview */}
              <div style={{ marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleTestFrame}
                  disabled={previewLoading || isScanning}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '8px',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(59, 130, 246, 0.2)',
                    border: '1px solid rgba(59, 130, 246, 0.4)',
                    color: '#60a5fa',
                    fontWeight: 600,
                    fontSize: '12px',
                    cursor: previewLoading || isScanning ? 'not-allowed' : 'pointer'
                  }}
                >
                  <Eye size={14} />
                  {previewLoading ? 'កំពុងអាន Frame...' : 'សាកល្បងអាន Frame បច្ចុប្បន្ន (Test ROI)'}
                </button>

                {previewError && (
                  <div style={{ fontSize: '11px', color: '#f87171', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertCircle size={13} /> {previewError}
                  </div>
                )}

                {previewResult && (
                  <div
                    style={{
                      backgroundColor: 'rgba(0, 0, 0, 0.4)',
                      borderRadius: '6px',
                      border: '1px solid rgba(59, 130, 246, 0.3)',
                      padding: '8px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px'
                    }}
                  >
                    {previewResult.preview_image && (
                      <div style={{ textAlign: 'center', backgroundColor: '#000', borderRadius: '4px', overflow: 'hidden' }}>
                        <img
                          src={previewResult.preview_image}
                          alt="Cropped Subtitle Area"
                          style={{ maxHeight: '70px', maxWidth: '100%', objectFit: 'contain' }}
                        />
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px' }}>
                      <span style={{ color: '#94a3b8' }}>អក្សរដែលរកឃើញ (Detected):</span>
                      <span style={{ color: '#34d399', fontWeight: 600 }}>
                        Confidence: {(previewResult.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                    <div
                      style={{
                        padding: '6px 8px',
                        backgroundColor: 'rgba(255, 255, 255, 0.05)',
                        borderRadius: '4px',
                        fontSize: '12px',
                        fontFamily: 'monospace',
                        color: previewResult.text ? '#f8fafc' : '#94a3b8',
                        fontStyle: previewResult.text ? 'normal' : 'italic'
                      }}
                    >
                      {previewResult.text || '(គ្មានអក្សរក្នុងតំបន់នេះនៅវិនាទីនេះទេ — សាកល្បងខិត cursor ទៅកន្លែងមានតួអង្គនិយាយ)'}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Scan Range & Translation Options */}
            <div
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.25)',
                border: '1px solid var(--border-color, #2d3343)',
                borderRadius: '8px',
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <span style={{ fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Clock size={14} color="#a78bfa" /> ជម្រើសស្កេន និងបកប្រែ
              </span>

              {/* Scan Range */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '12px', color: '#cbd5e1', fontWeight: 500 }}>
                  តំបន់ពេលវេលា (Scan Range):
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setRangeMode('full')}
                    style={{
                      flex: 1,
                      padding: '6px 8px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: 600,
                      backgroundColor: rangeMode === 'full' ? 'rgba(59, 130, 246, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                      border: rangeMode === 'full' ? '1px solid #3b82f6' : '1px solid var(--border-color, #333)',
                      color: rangeMode === 'full' ? '#93c5fd' : '#94a3b8',
                      cursor: 'pointer'
                    }}
                  >
                    ពេញមួយវីដេអូ (0:00 - {formatTime(videoDuration)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRangeMode('range')}
                    style={{
                      flex: 1,
                      padding: '6px 8px',
                      borderRadius: '6px',
                      fontSize: '11px',
                      fontWeight: 600,
                      backgroundColor: rangeMode === 'range' ? 'rgba(139, 92, 246, 0.25)' : 'rgba(255, 255, 255, 0.05)',
                      border: rangeMode === 'range' ? '1px solid #8b5cf6' : '1px solid var(--border-color, #333)',
                      color: rangeMode === 'range' ? '#c4b5fd' : '#94a3b8',
                      cursor: 'pointer'
                    }}
                  >
                    ចន្លោះជ្រើសរើស (Selected Range)
                  </button>
                </div>

                {rangeMode === 'range' && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
                    <div>
                      <span style={{ fontSize: '10px', color: '#94a3b8' }}>ចាប់ពី (Start Sec):</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={videoDuration || 9999}
                        value={customStart}
                        onChange={(e) => setCustomStart(parseFloat(e.target.value) || 0)}
                        style={{
                          width: '100%',
                          padding: '4px 6px',
                          borderRadius: '4px',
                          backgroundColor: 'rgba(0,0,0,0.4)',
                          border: '1px solid var(--border-color, #333)',
                          color: '#fff',
                          fontSize: '11px'
                        }}
                      />
                    </div>
                    <div>
                      <span style={{ fontSize: '10px', color: '#94a3b8' }}>រហូតដល់ (End Sec):</span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={videoDuration || 9999}
                        value={customEnd}
                        onChange={(e) => setCustomEnd(parseFloat(e.target.value) || 0)}
                        style={{
                          width: '100%',
                          padding: '4px 6px',
                          borderRadius: '4px',
                          backgroundColor: 'rgba(0,0,0,0.4)',
                          border: '1px solid var(--border-color, #333)',
                          color: '#fff',
                          fontSize: '11px'
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Sample FPS & Precision */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#cbd5e1' }}>
                  <span>ល្បឿនស្កេន (Sampling Rate):</span>
                  <span style={{ fontWeight: 600, color: '#60a5fa' }}>{sampleFps} Frames / Sec</span>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[1.0, 2.0, 3.0].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setSampleFps(rate)}
                      style={{
                        flex: 1,
                        padding: '4px',
                        borderRadius: '4px',
                        fontSize: '10px',
                        backgroundColor: sampleFps === rate ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                        border: sampleFps === rate ? '1px solid #3b82f6' : '1px solid var(--border-color, #333)',
                        color: sampleFps === rate ? '#93c5fd' : '#94a3b8',
                        cursor: 'pointer'
                      }}
                    >
                      {rate === 1.0 ? '1.0 FPS (លឿនបំផុត)' : rate === 2.0 ? '2.0 FPS (ស្តង់ដារ)' : '3.0 FPS (ម៉ត់ល្អ)'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Auto Translate Options */}
              <div
                style={{
                  padding: '10px',
                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                  borderRadius: '6px',
                  border: '1px solid rgba(16, 185, 129, 0.2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px'
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12px' }}>
                  <input
                    type="checkbox"
                    checked={autoTranslate}
                    onChange={(e) => setAutoTranslate(e.target.checked)}
                    style={{ accentColor: '#10b981', width: '15px', height: '15px' }}
                  />
                  <span style={{ fontWeight: 600, color: '#34d399', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Languages size={14} /> បកប្រែជាភាសាខ្មែរស្វ័យប្រវត្តិ (Auto-Translate)
                  </span>
                </label>

                {autoTranslate && (
                  <div style={{ display: 'flex', gap: '6px', paddingLeft: '22px' }}>
                    <button
                      type="button"
                      onClick={() => setTranslateProvider('google_free')}
                      style={{
                        flex: 1,
                        padding: '4px 6px',
                        borderRadius: '4px',
                        fontSize: '10px',
                        backgroundColor: translateProvider === 'google_free' ? 'rgba(16, 185, 129, 0.2)' : 'transparent',
                        border: translateProvider === 'google_free' ? '1px solid #10b981' : '1px solid var(--border-color, #333)',
                        color: translateProvider === 'google_free' ? '#34d399' : '#94a3b8',
                        cursor: 'pointer'
                      }}
                    >
                      🌐 Google Translate (Free)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTranslateProvider('gemini')}
                      style={{
                        flex: 1,
                        padding: '4px 6px',
                        borderRadius: '4px',
                        fontSize: '10px',
                        backgroundColor: translateProvider === 'gemini' ? 'rgba(139, 92, 246, 0.2)' : 'transparent',
                        border: translateProvider === 'gemini' ? '1px solid #8b5cf6' : '1px solid var(--border-color, #333)',
                        color: translateProvider === 'gemini' ? '#c4b5fd' : '#94a3b8',
                        cursor: 'pointer'
                      }}
                    >
                      ✨ Google Gemini Flash AI
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Progress / Status Display when Job is Active or Finished */}
          {(isScanning || jobStatus === 'completed' || jobStatus === 'failed') && (
            <div
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.35)',
                border: `1px solid ${jobStatus === 'completed' ? 'rgba(16, 185, 129, 0.4)' : jobStatus === 'failed' ? 'rgba(239, 68, 68, 0.4)' : 'rgba(59, 130, 246, 0.4)'}`,
                borderRadius: '8px',
                padding: '12px 16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {jobStatus === 'scanning' && <span style={{ color: '#60a5fa' }}>⚡ កំពុងស្កេនអក្សរពីសាច់វីដេអូ (OCR Scanning)...</span>}
                  {jobStatus === 'translating' && <span style={{ color: '#34d399' }}>✨ កំពុងបកប្រែជាភាសាខ្មែរ (Translating to Khmer)...</span>}
                  {jobStatus === 'completed' && <span style={{ color: '#34d399' }}>✅ ស្រង់អក្សរបានជោគជ័យ ១០០%!</span>}
                  {jobStatus === 'failed' && <span style={{ color: '#f87171' }}>❌ បរាជ័យក្នុងការស្កេន: {jobError}</span>}
                </span>

                <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                  រកឃើញ: <strong style={{ color: '#38bdf8' }}>{subtitlesFound}</strong> ឃ្លា Subtitle
                </span>
              </div>

              {/* Progress Bar */}
              <div
                style={{
                  height: '8px',
                  borderRadius: '4px',
                  backgroundColor: 'rgba(255, 255, 255, 0.1)',
                  overflow: 'hidden',
                  position: 'relative'
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${jobProgress}%`,
                    backgroundColor: jobStatus === 'completed' ? '#10b981' : '#3b82f6',
                    borderRadius: '4px',
                    transition: 'width 0.3s ease'
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: '#94a3b8' }}>
                <span>
                  {jobStatus === 'scanning' ? `ដំណើរការបាន ${processedSeconds}s / ${totalSeconds}s` : `${jobProgress}%`}
                </span>
                {isScanning && (
                  <button
                    type="button"
                    onClick={handleCancelJob}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#f87171',
                      cursor: 'pointer',
                      fontSize: '11px',
                      fontWeight: 600
                    }}
                  >
                    បោះបង់ (Cancel)
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Results Preview List (when finished) */}
          {jobStatus === 'completed' && extractedSubtitles.length > 0 && (
            <div
              style={{
                maxHeight: '180px',
                overflowY: 'auto',
                backgroundColor: 'rgba(0, 0, 0, 0.3)',
                borderRadius: '6px',
                border: '1px solid var(--border-color, #333)',
                padding: '8px',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px'
              }}
            >
              {extractedSubtitles.map((sub, idx) => (
                <div
                  key={sub.id || idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '4px 6px',
                    borderRadius: '4px',
                    backgroundColor: 'rgba(255, 255, 255, 0.03)',
                    fontSize: '11px'
                  }}
                >
                  <span style={{ color: '#94a3b8', minWidth: '70px', fontFamily: 'monospace' }}>
                    {formatTime(sub.start_time)} - {formatTime(sub.end_time)}
                  </span>
                  <span style={{ color: '#e2e8f0', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {sub.text}
                  </span>
                  {sub.translated_text && (
                    <span style={{ color: '#34d399', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }}>
                      👉 {sub.translated_text}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid var(--border-color, #2d3343)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: 'rgba(0, 0, 0, 0.2)'
          }}
        >
          <div style={{ fontSize: '11px', color: '#94a3b8' }}>
            💡 ប្រើ RapidOCR ONNX AI — ដំណើរការលឿន 100% Offline មិនចាំបាច់មាន Internet សម្រាប់ OCR ឡើយ
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={isScanning}
              className="btn-secondary"
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: '1px solid var(--border-color, #333)',
                backgroundColor: 'transparent',
                color: 'var(--text-secondary, #ccc)',
                cursor: isScanning ? 'not-allowed' : 'pointer',
                fontSize: '12px'
              }}
            >
              បិទ (Close)
            </button>

            {jobStatus === 'completed' && extractedSubtitles.length > 0 ? (
              <button
                type="button"
                onClick={handleApply}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  backgroundColor: '#10b981',
                  border: 'none',
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 12px rgba(16, 185, 129, 0.4)'
                }}
              >
                <CheckCircle2 size={15} /> បញ្ចូលទៅក្នុង Timeline ({extractedSubtitles.length} Subtitles)
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartExtraction}
                disabled={isScanning || !videoFilename}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  backgroundColor: isScanning || !videoFilename ? '#475569' : '#3b82f6',
                  border: 'none',
                  color: '#fff',
                  fontWeight: 600,
                  fontSize: '12px',
                  cursor: isScanning || !videoFilename ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: isScanning || !videoFilename ? 'none' : '0 4px 12px rgba(59, 130, 246, 0.4)'
                }}
              >
                <ScanText size={15} /> {isScanning ? 'កំពុងស្រង់អក្សរ...' : 'ចាប់ផ្តើមស្រង់អក្សរ (Extract Hardsub)'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
