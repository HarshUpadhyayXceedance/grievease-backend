const mongoose = require('mongoose');

const grievanceSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  name: {
    type: String,
    required: [true, 'Please provide your name'],
    trim: true
  },
  street: {
    type: String,
    required: [true, 'Please provide street address'],
    trim: true
  },
  locality: {
    type: String,
    required: [true, 'Please provide locality'],
    trim: true,
    index: true // For locality-based queries
  },
  city: {
    type: String,
    required: [true, 'Please provide city'],
    trim: true
  },
  state: {
    type: String,
    required: [true, 'Please provide state'],
    trim: true
  },
  department: {
    type: String,
    enum: {
      values: ['Water-Works', 'RoadWays', 'Electricity', 'Waste', 'Law-Enforcement', 'Miscellaneous'],
      message: 'Invalid department'
    },
    required: [true, 'Please select a department'],
    index: true // For department-based queries
  },
  description: {
    type: String,
    required: [true, 'Please provide grievance description'],
    maxlength: [2000, 'Description cannot exceed 2000 characters']
  },
  phoneNumber: {
    type: String,
    required: [true, 'Please provide phone number']
  },
  image: {
    type: String, // Base64 encoded image
    required: [true, 'Please upload an image']
  },
  upvotes: {
    type: Number,
    default: 0,
    min: 0
  },
  upvotedBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  status: {
    type: String,
    enum: {
      values: ['pending', 'In process', 'solved'],
      message: 'Invalid status'
    },
    default: 'pending',
    index: true // For status-based filtering
  },
  solvedOn: {
    type: Date
  },
  solvedImage: {
    type: String // Base64 encoded image of solved grievance
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'medium'
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: -1 // Descending index for recent queries
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Compound indexes for complex queries
grievanceSchema.index({ user: 1, status: 1 });
grievanceSchema.index({ department: 1, status: 1 });
grievanceSchema.index({ locality: 1, status: 1 });
grievanceSchema.index({ status: 1, createdAt: -1 });
grievanceSchema.index({ upvotes: -1 }); // For sorting by popularity

// Text index for search functionality
grievanceSchema.index({ 
  description: 'text', 
  locality: 'text', 
  department: 'text' 
});

// Update 'updatedAt' on save
grievanceSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// Virtual for determining if grievance is recent (within 7 days)
grievanceSchema.virtual('isRecent').get(function() {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  return this.createdAt > weekAgo;
});

// Virtual for calculating days since creation
grievanceSchema.virtual('daysOld').get(function() {
  const diffTime = Math.abs(Date.now() - this.createdAt);
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
});

// Method to check if user has upvoted
grievanceSchema.methods.hasUpvoted = function(userId) {
  return this.upvotedBy.some(id => id.equals(userId));
};

// Static method to get grievances by multiple statuses
grievanceSchema.statics.findByStatuses = function(statuses) {
  return this.find({ status: { $in: statuses } });
};

// Ensure virtuals are included in JSON
grievanceSchema.set('toJSON', { virtuals: true });
grievanceSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Grievance', grievanceSchema);