const mongoose = require('mongoose');

const tokenBlacklistSchema = new mongoose.Schema({
  token: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  reason: {
    type: String,
    enum: ['logout', 'password_change', 'account_deactivated', 'security_breach', 'admin_action'],
    default: 'logout'
  },
  blacklistedAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  expiresAt: {
    type: Date,
    required: true,
    index: true
  }
});

// TTL Index - Auto-delete expired blacklisted tokens after they would have expired anyway
tokenBlacklistSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Compound index for faster lookups
tokenBlacklistSchema.index({ token: 1, userId: 1 });

// Static method to blacklist a token
tokenBlacklistSchema.statics.blacklistToken = async function(token, userId, reason = 'logout', expiresAt) {
  try {
    await this.create({
      token,
      userId,
      reason,
      expiresAt
    });
    return true;
  } catch (error) {
    console.error('Error blacklisting token:', error);
    return false;
  }
};

// Static method to check if token is blacklisted
tokenBlacklistSchema.statics.isBlacklisted = async function(token) {
  const blacklisted = await this.findOne({ token });
  return !!blacklisted;
};

// Static method to blacklist all user tokens (e.g., password change)
tokenBlacklistSchema.statics.blacklistAllUserTokens = async function(userId, reason = 'password_change') {
  try {
    // This is a marker to invalidate all tokens issued before this time
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days from now
    
    await this.create({
      token: `ALL_TOKENS_${userId}_${Date.now()}`,
      userId,
      reason,
      expiresAt,
      blacklistedAt: Date.now()
    });
    return true;
  } catch (error) {
    console.error('Error blacklisting all user tokens:', error);
    return false;
  }
};

module.exports = mongoose.model('TokenBlacklist', tokenBlacklistSchema);