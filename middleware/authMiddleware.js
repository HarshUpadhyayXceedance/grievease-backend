const jwt = require('jsonwebtoken');
const User = require('../models/User');
const TokenBlacklist = require('../models/TokenBlacklist');
const { getCache, setCache } = require('../config/redis');

/**
 * Protect routes - Verify JWT token with blacklist check
 */
const protect = async (req, res, next) => {
  let token;

  // Check for token in Authorization header
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      // Get token from header (format: "Bearer TOKEN")
      token = req.headers.authorization.split(' ')[1];

      // Check if token is blacklisted (with Redis cache)
      const cacheKey = `blacklist:${token}`;
      let isBlacklisted = await getCache(cacheKey);

      if (isBlacklisted === null) {
        // Not in cache, check database
        isBlacklisted = await TokenBlacklist.isBlacklisted(token);
        
        // Cache the result for 1 hour
        await setCache(cacheKey, isBlacklisted, 3600);
      }

      if (isBlacklisted) {
        return res.status(401).json({ 
          success: false,
          message: 'Token has been invalidated. Please login again.' 
        });
      }

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Check if all user tokens were blacklisted (password change, etc.)
      const allTokensBlacklistedKey = `ALL_TOKENS_${decoded.id}`;
      const allTokensBlacklisted = await TokenBlacklist.findOne({
        token: { $regex: `^${allTokensBlacklistedKey}` },
        blacklistedAt: { $gte: new Date(decoded.iat * 1000) } // Token issued before blacklist
      });

      if (allTokensBlacklisted) {
        return res.status(401).json({ 
          success: false,
          message: 'Session expired due to security update. Please login again.' 
        });
      }

      // Get user from token (exclude password)
      req.user = await User.findById(decoded.id).select('-password');

      if (!req.user) {
        return res.status(401).json({ 
          success: false,
          message: 'User not found' 
        });
      }

      if (!req.user.isActive) {
        return res.status(401).json({ 
          success: false,
          message: 'Account is deactivated' 
        });
      }

      // Store token in request for potential blacklisting
      req.token = token;
      req.tokenExpiry = new Date(decoded.exp * 1000);

      // Update last login time (non-blocking)
      User.findByIdAndUpdate(
        req.user._id, 
        { lastLogin: Date.now() },
        { new: false }
      ).catch(err => console.error('Error updating last login:', err));

      next();
    } catch (error) {
      console.error('Token verification error:', error.message);
      
      if (error.name === 'JsonWebTokenError') {
        return res.status(401).json({ 
          success: false,
          message: 'Invalid token' 
        });
      }
      
      if (error.name === 'TokenExpiredError') {
        return res.status(401).json({ 
          success: false,
          message: 'Token expired. Please login again' 
        });
      }

      return res.status(401).json({ 
        success: false,
        message: 'Not authorized, token failed' 
      });
    }
  }

  if (!token) {
    return res.status(401).json({ 
      success: false,
      message: 'Not authorized, no token provided' 
    });
  }
};

/**
 * Middleware to check if user is Government Official
 */
const isGovernmentOfficial = (req, res, next) => {
  if (req.user && req.user.signInType === 'Government Official') {
    next();
  } else {
    res.status(403).json({ 
      success: false,
      message: 'Access denied. Government Officials only.' 
    });
  }
};

/**
 * Middleware to check if user is Community member or higher
 */
const isCommunityOrHigher = (req, res, next) => {
  if (
    req.user && 
    (req.user.signInType === 'Community' || 
     req.user.signInType === 'Government Official')
  ) {
    next();
  } else {
    res.status(403).json({ 
      success: false,
      message: 'Access denied. Community members or Government Officials only.' 
    });
  }
};

/**
 * Middleware to verify ownership of a resource
 */
const verifyOwnership = (Model, resourceIdParam = 'id') => {
  return async (req, res, next) => {
    try {
      const resourceId = req.params[resourceIdParam];
      const resource = await Model.findById(resourceId);

      if (!resource) {
        return res.status(404).json({
          success: false,
          message: 'Resource not found'
        });
      }

      // Check if user owns the resource
      if (resource.user.toString() !== req.user._id.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to access this resource'
        });
      }

      // Attach resource to request for use in controller
      req.resource = resource;
      next();
    } catch (error) {
      console.error('Ownership verification error:', error);
      res.status(500).json({
        success: false,
        message: 'Error verifying ownership'
      });
    }
  };
};

/**
 * Optional authentication - Doesn't fail if no token
 * Used for public routes that may benefit from user context
 */
const optionalAuth = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      
      // Check blacklist
      const isBlacklisted = await TokenBlacklist.isBlacklisted(token);
      if (!isBlacklisted) {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.user = await User.findById(decoded.id).select('-password');
      }
    } catch (error) {
      // Continue without user if token is invalid
      req.user = null;
    }
  }

  next();
};

module.exports = { 
  protect, 
  isGovernmentOfficial, 
  isCommunityOrHigher,
  verifyOwnership,
  optionalAuth 
};