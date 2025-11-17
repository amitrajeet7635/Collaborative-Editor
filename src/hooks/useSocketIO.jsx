import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import * as Y from 'yjs';
import { MonacoBinding } from 'y-monaco';

const SOCKET_SERVER_URL = import.meta.env.VITE_SOCKET_SERVER_URL || 'http://localhost:3001';

export function useSocketIO(editorRef, roomId) {
  const socketRef = useRef(null);
  const docRef = useRef(null);
  const providerRef = useRef(null);
  const bindingRef = useRef(null);

  const manualSave = () => {
    if (socketRef.current && roomId) {
      socketRef.current.emit('manual-save', roomId);
      console.log('Manual save triggered for room:', roomId);
    }
  };

  useEffect(() => {
    if (!editorRef.current || !roomId) return;

    // Initialize YJS document
    docRef.current = new Y.Doc();
    const yText = docRef.current.getText('monaco');

    // Connect to Socket.IO server
    socketRef.current = io(SOCKET_SERVER_URL, {
      transports: ['websocket', 'polling'],
    });

    const socket = socketRef.current;

    // Join room
    socket.emit('join-room', roomId);

    // Listen for save confirmation
    socket.on('save-success', (data) => {
      console.log('Document saved successfully:', data);
    });

    socket.on('save-error', (error) => {
      console.error('Error saving document:', error);
    });

    // Handle initial sync
    socket.on('sync-document', (state) => {
      Y.applyUpdate(docRef.current, new Uint8Array(state));
    });

    // Handle incoming updates
    socket.on('update', (update) => {
      Y.applyUpdate(docRef.current, new Uint8Array(update));
    });

    // Send local updates to server
    const updateHandler = (update, origin) => {
      if (origin !== socket) {
        socket.emit('update', Array.from(update));
      }
    };
    docRef.current.on('update', updateHandler);

    // Create Monaco binding
    bindingRef.current = new MonacoBinding(
      yText,
      editorRef.current.getModel(),
      new Set([editorRef.current]),
      null // We'll handle awareness separately if needed
    );

    console.log('Socket.IO provider initialized for room:', roomId);

    // Cleanup
    return () => {
      if (bindingRef.current) {
        bindingRef.current.destroy();
      }
      if (docRef.current) {
        docRef.current.off('update', updateHandler);
        docRef.current.destroy();
      }
      if (socket) {
        socket.disconnect();
      }
    };
  }, [editorRef, roomId]);

  return {
    socket: socketRef.current,
    doc: docRef.current,
    manualSave,
  };
}
