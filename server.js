import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import * as Y from 'yjs';
import { networkInterfaces } from 'os';
import dotenv from 'dotenv';
import connectDB from './config/db.js';
import Document from './models/Document.js';

// Load environment variables
dotenv.config();

// Connect to MongoDB
connectDB();

const app = express();
const server = createServer(app);

// Middleware
app.use(express.json());

// Configure CORS - Allow all origins for local network access
app.use(cors({
  origin: true,
  credentials: true
}));

// Health check endpoint
app.get('/', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Collaborative Code Editor Server',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    endpoints: {
      health: '/',
      documents: '/api/documents',
      document: '/api/documents/:roomId',
      websocket: 'ws://localhost:3001'
    }
  });
});

// REST API Endpoints
// Get all documents
app.get('/api/documents', async (req, res) => {
  try {
    const docs = await Document.find().select('roomId content language lastModified createdAt').sort({ lastModified: -1 });
    res.json(docs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get specific document
app.get('/api/documents/:roomId', async (req, res) => {
  try {
    const doc = await Document.findOne({ roomId: req.params.roomId });
    if (!doc) {
      return res.status(404).json({ error: 'Document not found' });
    }
    res.json(doc);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete document
app.delete('/api/documents/:roomId', async (req, res) => {
  try {
    await Document.findOneAndDelete({ roomId: req.params.roomId });
    res.json({ message: 'Document deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Initialize Socket.IO with CORS
const io = new Server(server, {
  cors: {
    origin: true,
    methods: ['GET', 'POST'],
    credentials: true
  }
});

// Store documents for different rooms
const documents = new Map();

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('join-room', async (roomId) => {
    socket.join(roomId);
    console.log(`Client ${socket.id} joined room: ${roomId}`);

    // Initialize document for room if it doesn't exist in memory
    if (!documents.has(roomId)) {
      const doc = new Y.Doc();
      documents.set(roomId, doc);

      // Load document from MongoDB if it exists
      try {
        const dbDoc = await Document.findOne({ roomId });
        if (dbDoc && dbDoc.yDocState) {
          // Apply saved state to YJS document
          Y.applyUpdate(doc, dbDoc.yDocState);
          console.log(`Loaded document from DB for room: ${roomId}`);
        } else {
          // Create new document in DB
          await Document.create({ roomId });
          console.log(`Created new document in DB for room: ${roomId}`);
        }
      } catch (error) {
        console.error('Error loading document from DB:', error);
      }
    }

    const doc = documents.get(roomId);

    // Send current document state to the new client
    const state = Y.encodeStateAsUpdate(doc);
    socket.emit('sync-document', state);

    // Listen for updates from this client
    socket.on('update', async (update) => {
      // Apply update to server's document
      Y.applyUpdate(doc, new Uint8Array(update));
      
      const currentText = doc.getText('monaco').toString();
      console.log(`Update received for room ${roomId}, current length: ${currentText.length}`);
      
      // Broadcast to all other clients in the room
      socket.to(roomId).emit('update', update);

      // Save to MongoDB (debounced)
      await saveDocumentToDB(roomId, doc);
    });

    // Handle awareness updates (cursor position, selection, etc.)
    socket.on('awareness-update', (update) => {
      socket.to(roomId).emit('awareness-update', update);
    });
  });

  // Handle manual save request
  socket.on('manual-save', async (roomId) => {
    console.log(`Manual save requested for room: ${roomId}`);
    const doc = documents.get(roomId);
    if (doc) {
      try {
        const yDocState = Buffer.from(Y.encodeStateAsUpdate(doc));
        const yText = doc.getText('monaco');
        const text = yText.toString();

        console.log(`YJS Text content length: ${text.length}`);
        console.log(`YJS Text preview: ${text.substring(0, 100)}...`);

        const savedDoc = await Document.findOneAndUpdate(
          { roomId },
          { 
            yDocState,
            content: text,
            lastModified: new Date()
          },
          { upsert: true, new: true }
        );

        socket.emit('save-success', { 
          roomId, 
          length: text.length,
          timestamp: savedDoc.lastModified 
        });
        console.log(`Manual save completed for room: ${roomId} (${text.length} chars)`);
      } catch (error) {
        console.error('Error in manual save:', error);
        socket.emit('save-error', { error: error.message });
      }
    }
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

const PORT = process.env.PORT || 3001;

// Debounce map for saving documents
const savingTimeouts = new Map();

// Function to save document to MongoDB with debouncing
async function saveDocumentToDB(roomId, doc) {
  // Clear existing timeout for this room
  if (savingTimeouts.has(roomId)) {
    clearTimeout(savingTimeouts.get(roomId));
  }

  // Set new timeout (save after 2 seconds of no changes)
  const timeout = setTimeout(async () => {
    try {
      const yDocState = Buffer.from(Y.encodeStateAsUpdate(doc));
      const yText = doc.getText('monaco');
      const text = yText.toString();

      console.log(`Auto-save: Room ${roomId}, Content length: ${text.length}`);
      console.log(`Content preview: ${text.substring(0, 100)}...`);

      await Document.findOneAndUpdate(
        { roomId },
        { 
          yDocState,
          content: text,
          lastModified: new Date()
        },
        { upsert: true, new: true }
      );

      console.log(`Document auto-saved to DB for room: ${roomId} (${text.length} chars)`);
    } catch (error) {
      console.error('Error saving document to DB:', error);
    }
  }, 2000); // 2 second debounce

  savingTimeouts.set(roomId, timeout);
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Socket.IO server running on port ${PORT}`);
  console.log(`Local: http://localhost:${PORT}`);
  console.log(`Network: http://${getLocalIPAddress()}:${PORT}`);
});

// Helper function to get local IP address
function getLocalIPAddress() {
  const nets = networkInterfaces();
  
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      // Skip internal and non-IPv4 addresses
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}
