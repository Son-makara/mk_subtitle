import React, { useState, useEffect, useRef } from 'react';
import {
  Palette,
  Sliders,
  Cpu,
  X,
  Check,
  Sparkles,
  Volume2,
  HardDrive,
  Trash2,
  RefreshCw,
  Sun,
  Moon,
  Key,
  ExternalLink,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
  Clipboard,
  Database,
  Globe
} from 'lucide-react';
import { THEME_PRESETS, ACCENT_PRESETS } from '../utils/theme';

export default function SettingsModal({
  isOpen,
  onClose,
  currentTheme = 'midnight',
  onSelectTheme,
  currentAccent = 'red',
  onSelectAccent,
  storageUsage = { total_mb: 0 },
  onPurgeStorage
}) {
  const [activeTab, setActiveTab] = useState('theme'); // 'theme', 'ai', 'audio', 'system'

  // AI & Google Gemini Key States
  const [geminiKeyInput, setGeminiKeyInput] = useState(() => localStorage.getItem('mk_gemini_api_key') || '');
  const [showKeyText, setShowKeyText] = useState(false);
  const [isGeminiConnected, setIsGeminiConnected] = useState(false);
  const [maskedKey, setMaskedKey] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyStatus, setVerifyStatus] = useState(null); // { type: 'success' | 'error' | 'info', message: '' }
  const [browserCacheFreed, setBrowserCacheFreed] = useState(false);

  // Google Account OAuth States
  const [googleAccount, setGoogleAccount] = useState(null);
  const [hasGoogleClientConfig, setHasGoogleClientConfig] = useState(false);
  const [showClientConfig, setShowClientConfig] = useState(false);
  const [clientIdInput, setClientIdInput] = useState('');
  const [clientSecretInput, setClientSecretInput] = useState('');
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [googleAuthNotice, setGoogleAuthNotice] = useState(null);

  // App Update & Desktop Rebuild States
  const [appUpdateInfo, setAppUpdateInfo] = useState(null);
  const [autoRelaunchApp, setAutoRelaunchApp] = useState(true);
  const [isStartingUpdate, setIsStartingUpdate] = useState(false);
  const updateLogsRef = useRef(null);

  const fetchGoogleAuthStatus = async () => {
    try {
      const res = await fetch('/api/auth/google/status');
      if (res.ok) {
        const data = await res.json();
        if (data.connected) {
          setGoogleAccount(data);
          setIsGeminiConnected(true);
        } else {
          setGoogleAccount(null);
        }
        setHasGoogleClientConfig(data.has_client_config);
      }
    } catch (e) {}
  };

  useEffect(() => {
    const handleAuthMessage = (e) => {
      if (e.data?.type === 'GOOGLE_AUTH_SUCCESS') {
        fetchGoogleAuthStatus();
        fetchGeminiStatus();
        setGoogleAuthNotice(`✅ Connected successfully as ${e.data.email || 'Google Account'}!`);
      }
    };
    window.addEventListener('message', handleAuthMessage);
    return () => window.removeEventListener('message', handleAuthMessage);
  }, []);

  const handleConnectGoogle = async () => {
    setIsConnectingGoogle(true);
    setGoogleAuthNotice('🌐 កំពុងបើក Web Browser (Chrome/Edge)... សូមជ្រើសរើសគណនី Google របស់អ្នកនៅលើ Browser!');

    try {
      const res = await fetch('/api/auth/google/open-browser', { method: 'POST' });
      const data = await res.json();

      if (data.status === 'ok') {
        if (!data.opened && data.auth_url) {
          window.open(data.auth_url, '_blank');
        }

        // Auto-poll backend status every 2 seconds
        const pollTimer = setInterval(async () => {
          try {
            const sRes = await fetch('/api/auth/google/status');
            if (sRes.ok) {
              const sData = await sRes.json();
              if (sData.connected) {
                clearInterval(pollTimer);
                setGoogleAccount(sData);
                setIsGeminiConnected(true);
                setIsConnectingGoogle(false);
                setGoogleAuthNotice(`✅ ភ្ជាប់ជោគជ័យជាមួយគណនី Google: ${sData.email || ''}!`);
              }
            }
          } catch (e) {}
        }, 2000);

        // Auto stop after 2.5 minutes
        setTimeout(() => {
          clearInterval(pollTimer);
          setIsConnectingGoogle(false);
        }, 150000);
      } else {
        setShowClientConfig(true);
        setIsConnectingGoogle(false);
        setGoogleAuthNotice('សូមបញ្ចូល Google Client ID ជាមុនសិន។');
      }
    } catch (err) {
      setIsConnectingGoogle(false);
      setGoogleAuthNotice('Could not open browser: ' + err.message);
    }
  };

  const handleDisconnectGoogle = async () => {
    try {
      await fetch('/api/auth/google/disconnect', { method: 'POST' });
      setGoogleAccount(null);
      fetchGeminiStatus();
      setGoogleAuthNotice('Google account disconnected.');
    } catch (e) {}
  };

  const handleSaveClientConfig = async () => {
    if (!clientIdInput.trim() || !clientSecretInput.trim()) {
      alert('Please enter both Google Client ID and Client Secret.');
      return;
    }
    try {
      const res = await fetch('/api/auth/google/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_id: clientIdInput.trim(),
          client_secret: clientSecretInput.trim()
        })
      });
      if (res.ok) {
        setHasGoogleClientConfig(true);
        setShowClientConfig(false);
        setGoogleAuthNotice('Google OAuth credentials saved! You can now click Sign in with Google.');
      }
    } catch (e) {
      alert('Failed to save config: ' + e.message);
    }
  };

  // Sync status on open
  useEffect(() => {
    if (isOpen) {
      fetchGeminiStatus();
      fetchGoogleAuthStatus();
      fetchAppUpdateStatus();
      setVerifyStatus(null);
    }
  }, [isOpen]);

  // Poll build progress while rebuilding in source/dev mode
  useEffect(() => {
    if (!isOpen || appUpdateInfo?.status !== 'building') return;
    const timer = setInterval(fetchAppUpdateStatus, 1200);
    return () => clearInterval(timer);
  }, [isOpen, appUpdateInfo?.status]);

  // Keep latest build/error log lines visible
  useEffect(() => {
    if (updateLogsRef.current) {
      updateLogsRef.current.scrollTop = updateLogsRef.current.scrollHeight;
    }
  }, [appUpdateInfo?.logs]);

  const fetchAppUpdateStatus = async () => {
    try {
      const res = await fetch('/api/system/update-app/status');
      if (res.ok) {
        const data = await res.json();
        setAppUpdateInfo(data);
      }
    } catch (e) {
      // Backend busy or restarting during detached exe rebuild
    }
  };

  const handleUpdateApp = async () => {
    if (isStartingUpdate || appUpdateInfo?.status === 'building') return;
    setIsStartingUpdate(true);
    try {
      const res = await fetch('/api/system/update-app', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ auto_relaunch: autoRelaunchApp })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to start app update');
      }
      await fetchAppUpdateStatus();
    } catch (err) {
      setAppUpdateInfo((prev) => ({
        ...(prev || {}),
        status: 'error',
        message: err.message || 'Could not trigger build_desktop_exe.bat'
      }));
    } finally {
      setIsStartingUpdate(false);
    }
  };

  const fetchGeminiStatus = async () => {
    try {
      const res = await fetch('/api/settings/gemini-key');
      if (res.ok) {
        const data = await res.json();
        setIsGeminiConnected(!!data.is_connected);
        if (data.masked_key) {
          setMaskedKey(data.masked_key);
        }
      }
    } catch (e) {
      // Offline or backend not reachable yet
    }
  };

  const handlePasteKey = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setGeminiKeyInput(text.trim());
        setVerifyStatus(null);
      }
    } catch (err) {
      // Clipboard permission denied or unavailable
    }
  };

  const handleSaveGeminiKey = async () => {
    const trimmed = geminiKeyInput.trim();
    if (!trimmed) {
      setVerifyStatus({ type: 'error', message: 'Please paste or enter a valid Google Gemini API key.' });
      return;
    }

    setIsVerifying(true);
    setVerifyStatus(null);

    try {
      const res = await fetch('/api/settings/gemini-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: trimmed })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Google API verification failed');
      }

      // Persist in client localStorage cache
      localStorage.setItem('mk_gemini_api_key', trimmed);
      setIsGeminiConnected(true);
      setMaskedKey(data.masked_key || (trimmed.slice(0, 6) + '...' + trimmed.slice(-4)));
      setGeminiKeyInput('');
      setVerifyStatus({
        type: 'success',
        message: data.message || 'Google Gemini API key verified and stored safely in local cache!'
      });
    } catch (err) {
      setVerifyStatus({
        type: 'error',
        message: err.message || 'Failed to verify API key with Google AI.'
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleDisconnectGemini = async () => {
    if (!window.confirm('Are you sure you want to remove your Google Gemini API key from local storage?')) {
      return;
    }

    try {
      await fetch('/api/settings/gemini-key', { method: 'DELETE' });
    } catch (e) {
      // Backend error ignored
    }

    localStorage.removeItem('mk_gemini_api_key');
    setIsGeminiConnected(false);
    setMaskedKey('');
    setGeminiKeyInput('');
    setVerifyStatus({ type: 'info', message: 'Gemini API key disconnected and purged from cache.' });
  };

  const handleClearBrowserCache = () => {
    try {
      localStorage.removeItem('mk_thumbnail_studio_state');
      localStorage.removeItem('mk_subtitle_draft');
      setBrowserCacheFreed(true);
      setTimeout(() => setBrowserCacheFreed(false), 3000);
    } catch (e) { }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" style={{ zIndex: 1050 }}>
      <div
        className="modal-card"
        style={{
          maxWidth: '640px',
          width: '95vw',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          padding: '20px 24px',
          border: '1px solid var(--border-color)',
          backgroundColor: 'var(--bg-panel)',
          boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.8)'
        }}
      >
        {/* 1. Modal Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingBottom: '14px',
            borderBottom: '1px solid var(--border-color)',
            marginBottom: '16px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: 'var(--accent-glow)',
                color: 'var(--accent-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Palette size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-bright)', margin: 0 }}>
                Studio Settings & Configuration
              </h3>
              <p style={{ fontSize: '11px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                Manage Google AI API key, cache storage, audio voices, and themes
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="btn-secondary"
            style={{ padding: '6px 8px', borderRadius: '6px' }}
            title="Close"
          >
            <X size={15} />
          </button>
        </div>

        {/* 2. Navigation Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '6px',
            marginBottom: '16px',
            borderBottom: '1px solid var(--border-color)',
            paddingBottom: '8px',
            overflowX: 'auto'
          }}
        >
          {[
            { id: 'theme', label: 'Theme & Style', icon: Palette },
            { id: 'ai', label: 'AI & Google Account', icon: Key },
            { id: 'audio', label: 'Voice & AI Dubbing', icon: Volume2 },
            { id: 'system', label: 'Engine & Storage Cache', icon: Cpu }
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  border: isActive ? '1px solid var(--accent-primary)' : '1px solid transparent',
                  backgroundColor: isActive ? 'var(--accent-glow)' : 'transparent',
                  color: isActive ? '#ffffff' : 'var(--text-secondary)',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap'
                }}
              >
                <Icon size={14} style={{ color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)' }} />
                <span>{tab.label}</span>
                {tab.id === 'ai' && (
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      backgroundColor: isGeminiConnected ? '#10b981' : '#64748b'
                    }}
                    title={isGeminiConnected ? 'Gemini Connected' : 'No API Key'}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* 3. Tab Contents (scrollable so nothing clips on smaller screens) */}
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', paddingRight: '2px' }}>

        {/* --- TAB: THEME --- */}
        {activeTab === 'theme' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Theme Presets Grid */}
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '8px' }}>
                Studio Background Style:
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
                {THEME_PRESETS.map((theme) => {
                  const isSelected = currentTheme === theme.id;
                  return (
                    <div
                      key={theme.id}
                      onClick={() => onSelectTheme(theme.id)}
                      style={{
                        padding: '12px',
                        borderRadius: '10px',
                        border: isSelected ? '2px solid var(--accent-primary)' : '1px solid var(--border-color)',
                        backgroundColor: theme.panelColor,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        position: 'relative',
                        boxShadow: isSelected ? '0 0 0 1px var(--accent-primary)' : 'none'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifySelf: 'space-between', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <span style={{ fontSize: '13px', fontWeight: 700, color: '#ffffff' }}>
                          {theme.label}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span
                            style={{
                              fontSize: '9px',
                              fontWeight: 700,
                              padding: '1px 5px',
                              borderRadius: '4px',
                              backgroundColor: 'rgba(255, 255, 255, 0.1)',
                              color: '#cbd5e1'
                            }}
                          >
                            {theme.badge}
                          </span>
                          {isSelected && (
                            <div
                              style={{
                                width: '16px',
                                height: '16px',
                                borderRadius: '50%',
                                backgroundColor: 'var(--accent-primary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#fff'
                              }}
                            >
                              <Check size={10} strokeWidth={3} />
                            </div>
                          )}
                        </div>
                      </div>

                      <p style={{ fontSize: '11px', color: '#94a3b8', margin: '0 0 8px 0' }}>
                        {theme.description}
                      </p>

                      {/* Swatch palette bars */}
                      <div style={{ display: 'flex', gap: '4px', height: '14px', borderRadius: '4px', overflow: 'hidden' }}>
                        <div style={{ flex: 1, backgroundColor: theme.baseColor }} title="Base Background" />
                        <div style={{ flex: 1, backgroundColor: theme.panelColor }} title="Panel Background" />
                        <div style={{ flex: 1, backgroundColor: theme.borderColor }} title="Border Color" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Accent Color Chooser */}
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '8px' }}>
                Accent & Highlight Color:
              </label>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                {ACCENT_PRESETS.map((accent) => {
                  const isSelected = currentAccent === accent.id;
                  return (
                    <button
                      key={accent.id}
                      onClick={() => onSelectAccent(accent.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        border: isSelected ? `2px solid ${accent.color}` : '1px solid var(--border-color)',
                        backgroundColor: isSelected ? 'rgba(255, 255, 255, 0.08)' : 'var(--bg-hover)',
                        color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <span
                        style={{
                          width: '12px',
                          height: '12px',
                          borderRadius: '50%',
                          backgroundColor: accent.color,
                          display: 'inline-block',
                          boxShadow: isSelected ? `0 0 8px ${accent.color}` : 'none'
                        }}
                      />
                      <span>{accent.label}</span>
                      {isSelected && <Check size={12} style={{ color: accent.color }} />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Information Banner */}
            <div
              style={{
                padding: '8px 12px',
                borderRadius: '8px',
                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid var(--border-color)',
                fontSize: '11px',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <Sparkles size={14} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
              <span>
                Theme choices are automatically saved locally and remembered every time you open MK Subtitle Studio.
              </span>
            </div>
          </div>
        )}

        {/* --- TAB: AI & GOOGLE ACCOUNT --- */}
        {activeTab === 'ai' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Google Account Sign-In Card */}
            <div
              style={{
                padding: '16px 18px',
                borderRadius: '10px',
                backgroundColor: googleAccount?.connected ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-hover)',
                border: googleAccount?.connected ? '1.5px solid rgba(16, 185, 129, 0.4)' : '1px solid var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <svg width="22" height="22" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                  </svg>
                  <div>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-bright)' }}>
                      Connect Google Account (Sign in with Google)
                    </span>
                    <span
                      style={{
                        marginLeft: '8px',
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '12px',
                        backgroundColor: googleAccount?.connected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.08)',
                        color: googleAccount?.connected ? '#34d399' : 'var(--text-muted)'
                      }}
                    >
                      {googleAccount?.connected ? '🟢 Connected' : '⚪ Not Connected'}
                    </span>
                  </div>
                </div>

                {googleAccount?.connected && (
                  <button
                    onClick={handleDisconnectGoogle}
                    className="btn-secondary"
                    style={{ padding: '4px 10px', fontSize: '11px', color: '#f87171', borderColor: 'rgba(248, 113, 113, 0.3)' }}
                  >
                    Disconnect
                  </button>
                )}
              </div>

              {googleAccount?.connected ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 12px', borderRadius: '6px', backgroundColor: 'rgba(16, 185, 129, 0.12)' }}>
                  {googleAccount.picture ? (
                    <img src={googleAccount.picture} alt="Avatar" style={{ width: '32px', height: '32px', borderRadius: '50%' }} />
                  ) : (
                    <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700 }}>
                      G
                    </div>
                  )}
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#f8fafc' }}>{googleAccount.name || 'Google User'}</div>
                    <div style={{ fontSize: '11px', color: '#6ee7b7' }}>{googleAccount.email}</div>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <p style={{ fontSize: '11px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                    Sign in with your personal Google / Gmail account to connect directly with Google Gemini AI.
                  </p>

                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={handleConnectGoogle}
                      disabled={isConnectingGoogle}
                      style={{
                        padding: '8px 16px',
                        borderRadius: '6px',
                        border: '1px solid #dadce0',
                        backgroundColor: '#ffffff',
                        color: '#3c4043',
                        fontSize: '12px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                      }}
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                      </svg>
                      <span>Sign in with Google</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowClientConfig(!showClientConfig)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-muted)',
                        fontSize: '11px',
                        cursor: 'pointer',
                        textDecoration: 'underline'
                      }}
                    >
                      {showClientConfig ? 'Hide OAuth Setup' : '⚙️ Google Cloud OAuth Setup'}
                    </button>
                  </div>

                  {showClientConfig && (
                    <div style={{ padding: '12px', borderRadius: '6px', backgroundColor: 'var(--bg-base)', border: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-bright)' }}>
                        Google Cloud OAuth Client ID & Secret
                      </span>
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                        Redirect URI: <code style={{ color: '#38bdf8' }}>http://127.0.0.1:8800/api/auth/google/callback</code>
                      </span>
                      <div style={{ fontSize: '10px', color: '#38bdf8', backgroundColor: 'rgba(56, 189, 248, 0.1)', padding: '6px 8px', borderRadius: '4px', border: '1px solid rgba(56, 189, 248, 0.2)' }}>
                        💡 <strong>ចំណាំ៖</strong> នៅក្នុង <em>Google Cloud Console &gt; OAuth consent screen</em> ត្រូវប្រាកដថាបានបន្ថែម Gmail របស់អ្នកទៅក្នុង <em>Test users</em> (ប្រសិនបើគម្រោងស្ថិតក្នុង Testing status)។
                      </div>
                      <input
                        type="text"
                        placeholder="Google Client ID (e.g. xxxxx.apps.googleusercontent.com)"
                        value={clientIdInput}
                        onChange={(e) => setClientIdInput(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: '4px', backgroundColor: 'var(--bg-sidebar)', border: '1px solid var(--border-color)', color: '#fff', fontSize: '11px', fontFamily: 'monospace' }}
                      />
                      <input
                        type="password"
                        placeholder="Google Client Secret"
                        value={clientSecretInput}
                        onChange={(e) => setClientSecretInput(e.target.value)}
                        style={{ padding: '6px 8px', borderRadius: '4px', backgroundColor: 'var(--bg-sidebar)', border: '1px solid var(--border-color)', color: '#fff', fontSize: '11px', fontFamily: 'monospace' }}
                      />
                      <button
                        type="button"
                        onClick={handleSaveClientConfig}
                        className="btn-primary"
                        style={{ padding: '6px 12px', fontSize: '11px', alignSelf: 'flex-start' }}
                      >
                        Save OAuth Credentials
                      </button>
                    </div>
                  )}
                </div>
              )}

              {googleAuthNotice && (
                <div style={{ fontSize: '11px', color: '#34d399' }}>{googleAuthNotice}</div>
              )}
            </div>
            {/* Status Card */}
            <div
              style={{
                padding: '14px 16px',
                borderRadius: '10px',
                backgroundColor: isGeminiConnected ? 'rgba(16, 185, 129, 0.08)' : 'var(--bg-hover)',
                border: isGeminiConnected ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldCheck size={18} style={{ color: isGeminiConnected ? '#10b981' : 'var(--text-muted)' }} />
                  <div>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-bright)' }}>
                      Google Gemini AI Engine
                    </span>
                    <span
                      style={{
                        marginLeft: '8px',
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '12px',
                        backgroundColor: isGeminiConnected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 255, 255, 0.08)',
                        color: isGeminiConnected ? '#34d399' : 'var(--text-muted)'
                      }}
                    >
                      {isGeminiConnected ? '🟢 Connected & Cached' : '⚪ Not Connected'}
                    </span>
                  </div>
                </div>

                {isGeminiConnected && (
                  <button
                    onClick={handleDisconnectGemini}
                    className="btn-secondary"
                    style={{
                      padding: '4px 10px',
                      fontSize: '11px',
                      color: '#f87171',
                      borderColor: 'rgba(248, 113, 113, 0.3)'
                    }}
                    title="Disconnect and remove key from cache"
                  >
                    Disconnect Key
                  </button>
                )}
              </div>

              {isGeminiConnected ? (
                <div style={{ fontSize: '11px', color: '#a7f3d0' }}>
                  Active Key: <code style={{ backgroundColor: 'rgba(0, 0, 0, 0.3)', padding: '2px 6px', borderRadius: '4px', color: '#6ee7b7' }}>{maskedKey}</code>
                  <span style={{ marginLeft: '8px', color: 'var(--text-muted)' }}>
                    (Stored in local storage cache & backend settings)
                  </span>
                </div>
              ) : (
                <p style={{ fontSize: '11px', color: 'var(--text-secondary)', margin: 0, lineHeight: 1.5 }}>
                  Connect your free Google Account Gemini API Key to enable high-quality Khmer Poster OCR translation, AI image generation, viral title recommendations, and deep context subtitle translations.
                </p>
              )}
            </div>

            {/* Quick Link to Google AI Studio */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '8px',
                backgroundColor: 'rgba(56, 189, 248, 0.08)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px'
              }}
            >
              <div>
                <div style={{ fontSize: '12px', fontWeight: 600, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Globe size={14} /> Get Free API Key with Google Account
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  Free tier: 15 RPM (free forever with any Gmail account). No credit card required.
                </div>
              </div>

              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  fontSize: '11px',
                  fontWeight: 600,
                  color: '#38bdf8',
                  borderColor: 'rgba(56, 189, 248, 0.4)',
                  textDecoration: 'none',
                  whiteSpace: 'nowrap'
                }}
              >
                <span>Google AI Studio</span>
                <ExternalLink size={12} />
              </a>
            </div>

            {/* Key Input & Actions */}
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '6px' }}>
                {isGeminiConnected ? 'Update / Replace API Key:' : 'Enter Google Gemini API Key:'}
              </label>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <input
                    type={showKeyText ? 'text' : 'password'}
                    value={geminiKeyInput}
                    onChange={(e) => {
                      setGeminiKeyInput(e.target.value);
                      if (verifyStatus) setVerifyStatus(null);
                    }}
                    placeholder={isGeminiConnected ? 'Paste new AIzaSy... key to update' : 'AIzaSy... (Paste your key here)'}
                    style={{
                      width: '100%',
                      padding: '8px 36px 8px 12px',
                      borderRadius: '6px',
                      backgroundColor: 'var(--bg-hover)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--text-bright)',
                      fontSize: '12px',
                      fontFamily: 'monospace',
                      boxSizing: 'border-box'
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKeyText(!showKeyText)}
                    style={{
                      position: 'absolute',
                      right: '8px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                      padding: '4px'
                    }}
                    title={showKeyText ? 'Hide Key' : 'Show Key'}
                  >
                    {showKeyText ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handlePasteKey}
                  className="btn-secondary"
                  style={{
                    padding: '8px 12px',
                    fontSize: '12px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap'
                  }}
                  title="Paste from clipboard"
                >
                  <Clipboard size={13} />
                  <span>Paste</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveGeminiKey}
                  disabled={isVerifying || !geminiKeyInput.trim()}
                  className="btn-primary"
                  style={{
                    padding: '8px 16px',
                    fontSize: '12px',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap',
                    opacity: (isVerifying || !geminiKeyInput.trim()) ? 0.6 : 1,
                    cursor: (isVerifying || !geminiKeyInput.trim()) ? 'not-allowed' : 'pointer'
                  }}
                >
                  {isVerifying ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Verifying...</span>
                    </>
                  ) : (
                    <>
                      <Check size={13} />
                      <span>Verify & Save</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Verification Status Notification */}
            {verifyStatus && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '6px',
                  fontSize: '11px',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  backgroundColor:
                    verifyStatus.type === 'success'
                      ? 'rgba(16, 185, 129, 0.15)'
                      : verifyStatus.type === 'error'
                      ? 'rgba(239, 68, 68, 0.15)'
                      : 'rgba(56, 189, 248, 0.15)',
                  border:
                    verifyStatus.type === 'success'
                      ? '1px solid rgba(16, 185, 129, 0.35)'
                      : verifyStatus.type === 'error'
                      ? '1px solid rgba(239, 68, 68, 0.35)'
                      : '1px solid rgba(56, 189, 248, 0.35)',
                  color:
                    verifyStatus.type === 'success'
                      ? '#34d399'
                      : verifyStatus.type === 'error'
                      ? '#f87171'
                      : '#38bdf8'
                }}
              >
                {verifyStatus.type === 'success' ? (
                  <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                ) : (
                  <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                )}
                <div style={{ flex: 1, lineHeight: 1.4 }}>
                  {verifyStatus.message}
                </div>
              </div>
            )}

            {/* Persistent Cache Info Callout */}
            <div
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: 'rgba(255, 255, 255, 0.03)',
                border: '1px solid var(--border-color)',
                fontSize: '11px',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px'
              }}
            >
              <Database size={14} style={{ color: 'var(--accent-primary)', flexShrink: 0, marginTop: '2px' }} />
              <div>
                <strong style={{ color: 'var(--text-primary)' }}>Stored in Local Cache: </strong>
                Your API key is saved on your computer in <code style={{ color: '#cbd5e1' }}>backend/storage/settings.json</code> and browser cache. It is automatically loaded whenever you open Subtitle Studio.
              </div>
            </div>
          </div>
        )}

        {/* --- TAB: AUDIO --- */}
        {activeTab === 'audio' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>
                Default Male Neural Voice:
              </label>
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-hover)',
                  border: '1px solid var(--border-color)',
                  fontSize: '12px',
                  color: 'var(--text-bright)'
                }}
              >
                km-KH-PisethNeural (Khmer - Natural Male)
              </div>
            </div>

            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>
                Default Female Neural Voice:
              </label>
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-hover)',
                  border: '1px solid var(--border-color)',
                  fontSize: '12px',
                  color: 'var(--text-bright)'
                }}
              >
                km-KH-SreymomNeural (Khmer - Natural Female)
              </div>
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: 'rgba(5, 150, 105, 0.12)',
                border: '1px solid rgba(5, 150, 105, 0.3)',
                fontSize: '11px',
                color: '#6ee7b7'
              }}
            >
              ✓ Pitch-based automatic gender assignment is enabled. Whisper STT detects whether speaker is Male or Female and assigns voices accordingly. The Online engine always uses the real Piseth / Sreymom Neural voices — if the connection fails it reports an error instead of silently switching to another provider.
            </div>
          </div>
        )}

        {/* --- TAB: SYSTEM & STORAGE CACHE --- */}
        {activeTab === 'system' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>
                Hardware Acceleration:
              </label>
              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-hover)',
                  border: '1px solid var(--border-color)',
                  fontSize: '12px',
                  color: '#34d399',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Check size={14} /> AMD AMF Hardware Acceleration (h264_amf) with seamless CPU fallback
              </div>
            </div>

            {/* Storage Cache Management */}
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>
                Temporary Storage Cache:
              </label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-hover)',
                  border: '1px solid var(--border-color)',
                  fontSize: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
                  <HardDrive size={16} style={{ color: '#38bdf8' }} />
                  <div>
                    <div>Backend Temp Cache: <strong style={{ color: '#fff' }}>{storageUsage?.total_mb || 0} MB</strong></div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>Audio stems, temporary exports, and generated assets</div>
                  </div>
                </div>
                {onPurgeStorage && (
                  <button
                    onClick={() => onPurgeStorage(false)}
                    className="btn-secondary"
                    style={{ padding: '6px 12px', fontSize: '11px', color: '#f87171', display: 'flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Trash2 size={12} /> Clear Disk Cache
                  </button>
                )}
              </div>
            </div>

            {/* Browser Local Storage Cache */}
            <div>
              <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)', display: 'block', marginBottom: '4px' }}>
                Browser & UI Draft Cache:
              </label>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-hover)',
                  border: '1px solid var(--border-color)',
                  fontSize: '12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)' }}>
                  <Database size={16} style={{ color: '#a78bfa' }} />
                  <div>
                    <div>Local Workspace Cache: <strong style={{ color: '#fff' }}>Active</strong></div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                      {browserCacheFreed ? '✓ Temporary studio drafts cleared!' : 'Stores canvas draft, recent prompts, and undo history'}
                    </div>
                  </div>
                </div>

                <button
                  onClick={handleClearBrowserCache}
                  className="btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '11px', color: '#cbd5e1', display: 'flex', alignItems: 'center', gap: '5px' }}
                >
                  <RefreshCw size={12} /> Clear Draft Cache
                </button>
              </div>
            </div>
          </div>
        )}
        </div>

        {/* Live App Update Status / Logs (shown above footer whenever an update runs or completes) */}
        {appUpdateInfo && appUpdateInfo.status !== 'idle' && (
          <div
            style={{
              marginTop: '14px',
              padding: '8px 10px',
              borderRadius: '6px',
              fontSize: '11px',
              backgroundColor:
                appUpdateInfo.status === 'success'
                  ? 'rgba(16, 185, 129, 0.12)'
                  : appUpdateInfo.status === 'error'
                  ? 'rgba(239, 68, 68, 0.12)'
                  : 'rgba(245, 158, 11, 0.12)',
              border:
                appUpdateInfo.status === 'success'
                  ? '1px solid rgba(16, 185, 129, 0.35)'
                  : appUpdateInfo.status === 'error'
                  ? '1px solid rgba(239, 68, 68, 0.35)'
                  : '1px solid rgba(245, 158, 11, 0.35)',
              color:
                appUpdateInfo.status === 'success'
                  ? '#34d399'
                  : appUpdateInfo.status === 'error'
                  ? '#f87171'
                  : '#fbbf24'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span>{appUpdateInfo.step || appUpdateInfo.message}</span>
              {appUpdateInfo.status === 'building' && (
                <span style={{ fontWeight: 700 }}>{appUpdateInfo.progress || 0}%</span>
              )}
              {appUpdateInfo.status === 'success' && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="btn-secondary"
                  style={{ padding: '3px 8px', fontSize: '10px', color: '#34d399' }}
                >
                  Reload UI
                </button>
              )}
            </div>

            {appUpdateInfo.status === 'building' && (
              <div style={{ marginTop: '6px', height: '4px', borderRadius: '999px', backgroundColor: 'rgba(0,0,0,0.35)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${appUpdateInfo.progress || 10}%`,
                    height: '100%',
                    backgroundColor: '#fbbf24',
                    transition: 'width 0.3s ease'
                  }}
                />
              </div>
            )}

            {appUpdateInfo.message && appUpdateInfo.step && appUpdateInfo.message !== appUpdateInfo.step && (
              <div style={{ marginTop: '4px', fontSize: '10px', opacity: 0.9 }}>
                {appUpdateInfo.message}
              </div>
            )}

            {Array.isArray(appUpdateInfo.logs) && appUpdateInfo.logs.length > 0 && (
              <pre
                ref={updateLogsRef}
                style={{
                  margin: '8px 0 0 0',
                  padding: '6px 8px',
                  maxHeight: '110px',
                  overflowY: 'auto',
                  borderRadius: '4px',
                  backgroundColor: 'rgba(0, 0, 0, 0.45)',
                  color: '#cbd5e1',
                  fontSize: '10px',
                  lineHeight: 1.35,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word'
                }}
              >
                {appUpdateInfo.logs.slice(-15).join('\n')}
              </pre>
            )}
          </div>
        )}

        {/* 4. Footer (Single Update App action always visible on any tab) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            marginTop: '16px',
            paddingTop: '12px',
            borderTop: '1px solid var(--border-color)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleUpdateApp}
              disabled={isStartingUpdate || appUpdateInfo?.status === 'building' || appUpdateInfo?.can_update === false}
              className="btn-secondary"
              style={{
                padding: '7px 14px',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                color: '#fbbf24',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                backgroundColor: 'rgba(245, 158, 11, 0.1)',
                opacity: (isStartingUpdate || appUpdateInfo?.status === 'building' || appUpdateInfo?.can_update === false) ? 0.6 : 1,
                cursor: (isStartingUpdate || appUpdateInfo?.status === 'building' || appUpdateInfo?.can_update === false) ? 'not-allowed' : 'pointer'
              }}
              title="Run build_desktop_exe.bat to rebuild UI & Desktop .exe from latest code"
            >
              {(isStartingUpdate || appUpdateInfo?.status === 'building') ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Updating App...</span>
                </>
              ) : (
                <>
                  <RefreshCw size={13} />
                  <span>Update App</span>
                </>
              )}
            </button>

            {appUpdateInfo?.is_frozen ? (
              <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoRelaunchApp}
                  onChange={(e) => setAutoRelaunchApp(e.target.checked)}
                  style={{ accentColor: 'var(--accent-primary)' }}
                />
                <span>Auto-restart .exe</span>
              </label>
            ) : appUpdateInfo?.exe_updated_at ? (
              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                Last .exe: {appUpdateInfo.exe_updated_at}
              </span>
            ) : null}
          </div>

          <button onClick={onClose} className="btn-primary" style={{ padding: '7px 22px', borderRadius: '6px', fontWeight: 600 }}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
