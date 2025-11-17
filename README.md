# Collaborative Code Editor

A real-time collaborative code editor built with React, Monaco Editor, Socket.IO, YJS, MongoDB, and Clerk authentication.

## Features

- 🔐 **Authentication**: Secure authentication with Clerk
- 🔄 **Real-time Collaboration**: Multiple users can edit the same document simultaneously using Socket.IO and YJS
- 💾 **Persistent Storage**: All documents automatically saved to MongoDB Atlas
- 💻 **Monaco Editor**: Full-featured code editor with syntax highlighting
- 🏠 **Room System**: Join different rooms to collaborate with specific groups
- 🌐 **Cross-Device Support**: Works across devices on local network or deployed

## Installation

1. Install dependencies:
```bash
npm install
```

2. Set up MongoDB Atlas:
   - Follow the detailed guide in `MONGODB_SETUP.md`
   - Get your MongoDB connection string from [MongoDB Atlas](https://cloud.mongodb.com)

3. Set up environment variables:
   - Copy `.env.example` to `.env`
   - Add your Clerk publishable key
   - Add your MongoDB Atlas connection string

## Running the Application

### Option 1: Run both server and client together
```bash
npm run dev:all
```

### Option 2: Run separately
```bash
# Terminal 1 - Start the Socket.IO server
npm run server

# Terminal 2 - Start the Vite dev server
npm run dev
```

## How It Works

1. **Authentication**: Users must sign in with Clerk before accessing the editor
2. **Room Selection**: Enter a room ID to join a specific collaboration session
3. **Real-time Sync**: All changes are synchronized in real-time via Socket.IO
4. **YJS CRDT**: Conflict-free document merging ensures consistent state across all clients
5. **Auto-Save**: Documents are automatically saved to MongoDB after 2 seconds of inactivity
6. **Persistence**: When you rejoin a room, your previous work is loaded from MongoDB

## Architecture

- **Frontend**: React + Vite + Monaco Editor
- **Backend**: Node.js + Express + Socket.IO
- **Database**: MongoDB Atlas (Cloud NoSQL Database)
- **CRDT**: YJS for conflict-free collaborative editing
- **Auth**: Clerk for user authentication
- **Real-time**: Socket.IO for bidirectional communication

## Tech Stack

- React 18
- Monaco Editor
- Socket.IO (Client & Server)
- YJS (CRDT)
- MongoDB + Mongoose
- Clerk (Authentication)
- Express
- Vite

## API Endpoints

The server provides REST API endpoints for document management:

- `GET /api/documents` - Get all saved documents
- `GET /api/documents/:roomId` - Get a specific document
- `DELETE /api/documents/:roomId` - Delete a document

## Environment Variables

- `VITE_CLERK_PUBLISHABLE_KEY`: Your Clerk publishable key
- `VITE_SOCKET_SERVER_URL`: Socket.IO server URL (default: http://localhost:3001)
- `MONGODB_URI`: MongoDB Atlas connection string

## Development

The application runs on:
- Frontend: `http://localhost:5173` (or 5174 if 5173 is in use)
- Socket.IO Server: `http://localhost:3001`
- MongoDB: Cloud-hosted on MongoDB Atlas

## Data Persistence

- **Auto-Save**: Content is saved to MongoDB 2 seconds after the last edit
- **Load on Join**: When joining a room, existing content is loaded from MongoDB
- **YJS State**: Both the text content and YJS CRDT state are stored
- **View Data**: Use MongoDB Atlas dashboard to browse saved documents
