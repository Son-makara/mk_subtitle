import React, { useState, useEffect } from 'react';
import {
  X,
  Volume2,
  VolumeX,
  Sliders,
  Sparkles,
  Music,
  Mic,
  RotateCcw,
  CheckCircle2,
  Layers,
  Radio,
  Activity,
  Flame,
  ShieldAlert
} from 'lucide-react';

export default function AudioMixerModal({
  isOpen,
  onClose,
  subSettings,
  onUpdateSubSettings,
  hasCleanBgm = false,
  cleanBgmTitle = '',
  onTriggerUvr,
  isRemovingVocals = false,
  subtitles = [],
  isPlaying = false
}) {
  // Local state mirror of subSettings for fluid, snappy fader dragging
  const [origVol, setOrigVol] = useState(() => (subSettings?.originalAudioVolume !== undefined ? subSettings.originalAudioVolume : 1.0));
  const [origMute, setOrigMute] = useState(() => Boolean(subSettings?.muteOriginalAudio));
  
  const [bgmVol, setBgmVol] = useState(() => (subSettings?.bgmVolume !== undefined ? subSettings.bgmVolume : 0.35));
  const [bgmMute, setBgmMute] = useState(() => subSettings?.cleanBgmEnabled === false);

  const [dubVol, setDubVol] = useState(() => (subSettings?.dubbingVolume !== undefined ? subSettings.dubbingVolume : 1.0));
  const [dubMute, setDubMute] = useState(() => Boolean(subSettings?.dubbingMuted));

  const [masterVol, setMasterVol] = useState(() => (subSettings?.masterVolume !== undefined ? subSettings.masterVolume : 1.0));
  const [masterMute, setMasterMute] = useState(false);

  const [duckingVol, setDuckingVol] = useState(() => (subSettings?.backgroundDuckingVolume !== undefined ? subSettings.backgroundDuckingVolume : 0.25));
  const [smartDucking, setSmartDucking] = useState(() => (subSettings?.smartDucking !== false));

  // Solo states: 'orig', 'bgm', 'dub', or null
  const [soloTrack, setSoloTrack] = useState(null);

  // Sync from props
  useEffect(() => {
    if (subSettings) {
      if (subSettings.originalAudioVolume !== undefined) setOrigVol(subSettings.originalAudioVolume);
      if (subSettings.muteOriginalAudio !== undefined) setOrigMute(Boolean(subSettings.muteOriginalAudio));
      if (subSettings.bgmVolume !== undefined) setBgmVol(subSettings.bgmVolume);
      if (subSettings.cleanBgmEnabled !== undefined) setBgmMute(!subSettings.cleanBgmEnabled);
      if (subSettings.dubbingVolume !== undefined) setDubVol(subSettings.dubbingVolume);
      if (subSettings.dubbingMuted !== undefined) setDubMute(Boolean(subSettings.dubbingMuted));
      if (subSettings.masterVolume !== undefined) setMasterVol(subSettings.masterVolume);
      if (subSettings.backgroundDuckingVolume !== undefined) setDuckingVol(subSettings.backgroundDuckingVolume);
      if (subSettings.smartDucking !== undefined) setSmartDucking(Boolean(subSettings.smartDucking));
    }
  }, [subSettings, isOpen]);

  // Animated VU levels simulation based on playback and volumes
  const [vuLevels, setVuLevels] = useState({ orig: 0, bgm: 0, dub: 0, master: 0 });

  useEffect(() => {
    let animId;
    if (isPlaying && isOpen) {
      const updateMeters = () => {
        const rand = () => Math.random() * 0.25 + 0.75;
        const oEff = (!origMute && (soloTrack === null || soloTrack === 'orig')) ? origVol * rand() : 0;
        const bEff = (!bgmMute && (soloTrack === null || soloTrack === 'bgm')) ? bgmVol * rand() : 0;
        const dEff = (!dubMute && (soloTrack === null || soloTrack === 'dub')) ? dubVol * rand() : 0;
        const mEff = Math.min(1.0, (oEff * 0.4 + bEff * 0.4 + dEff * 0.6) * (masterMute ? 0 : masterVol));

        setVuLevels({
          orig: Math.min(100, Math.round(oEff * 85)),
          bgm: Math.min(100, Math.round(bEff * 85)),
          dub: Math.min(100, Math.round(dEff * 90)),
          master: Math.min(100, Math.round(mEff * 95))
        });
        animId = requestAnimationFrame(updateMeters);
      };
      animId = requestAnimationFrame(updateMeters);
    } else {
      setVuLevels({ orig: 0, bgm: 0, dub: 0, master: 0 });
    }
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [isPlaying, isOpen, origVol, origMute, bgmVol, bgmMute, dubVol, dubMute, masterVol, masterMute, soloTrack]);

  if (!isOpen) return null;

  const applyChanges = (updates) => {
    if (onUpdateSubSettings) {
      onUpdateSubSettings(updates);
    }
  };

  const toDb = (ratio) => {
    if (ratio <= 0.001) return '-∞ dB';
    const db = 20 * Math.log10(ratio);
    return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`;
  };

  const handleOrigVolChange = (val) => {
    setOrigVol(val);
    applyChanges({ originalAudioVolume: val });
  };

  const handleBgmVolChange = (val) => {
    setBgmVol(val);
    applyChanges({ bgmVolume: val });
  };

  const handleDubVolChange = (val) => {
    setDubVol(val);
    applyChanges({ dubbingVolume: val });
  };

  const handleMasterVolChange = (val) => {
    setMasterVol(val);
    applyChanges({ masterVolume: val });
  };

  const handleDuckingVolChange = (val) => {
    setDuckingVol(val);
    applyChanges({ backgroundDuckingVolume: val });
  };

  const toggleOrigMute = () => {
    const next = !origMute;
    setOrigMute(next);
    applyChanges({ muteOriginalAudio: next });
  };

  const toggleBgmMute = () => {
    const next = !bgmMute;
    setBgmMute(next);
    applyChanges({ cleanBgmEnabled: !next });
  };

  const toggleDubMute = () => {
    const next = !dubMute;
    setDubMute(next);
    applyChanges({ dubbingMuted: next });
  };

  const toggleSolo = (trackKey) => {
    setSoloTrack((prev) => (prev === trackKey ? null : trackKey));
  };

  const resetMixer = () => {
    setOrigVol(1.0);
    setOrigMute(false);
    setBgmVol(0.35);
    setBgmMute(false);
    setDubVol(1.0);
    setDubMute(false);
    setMasterVol(1.0);
    setMasterMute(false);
    setDuckingVol(0.25);
    setSmartDucking(true);
    setSoloTrack(null);
    applyChanges({
      originalAudioVolume: 1.0,
      muteOriginalAudio: false,
      bgmVolume: 0.35,
      cleanBgmEnabled: true,
      dubbingVolume: 1.0,
      dubbingMuted: false,
      masterVolume: 1.0,
      backgroundDuckingVolume: 0.25,
      smartDucking: true
    });
  };

  const applyPreset = (preset) => {
    if (preset === 'movie_dubbing') {
      // Standard movie dubbing: original ducked to 15%, clear loud dubbing, balanced BGM
      setOrigVol(0.8);
      setOrigMute(false);
      setBgmVol(0.3);
      setBgmMute(false);
      setDubVol(1.15);
      setDubMute(false);
      setDuckingVol(0.18);
      applyChanges({
        originalAudioVolume: 0.8,
        muteOriginalAudio: false,
        bgmVolume: 0.3,
        cleanBgmEnabled: true,
        dubbingVolume: 1.15,
        dubbingMuted: false,
        backgroundDuckingVolume: 0.18
      });
    } else if (preset === 'voice_only') {
      // Clean isolated voice over, original muted
      setOrigVol(0.0);
      setOrigMute(true);
      setBgmVol(0.2);
      setBgmMute(false);
      setDubVol(1.2);
      setDubMute(false);
      applyChanges({
        originalAudioVolume: 0.0,
        muteOriginalAudio: true,
        bgmVolume: 0.2,
        cleanBgmEnabled: true,
        dubbingVolume: 1.2,
        dubbingMuted: false
      });
    } else if (preset === 'sub_only') {
      // Preserved original audio 100%, no dubbing
      setOrigVol(1.0);
      setOrigMute(false);
      setBgmVol(0.0);
      setBgmMute(true);
      setDubVol(0.0);
      setDubMute(true);
      applyChanges({
        originalAudioVolume: 1.0,
        muteOriginalAudio: false,
        bgmVolume: 0.0,
        cleanBgmEnabled: false,
        dubbingVolume: 0.0,
        dubbingMuted: true
      });
    }
  };

  const dubbedItemsCount = subtitles.filter((s) => s.audio_url || s.audio_status === 'ready').length;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '16px'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: '760px',
          maxWidth: '100%',
          backgroundColor: '#0f172a',
          border: '1px solid #334155',
          borderRadius: '14px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 20px',
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#1e293b'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: 'rgba(99, 102, 241, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#818cf8'
              }}
            >
              <Sliders size={18} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#f8fafc' }}>
                ផ្ទាំងលាយសំឡេងបែបអាជីព (Multi-Track Audio Mixer)
              </h3>
              <p style={{ margin: 0, fontSize: '11px', color: '#94a3b8' }}>
                គ្រប់គ្រងកម្រិតសំឡេងដើម (A0), ភ្លេង BGM (B1), សំឡេងខ្មែរ (A1) និង Ducking
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={resetMixer}
              style={{
                background: '#334155',
                border: 'none',
                color: '#cbd5e1',
                borderRadius: '6px',
                padding: '5px 10px',
                fontSize: '11px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}
              title="កំណត់សំឡេងទាំងអស់មកលំនាំដើមវិញ"
            >
              <RotateCcw size={12} />
              <span>កំណត់ដើម</span>
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'none',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                padding: '4px',
                borderRadius: '6px'
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Quick Presets Bar */}
        <div
          style={{
            padding: '10px 20px',
            backgroundColor: '#131e36',
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap'
          }}
        >
          <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 600 }}>គំរូលាយស្រាប់ (Presets):</span>
          <button
            type="button"
            onClick={() => applyPreset('movie_dubbing')}
            style={{
              padding: '3px 10px',
              borderRadius: '20px',
              backgroundColor: 'rgba(99, 102, 241, 0.2)',
              border: '1px solid rgba(99, 102, 241, 0.4)',
              color: '#a5b4fc',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            🎬 រឿងភាគស្តង់ដារ (Movie Dubbing)
          </button>
          <button
            type="button"
            onClick={() => applyPreset('voice_only')}
            style={{
              padding: '3px 10px',
              borderRadius: '20px',
              backgroundColor: 'rgba(16, 185, 129, 0.2)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              color: '#6ee7b7',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            🎙️ សំឡេងសុទ្ធបិទសម្លេងដើម (Clean Voiceover)
          </button>
          <button
            type="button"
            onClick={() => applyPreset('sub_only')}
            style={{
              padding: '3px 10px',
              borderRadius: '20px',
              backgroundColor: 'rgba(245, 158, 11, 0.2)',
              border: '1px solid rgba(245, 158, 11, 0.4)',
              color: '#fcd34d',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            📝 អក្សររត់រក្សាសំឡេងដើម (Original Audio)
          </button>
        </div>

        {/* Mixer Channel Strips Container */}
        <div
          style={{
            padding: '24px 20px',
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '14px',
            backgroundColor: '#0b1120'
          }}
        >
          {/* Channel Strip 1: Original Video Audio (A0) */}
          <div
            style={{
              backgroundColor: '#1e293b',
              border: soloTrack === 'orig' ? '2px solid #3b82f6' : '1px solid #334155',
              borderRadius: '10px',
              padding: '14px 12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#38bdf8', backgroundColor: 'rgba(56, 189, 248, 0.15)', padding: '2px 6px', borderRadius: '4px' }}>
                TRACK A0
              </span>
              <h4 style={{ margin: '6px 0 0 0', fontSize: '13px', fontWeight: 700, color: '#f1f5f9' }}>
                សំឡេងដើម (Original)
              </h4>
              <p style={{ margin: '2px 0 0 0', fontSize: '10px', color: '#94a3b8' }}>
                {origMute ? 'បិទសម្លេង (Muted)' : (dubbedItemsCount > 0 ? `Ducked to ${Math.round(duckingVol * 100)}%` : 'Preserved 100%')}
              </p>
            </div>

            {/* Fader & Meter Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', height: '170px' }}>
              {/* Vertical Slider */}
              <input
                type="range"
                min="0"
                max="1.5"
                step="0.02"
                value={origVol}
                onChange={(e) => handleOrigVolChange(parseFloat(e.target.value))}
                style={{
                  writingMode: 'bt-lr',
                  WebkitAppearance: 'slider-vertical',
                  width: '8px',
                  height: '150px',
                  accentColor: '#38bdf8',
                  cursor: 'pointer'
                }}
              />
              {/* VU Meter */}
              <div style={{ width: '8px', height: '150px', backgroundColor: '#0f172a', borderRadius: '3px', overflow: 'hidden', display: 'flex', flexDirection: 'column-reverse' }}>
                <div
                  style={{
                    width: '100%',
                    height: `${vuLevels.orig}%`,
                    backgroundColor: vuLevels.orig > 85 ? '#ef4444' : vuLevels.orig > 65 ? '#f59e0b' : '#38bdf8',
                    transition: 'height 0.1s ease'
                  }}
                />
              </div>
            </div>

            {/* Readout */}
            <div style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'monospace', color: '#38bdf8' }}>
              {Math.round(origVol * 100)}% ({toDb(origVol)})
            </div>

            {/* Buttons: Mute / Solo */}
            <div style={{ display: 'flex', gap: '6px', width: '100%' }}>
              <button
                type="button"
                onClick={toggleOrigMute}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: origMute ? '#ef4444' : '#334155',
                  color: origMute ? '#fff' : '#cbd5e1',
                  fontWeight: 700,
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
              >
                M
              </button>
              <button
                type="button"
                onClick={() => toggleSolo('orig')}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: soloTrack === 'orig' ? '#f59e0b' : '#334155',
                  color: soloTrack === 'orig' ? '#000' : '#cbd5e1',
                  fontWeight: 700,
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
              >
                S
              </button>
            </div>
          </div>

          {/* Channel Strip 2: Clean BGM / Music (B1) */}
          <div
            style={{
              backgroundColor: '#1e293b',
              border: soloTrack === 'bgm' ? '2px solid #818cf8' : '1px solid #334155',
              borderRadius: '10px',
              padding: '14px 12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#818cf8', backgroundColor: 'rgba(129, 140, 248, 0.15)', padding: '2px 6px', borderRadius: '4px' }}>
                TRACK B1
              </span>
              <h4 style={{ margin: '6px 0 0 0', fontSize: '13px', fontWeight: 700, color: '#f1f5f9' }}>
                ភ្លេង BGM (Music)
              </h4>
              <p style={{ margin: '2px 0 0 0', fontSize: '10px', color: '#94a3b8' }}>
                {hasCleanBgm ? (cleanBgmTitle ? 'Custom BGM' : 'UVR Vocal-Free') : 'No BGM Loaded'}
              </p>
            </div>

            {/* Fader & Meter Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', height: '170px' }}>
              <input
                type="range"
                min="0"
                max="1.5"
                step="0.02"
                value={bgmVol}
                onChange={(e) => handleBgmVolChange(parseFloat(e.target.value))}
                style={{
                  writingMode: 'bt-lr',
                  WebkitAppearance: 'slider-vertical',
                  width: '8px',
                  height: '150px',
                  accentColor: '#818cf8',
                  cursor: 'pointer'
                }}
              />
              <div style={{ width: '8px', height: '150px', backgroundColor: '#0f172a', borderRadius: '3px', overflow: 'hidden', display: 'flex', flexDirection: 'column-reverse' }}>
                <div
                  style={{
                    width: '100%',
                    height: `${vuLevels.bgm}%`,
                    backgroundColor: vuLevels.bgm > 85 ? '#ef4444' : vuLevels.bgm > 65 ? '#f59e0b' : '#818cf8',
                    transition: 'height 0.1s ease'
                  }}
                />
              </div>
            </div>

            <div style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'monospace', color: '#818cf8' }}>
              {Math.round(bgmVol * 100)}% ({toDb(bgmVol)})
            </div>

            <div style={{ display: 'flex', gap: '6px', width: '100%' }}>
              <button
                type="button"
                onClick={toggleBgmMute}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: bgmMute ? '#ef4444' : '#334155',
                  color: bgmMute ? '#fff' : '#cbd5e1',
                  fontWeight: 700,
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
              >
                M
              </button>
              <button
                type="button"
                onClick={() => toggleSolo('bgm')}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: soloTrack === 'bgm' ? '#f59e0b' : '#334155',
                  color: soloTrack === 'bgm' ? '#000' : '#cbd5e1',
                  fontWeight: 700,
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
              >
                S
              </button>
            </div>
          </div>

          {/* Channel Strip 3: Khmer Dubbed Speech (A1) */}
          <div
            style={{
              backgroundColor: '#1e293b',
              border: soloTrack === 'dub' ? '2px solid #34d399' : '1px solid #334155',
              borderRadius: '10px',
              padding: '14px 12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#34d399', backgroundColor: 'rgba(52, 211, 153, 0.15)', padding: '2px 6px', borderRadius: '4px' }}>
                TRACK A1
              </span>
              <h4 style={{ margin: '6px 0 0 0', fontSize: '13px', fontWeight: 700, color: '#f1f5f9' }}>
                សំឡេងខ្មែរ (Dubbing)
              </h4>
              <p style={{ margin: '2px 0 0 0', fontSize: '10px', color: '#94a3b8' }}>
                {dubbedItemsCount} speech clips ready
              </p>
            </div>

            {/* Fader & Meter Row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', height: '170px' }}>
              <input
                type="range"
                min="0"
                max="1.5"
                step="0.02"
                value={dubVol}
                onChange={(e) => handleDubVolChange(parseFloat(e.target.value))}
                style={{
                  writingMode: 'bt-lr',
                  WebkitAppearance: 'slider-vertical',
                  width: '8px',
                  height: '150px',
                  accentColor: '#34d399',
                  cursor: 'pointer'
                }}
              />
              <div style={{ width: '8px', height: '150px', backgroundColor: '#0f172a', borderRadius: '3px', overflow: 'hidden', display: 'flex', flexDirection: 'column-reverse' }}>
                <div
                  style={{
                    width: '100%',
                    height: `${vuLevels.dub}%`,
                    backgroundColor: vuLevels.dub > 85 ? '#ef4444' : vuLevels.dub > 65 ? '#f59e0b' : '#34d399',
                    transition: 'height 0.1s ease'
                  }}
                />
              </div>
            </div>

            <div style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'monospace', color: '#34d399' }}>
              {Math.round(dubVol * 100)}% ({toDb(dubVol)})
            </div>

            <div style={{ display: 'flex', gap: '6px', width: '100%' }}>
              <button
                type="button"
                onClick={toggleDubMute}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: dubMute ? '#ef4444' : '#334155',
                  color: dubMute ? '#fff' : '#cbd5e1',
                  fontWeight: 700,
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
              >
                M
              </button>
              <button
                type="button"
                onClick={() => toggleSolo('dub')}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: soloTrack === 'dub' ? '#f59e0b' : '#334155',
                  color: soloTrack === 'dub' ? '#000' : '#cbd5e1',
                  fontWeight: 700,
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
              >
                S
              </button>
            </div>
          </div>

          {/* Channel Strip 4: Master Output (MASTER) */}
          <div
            style={{
              backgroundColor: '#1e293b',
              border: '1px solid #475569',
              borderRadius: '10px',
              padding: '14px 12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px',
              position: 'relative'
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '10px', fontWeight: 700, color: '#f59e0b', backgroundColor: 'rgba(245, 158, 11, 0.15)', padding: '2px 6px', borderRadius: '4px' }}>
                MAIN BUS
              </span>
              <h4 style={{ margin: '6px 0 0 0', fontSize: '13px', fontWeight: 700, color: '#f1f5f9' }}>
                មេបញ្ជាការ (Master)
              </h4>
              <p style={{ margin: '2px 0 0 0', fontSize: '10px', color: '#94a3b8' }}>
                Peak Limiter Active
              </p>
            </div>

            {/* Fader & Dual Stereo Meter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', height: '170px' }}>
              <input
                type="range"
                min="0"
                max="1.5"
                step="0.02"
                value={masterVol}
                onChange={(e) => handleMasterVolChange(parseFloat(e.target.value))}
                style={{
                  writingMode: 'bt-lr',
                  WebkitAppearance: 'slider-vertical',
                  width: '8px',
                  height: '150px',
                  accentColor: '#f59e0b',
                  cursor: 'pointer'
                }}
              />
              {/* Stereo meters L & R */}
              <div style={{ display: 'flex', gap: '2px' }}>
                <div style={{ width: '6px', height: '150px', backgroundColor: '#0f172a', borderRadius: '2px', overflow: 'hidden', display: 'flex', flexDirection: 'column-reverse' }}>
                  <div
                    style={{
                      width: '100%',
                      height: `${vuLevels.master}%`,
                      backgroundColor: vuLevels.master > 85 ? '#ef4444' : vuLevels.master > 65 ? '#f59e0b' : '#10b981',
                      transition: 'height 0.1s ease'
                    }}
                  />
                </div>
                <div style={{ width: '6px', height: '150px', backgroundColor: '#0f172a', borderRadius: '2px', overflow: 'hidden', display: 'flex', flexDirection: 'column-reverse' }}>
                  <div
                    style={{
                      width: '100%',
                      height: `${Math.max(0, vuLevels.master - 3)}%`,
                      backgroundColor: vuLevels.master > 85 ? '#ef4444' : vuLevels.master > 65 ? '#f59e0b' : '#10b981',
                      transition: 'height 0.1s ease'
                    }}
                  />
                </div>
              </div>
            </div>

            <div style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'monospace', color: '#f59e0b' }}>
              {Math.round(masterVol * 100)}% ({toDb(masterVol)})
            </div>

            <div style={{ display: 'flex', gap: '6px', width: '100%' }}>
              <button
                type="button"
                onClick={() => setMasterMute(!masterMute)}
                style={{
                  flex: 1,
                  padding: '6px 0',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: masterMute ? '#ef4444' : '#334155',
                  color: masterMute ? '#fff' : '#cbd5e1',
                  fontWeight: 700,
                  fontSize: '11px',
                  cursor: 'pointer'
                }}
              >
                Mute All
              </button>
            </div>
          </div>
        </div>

        {/* Dynamic Ducking Section */}
        <div
          style={{
            padding: '14px 20px',
            backgroundColor: '#131e36',
            borderTop: '1px solid #1e293b',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Activity size={14} style={{ color: '#38bdf8' }} />
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#f1f5f9' }}>
                កម្រិតបន្ថយសំឡេងដើមពេលតួអង្គខ្មែរនិយាយ (Smart Auto-Ducking):
              </span>
            </div>
            <span style={{ fontSize: '12px', fontWeight: 700, fontFamily: 'monospace', color: '#38bdf8' }}>
              បន្ថយមកសល់ {Math.round(duckingVol * 100)}%
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ fontSize: '11px', color: '#94a3b8' }}>ស្ងាត់ខ្លាំង (5%)</span>
            <input
              type="range"
              min="0.05"
              max="0.80"
              step="0.05"
              value={duckingVol}
              onChange={(e) => handleDuckingVolChange(parseFloat(e.target.value))}
              style={{
                flex: 1,
                accentColor: '#38bdf8',
                cursor: 'pointer'
              }}
            />
            <span style={{ fontSize: '11px', color: '#94a3b8' }}>លាន់ឮបង្គួរ (80%)</span>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid #1e293b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#1e293b'
          }}
        >
          <div style={{ fontSize: '11px', color: '#94a3b8' }}>
            💡 កម្រិតសំឡេងដែលអ្នកកំណត់នៅទីនេះ នឹងត្រូវបានប្រើប្រាស់ដោយផ្ទាល់ពេល Export / Render វីដេអូចេញ។
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '7px 18px',
              backgroundColor: '#6366f1',
              border: 'none',
              borderRadius: '6px',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            រួចរាល់
          </button>
        </div>
      </div>
    </div>
  );
}
