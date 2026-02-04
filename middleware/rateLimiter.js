const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

/**
 * General API Rate Limiter
 */
const generalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many requests. Please try again later.',
      retryAfter: req.rateLimit.resetTime
    });
  }
});

/**
 * Strict Rate Limiter for Authentication Routes
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    message: 'Too many login/register attempts. Please try again after 15 minutes.'
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many authentication attempts. Please try again later.',
      retryAfter: Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000 / 60) + ' minutes'
    });
  }
});

/**
 * Moderate Rate Limiter for Grievance Creation
 */
const grievanceCreateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: {
    success: false,
    message: 'You have reached the maximum number of grievances for this hour.'
  },
  keyGenerator: (req) => {
    return req.user ? req.user._id.toString() : ipKeyGenerator(req);
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: 'Maximum grievances limit reached. Please try again in an hour.',
      retryAfter: Math.ceil((req.rateLimit.resetTime - Date.now()) / 1000 / 60) + ' minutes'
    });
  }
});

/**
 * Upvote Rate Limiter
 */
const upvoteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  keyGenerator: (req) => {
    return req.user ? req.user._id.toString() : ipKeyGenerator(req);
  },
  message: {
    success: false,
    message: 'Too many upvotes. Please slow down.'
  }
});

/**
 * Status Update Rate Limiter (for Government Officials)
 */
const statusUpdateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: (req) => {
    return req.user ? req.user._id.toString() : ipKeyGenerator(req);
  },
  message: {
    success: false,
    message: 'Too many status updates. Please slow down.'
  }
});

module.exports = {
  generalLimiter,
  authLimiter,
  grievanceCreateLimiter,
  upvoteLimiter,
  statusUpdateLimiter
};
