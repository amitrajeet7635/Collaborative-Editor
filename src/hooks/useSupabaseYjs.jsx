import { useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import { MonacoBinding } from 'y-monaco';
import { supabase } from '../supabaseClient';
import { encodeStateAsUpdate, applyUpdate } from 'yjs';
import * as awarenessProtocol from 'y-protocols/awareness';

export function useSupabaseYjs(editorRef, roomId, userProvider = 'Anonymous') {
  const docRef = useRef(null);
  const bindingRef = useRef(null);
  const channelRef = useRef(null);
  const awarenessRef = useRef(null);
  const connectedRef = useRef(false);
  const [status, setStatus] = useState('disconnected');

  useEffect(() => {
    if (!editorRef?.current || !roomId) {
      if (status !== 'disconnected') setStatus('disconnected');
      return;
    }

    setStatus('connecting');
    connectedRef.current = false;

    // Initialize YJS document & awareness
    docRef.current = new Y.Doc();
    const yText = docRef.current.getText('monaco');
    awarenessRef.current = new awarenessProtocol.Awareness(docRef.current);

    // Set local awareness state (name, color, etc for cursor)
    const randomColor = '#' + Math.floor(Math.random()*16777215).toString(16);
    awarenessRef.current.setLocalStateField('user', {
      name: userProvider,
      color: randomColor.padEnd(7, '0') // ensure valid hex
    });

    // Attempt to load initial document from database first
    supabase.from('documents').select('content').eq('id', roomId).single().then(({ data, error }) => {
      if (!error && data && data.content && yText.toString() === '') {
        yText.insert(0, data.content);
      }
    }).catch(console.error);

    // Create Supabase Channel for the room
    const channel = supabase.channel(`room:${roomId}`, {
      config: {
        broadcast: { ack: false },
      },
    });
    channelRef.current = channel;

    // Handle incoming doc updates
    channel.on('broadcast', { event: 'update' }, ({ payload }) => {
      try {
        const update = new Uint8Array(payload.update);
        applyUpdate(docRef.current, update, 'supabase');
      } catch (err) {
        console.error('Error applying update:', err);
      }
    });

    // Handle initial DB state sync request from newcomer
    channel.on('broadcast', { event: 'request-sync' }, () => {
      if (connectedRef.current) {
        const stateVector = encodeStateAsUpdate(docRef.current);
        channel.send({
          type: 'broadcast',
          event: 'update',
          payload: { update: Array.from(stateVector) },
        });
        
        // Also send awareness state
        const numClients = Array.from(awarenessRef.current.getStates().keys());
        if (numClients.length > 0) {
           const awarenessState = awarenessProtocol.encodeAwarenessUpdate(awarenessRef.current, numClients);
           channel.send({
             type: 'broadcast',
             event: 'awareness',
             payload: { update: Array.from(awarenessState) }
           });
        }
      }
    });

    // Handle incoming awareness (cursor) updates
    channel.on('broadcast', { event: 'awareness' }, ({ payload }) => {
      try {
        const update = new Uint8Array(payload.update);
        awarenessProtocol.applyAwarenessUpdate(awarenessRef.current, update, 'supabase');
      } catch (err) {
        console.error('Error applying awareness:', err);
      }
    });

    channel.subscribe((statusEvent) => {
      if (statusEvent === 'SUBSCRIBED') {
        connectedRef.current = true;
        setStatus('connected');
        
        // Request the active state from any present peers
        channel.send({
          type: 'broadcast',
          event: 'request-sync',
          payload: {}
        });

        // Broadcast initial awareness state
        const numClients = Array.from(awarenessRef.current.getStates().keys());
        if (numClients.length > 0) {
           const awarenessState = awarenessProtocol.encodeAwarenessUpdate(awarenessRef.current, numClients);
           channel.send({
             type: 'broadcast',
             event: 'awareness',
             payload: { update: Array.from(awarenessState) }
           });
        }
      } else {
        connectedRef.current = false;
        setStatus(statusEvent.toLowerCase());
      }
    });

    // Handle local doc updates and broadcast them
    const updateHandler = (update, origin) => {
      if (origin !== 'supabase' && connectedRef.current) {
        channel.send({
          type: 'broadcast',
          event: 'update',
          payload: { update: Array.from(update) },
        });
      }
    };
    docRef.current.on('update', updateHandler);

    // Handle local awareness updates and broadcast them
    const awarenessHandler = ({ added, updated, removed }, origin) => {
      if (origin !== 'supabase' && connectedRef.current) {
        const changedClients = added.concat(updated, removed);
        const encodedAwarenessState = awarenessProtocol.encodeAwarenessUpdate(awarenessRef.current, changedClients);
        channel.send({
          type: 'broadcast',
          event: 'awareness',
          payload: { update: Array.from(encodedAwarenessState) }
        });
      }
    };
    awarenessRef.current.on('update', awarenessHandler);

    // Create Monaco binding with Awareness
    bindingRef.current = new MonacoBinding(
      yText,
      editorRef.current.getModel(),
      new Set([editorRef.current]),
      awarenessRef.current
    );

    console.log('Supabase Realtime Yjs initialized for room:', roomId);

    // Cleanup
    return () => {
      connectedRef.current = false;
      if (bindingRef.current) {
        bindingRef.current.destroy();
      }
      if (docRef.current) {
        docRef.current.off('update', updateHandler);
        docRef.current.destroy();
      }
      if (awarenessRef.current) {
        awarenessRef.current.off('update', awarenessHandler);
        awarenessRef.current.destroy();
      }
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
      }
    };
  }, [editorRef, roomId, userProvider]);

  const manualSave = async () => {
    if (!docRef.current) return;
    const text = docRef.current.getText('monaco').toString();
    try {
      await supabase
        .from('documents')
        .upsert({ id: roomId, content: text, updated_at: new Date() });
      console.log('Manual save completed');
    } catch (err) {
      console.error('Error during manual save', err);
    }
  };

  return {
    doc: docRef.current,
    status,
    manualSave,
  };
}
