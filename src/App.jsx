import { useRef, useState, useEffect } from 'react'
import { SignedIn, SignedOut, SignInButton, UserButton, useUser } from "@clerk/clerk-react"
import Editor from "@monaco-editor/react"
import { useSocketIO } from './hooks/useSocketIO'

function App() {
  const editorRef = useRef(null);
  const { user } = useUser();
  const [roomId, setRoomId] = useState('default-room');
  const [inputRoomId, setInputRoomId] = useState('');
  const [saveStatus, setSaveStatus] = useState('');

  // Initialize Socket.IO connection with room ID
  const { socket, manualSave } = useSocketIO(editorRef, user ? roomId : null);

  // Listen for save events
  useEffect(() => {
    if (!socket) return;

    socket.on('save-success', (data) => {
      setSaveStatus(`✓ Saved at ${new Date(data.timestamp).toLocaleTimeString()}`);
      setTimeout(() => setSaveStatus(''), 3000);
    });

    socket.on('save-error', (error) => {
      setSaveStatus('✗ Save failed');
      setTimeout(() => setSaveStatus(''), 3000);
    });

    return () => {
      socket.off('save-success');
      socket.off('save-error');
    };
  }, [socket]);

  const handleSave = () => {
    setSaveStatus('Saving...');
    manualSave();
  };

  function handleEditorDidMount(editor, monaco) {
    editorRef.current = editor;
  }

  const handleJoinRoom = () => {
    if (inputRoomId.trim()) {
      setRoomId(inputRoomId.trim());
    }
  };

  return (
    <div>
      <header style={{ 
        padding: '1rem', 
        backgroundColor: '#1e1e1e', 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center' 
      }}>
        <h1 style={{ color: '#fff', margin: 0 }}>Collaborative Code Editor</h1>
        <SignedIn>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <input
                type="text"
                placeholder="Enter room ID"
                value={inputRoomId}
                onChange={(e) => setInputRoomId(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleJoinRoom()}
                style={{
                  padding: '0.5rem',
                  backgroundColor: '#2d2d2d',
                  color: '#fff',
                  border: '1px solid #444',
                  borderRadius: '4px'
                }}
              />
              <button
                onClick={handleJoinRoom}
                style={{
                  padding: '0.5rem 1rem',
                  backgroundColor: '#007acc',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                Join Room
              </button>
              <span style={{ color: '#888', fontSize: '0.9rem' }}>
                Room: <strong style={{ color: '#fff' }}>{roomId}</strong>
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <button
                onClick={handleSave}
                style={{
                  padding: '0.5rem 1rem',
                  backgroundColor: '#28a745',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontWeight: 'bold'
                }}
              >
                💾 Save
              </button>
              {saveStatus && (
                <span style={{ 
                  color: saveStatus.includes('✓') ? '#28a745' : saveStatus.includes('✗') ? '#dc3545' : '#ffc107',
                  fontSize: '0.9rem',
                  fontWeight: 'bold'
                }}>
                  {saveStatus}
                </span>
              )}
            </div>
            <UserButton />
          </div>
        </SignedIn>
        <SignedOut>
          <SignInButton mode="modal" />
        </SignedOut>
      </header>
      <SignedIn>
        <Editor
          height="calc(100vh - 70px)"
          width="100vw"
          theme="vs-dark"
          onMount={handleEditorDidMount}
          defaultLanguage="javascript"
        />
      </SignedIn>
      <SignedOut>
        <div style={{ 
          display: 'flex', 
          justifyContent: 'center', 
          alignItems: 'center', 
          height: 'calc(100vh - 70px)',
          color: '#fff',
          backgroundColor: '#1e1e1e'
        }}>
          <div style={{ textAlign: 'center' }}>
            <h2>Please sign in to access the collaborative editor</h2>
            <SignInButton mode="modal">
              <button style={{ 
                padding: '0.75rem 1.5rem', 
                fontSize: '1rem',
                cursor: 'pointer',
                backgroundColor: '#007acc',
                color: '#fff',
                border: 'none',
                borderRadius: '4px'
              }}>
                Sign In
              </button>
            </SignInButton>
          </div>
        </div>
      </SignedOut>
    </div>
  )
}

export default App
