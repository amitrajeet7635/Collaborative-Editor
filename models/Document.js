import mongoose from 'mongoose';

const DocumentSchema = new mongoose.Schema({
  roomId: {
    type: String,
    required: true,
    unique: true,
    index: true,
  },
  content: {
    type: String,
    default: '',
  },
  language: {
    type: String,
    default: 'javascript',
  },
  yDocState: {
    type: Buffer,
    required: false,
  },
  lastModified: {
    type: Date,
    default: Date.now,
  },
  createdBy: {
    type: String,
    required: false,
  },
  collaborators: [{
    userId: String,
    lastActive: Date,
  }],
}, {
  timestamps: true,
});

// Update lastModified on save
DocumentSchema.pre('save', function(next) {
  this.lastModified = Date.now();
  next();
});

const Document = mongoose.model('Document', DocumentSchema);

export default Document;
