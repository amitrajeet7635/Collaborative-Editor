import { useRef, useState, useEffect } from 'react'
import Editor from "@monaco-editor/react"
import { useSupabaseYjs } from './hooks/useSupabaseYjs'
import { supabase } from './supabaseClient'

function App() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const editorRef = useRef(null)
  
  // Listen to OS color scheme changes
  const [isDarkMode, setIsDarkMode] = useState(
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
  )
  
  // URL processing for share links 
  const urlParams = new URLSearchParams(window.location.search);
  const roomFromUrl = urlParams.get('room');
  const isPublicFromUrl = urlParams.get('public') === 'true';

  const [roomId, setRoomId] = useState(roomFromUrl || 'default-room')
  const [isPublicRoom, setIsPublicRoom] = useState(isPublicFromUrl);
  const [inputRoomId, setInputRoomId] = useState('')
  const [saveStatus, setSaveStatus] = useState('')
  const [showCopyTooltip, setShowCopyTooltip] = useState(false);
  
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const themeListener = (e) => setIsDarkMode(e.matches);
    mediaQuery.addEventListener('change', themeListener);

    return () => {
      subscription.unsubscribe()
      mediaQuery.removeEventListener('change', themeListener);
    }
  }, [])

  // Initialize Supabase Yjs connection
  const username = session?.user?.email?.split('@')[0] || 'Guest';
  const shouldConnect = Boolean(session || isPublicRoom);
  const [isEditorMounted, setIsEditorMounted] = useState(false);
  const { status, manualSave } = useSupabaseYjs(editorRef, shouldConnect && isEditorMounted ? roomId : null, username);

  useEffect(() => {
    if (status) {
      setSaveStatus(`Status: ${status}`);
      setTimeout(() => setSaveStatus(''), 3000);
    }
  }, [status]);

  const handleSave = () => {
    setSaveStatus('Saving...');
    manualSave();
  };

  function handleEditorDidMount(editor, monaco) {
    editorRef.current = editor;
    setIsEditorMounted(true);
  }

  const handleJoinRoom = () => {
    if (inputRoomId.trim()) {
      setRoomId(inputRoomId.trim());
      setIsPublicRoom(false);
      window.history.pushState(null, '', `?room=${inputRoomId.trim()}`);
    }
  };

  const handleCreatePublicRoom = () => {
    const newRoom = 'public-' + Math.random().toString(36).substring(2, 9);
    setRoomId(newRoom);
    setIsPublicRoom(true);
    window.history.pushState(null, '', `?room=${newRoom}&public=true`);
  };

  const copyShareLink = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    if (isPublicRoom) {
      url.searchParams.set('public', 'true');
    }
    navigator.clipboard.writeText(url.toString());
    setShowCopyTooltip(true);
    setTimeout(() => setShowCopyTooltip(false), 2000);
  };

  const signIn = async (e) => {
    e.preventDefault();
    setAuthError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setAuthError(error.message);
  }

  const signUp = async (e) => {
    e.preventDefault();
    setAuthError('');
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) setAuthError(error.message);
    else setAuthError('Check your email for the confirmation link!');
  }

  const signOut = async () => {
    await supabase.auth.signOut();
  }

  if (loading) {
    return (
      <div className="loader-container">
        <div className="loader"></div>
      </div>
    );
  }

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo-section">
          <div className="logo-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="16 18 22 12 16 6"></polyline>
              <polyline points="8 6 2 12 8 18"></polyline>
            </svg>
          </div>
          <h1>CollabEditor</h1>
        </div>
        
        {shouldConnect && (
          <div className="header-controls">
            <div className="room-badge" style={{ position: 'relative' }}>
              <span style={{color: isPublicRoom ? 'var(--primary)' : 'var(--text-sub)', fontSize: '0.7rem', marginRight: '4px'}}>
                {isPublicRoom ? '🌐 Public' : '🔒 Private'}
              </span>
              <strong>{roomId}</strong>
            </div>

            <button onClick={copyShareLink} className="btn-outline" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderStyle: 'dashed' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
              </svg>
              {showCopyTooltip ? 'Copied!' : 'Share Link'}
            </button>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderLeft: '1px solid var(--glass-border)', paddingLeft: '1rem' }}>
              <input
                type="text"
                placeholder={isPublicRoom ? "Switch to private..." : "Enter room key"}
                value={inputRoomId}
                onChange={(e) => setInputRoomId(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleJoinRoom()}
                className="glass-input"
              />
              <button
                onClick={handleJoinRoom}
                className="btn-outline"
                style={{ padding: '0.5rem' }}
                title="Join Room"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="12" x2="11" y2="12"></line>
                  <polyline points="22 4 22 12 14 12"></polyline>
                </svg>
              </button>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', borderLeft: '1px solid rgba(255,255,255,0.1)', paddingLeft: '1rem' }}>
              <button onClick={handleSave} className="btn-success">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                  <polyline points="17 21 17 13 7 13 7 21"></polyline>
                  <polyline points="7 3 7 8 15 8"></polyline>
                </svg>
                Save
              </button>

              {status && (
                <div className={`status-indicator ${
                  status === 'connected' ? 'status-success' : 
                  status === 'connecting' ? 'status-warning' : 'status-error'
                }`}>
                  {status}
                </div>
              )}
            </div>
            
            <button 
              onClick={session ? signOut : () => { setIsPublicRoom(false); window.history.pushState(null,'','/'); }}
              className="btn-outline"
              style={{ marginLeft: '1rem', borderLeft: '1px solid var(--glass-border)', paddingLeft: '1.5rem', borderRadius: 0, borderTop: 0, borderRight: 0, borderBottom: 0 }}
            >
              {session ? 'Sign Out' : 'Sign In'}
            </button>
          </div>
        )}
      </header>

      {shouldConnect ? (
        <div className="editor-wrapper">
          <Editor
            height="100%"
            width="100%"
            theme={isDarkMode ? "vs-dark" : "light"}
            onMount={handleEditorDidMount}
            defaultLanguage="javascript"
            options={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 14,
              minimap: { enabled: false },
              padding: { top: 20 },
              smoothScrolling: true,
              cursorBlinking: "smooth",
              renderValidationDecorations: "on",
              wordWrap: "on"
            }}
          />
        </div>
      ) : (
        <div className="auth-container">
          <div className="auth-card">
            <div className="auth-icon">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9"></path>
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
              </svg>
            </div>
            <h2>Welcome Back</h2>
            <p className="auth-subtitle">Log in to collaborate on code in real-time.</p>
            
            <form className="auth-form" onSubmit={(e) => e.preventDefault()}>
              <div className="input-group">
                <label>Email Address</label>
                <input 
                  type="email" 
                  placeholder="name@example.com" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="input-group">
                <label>Password</label>
                <input 
                  type="password" 
                  placeholder="••••••••" 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              
              {authError && <div className="auth-error">{authError}</div>}
              
              <div className="auth-actions">
                <button 
                  onClick={signIn}
                  className="btn-primary"
                >
                  Log In
                </button>
                <button 
                  onClick={signUp}
                  className="btn-outline"
                >
                  Sign Up
                </button>
              </div>

              <div style={{ marginTop: '1.5rem', paddingTop: '1.5rem', borderTop: '1px solid var(--card-border)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <p className="auth-subtitle" style={{marginBottom: 0}}>Or start collaborating instantly</p>
                <button 
                  onClick={handleCreatePublicRoom}
                  className="btn-outline"
                  style={{ width: '100%', borderColor: 'transparent', background: 'var(--btn-outline-hover-bg)' }}
                >
                  Create Public Session (No Auth)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
