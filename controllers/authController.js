const User = require('../models/User');
const TokenBlacklist = require('../models/TokenBlacklist');
const generateToken = require('../utils/generateToken');
const jwt = require('jsonwebtoken');


const register = async (req, res) => {
  try {
    const { name, email, password, phoneNumber, address, signInType } = req.body;

    // Validation
    if (!name || !email || !password || !phoneNumber || !address || !signInType) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required fields'
      });
    }

    // Additional validation
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 8 characters long'
      });
    }

    // Check if user already exists
    const userExists = await User.findOne({ email: email.toLowerCase() });

    if (userExists) {
      return res.status(400).json({
        success: false,
        message: 'User already exists with this email'
      });
    }

    // Create user
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password,
      phoneNumber,
      address,
      signInType
    });

    if (user) {
      // Log registration for security audit
      console.log(`✅ New user registered: ${user.email} (${user.signInType})`);

      res.status(201).json({
        success: true,
        data: {
          _id: user._id,
          name: user.name,
          email: user.email,
          phoneNumber: user.phoneNumber,
          address: user.address,
          signInType: user.signInType,
          token: generateToken(user._id)
        },
        message: 'Registration successful'
      });
    }
  } catch (error) {
    console.error('Register error:', error);

    // Handle mongoose validation errors
    if (error.name === 'ValidationError') {
      const messages = Object.values(error.errors).map(err => err.message);
      return res.status(400).json({
        success: false,
        message: messages.join(', ')
      });
    }

    res.status(500).json({
      success: false,
      message: 'Registration failed. Please try again.'
    });
  }
};

/**
 * @desc    Login user
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validation
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Please provide email and password'
      });
    }

    // Find user and include password for comparison
    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

    if (!user) {
      // Don't reveal whether email exists for security
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Check if account is active
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account has been deactivated. Please contact support.'
      });
    }

    // Verify password
    const isPasswordCorrect = await user.matchPassword(password);

    if (!isPasswordCorrect) {
      // Log failed login attempt
      console.warn(`⚠️ Failed login attempt for: ${email}`);

      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Update last login
    user.lastLogin = Date.now();
    await user.save({ validateBeforeSave: false });

    // Log successful login
    console.log(`✅ User logged in: ${user.email} (${user.signInType})`);

    res.json({
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        phoneNumber: user.phoneNumber,
        address: user.address,
        signInType: user.signInType,
        token: generateToken(user._id)
      },
      message: 'Login successful'
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed. Please try again.'
    });
  }
};

/**
 * @desc    Get current user
 * @route   GET /api/auth/me
 * @access  Private
 */
const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    console.error('Get me error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch user data'
    });
  }
};

/**
 * @desc    Logout user (blacklist token)
 * @route   POST /api/auth/logout
 * @access  Private
 */
const logout = async (req, res) => {
  try {
    const token = req.token; // Token stored in request by protect middleware
    const userId = req.user._id;
    const tokenExpiry = req.tokenExpiry;

    // Blacklist the current token
    await TokenBlacklist.blacklistToken(token, userId, 'logout', tokenExpiry);

    // Log logout
    console.log(`👋 User logged out: ${req.user.email}`);

    res.json({
      success: true,
      message: 'Logged out successfully'
    });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Logout failed'
    });
  }
};

/**
 * @desc    Logout from all devices (blacklist all tokens)
 * @route   POST /api/auth/logout-all
 * @access  Private
 */
const logoutAll = async (req, res) => {
  try {
    const userId = req.user._id;

    // Blacklist all user tokens
    await TokenBlacklist.blacklistAllUserTokens(userId, 'logout_all_devices');

    // Log action
    console.log(`👋 User logged out from all devices: ${req.user.email}`);

    res.json({
      success: true,
      message: 'Logged out from all devices successfully'
    });
  } catch (error) {
    console.error('Logout all error:', error);
    res.status(500).json({
      success: false,
      message: 'Logout from all devices failed'
    });
  }
};

/**
 * @desc    Verify token (for frontend to check if token is still valid)
 * @route   POST /api/auth/verify-token
 * @access  Public
 */
const verifyToken = async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: 'Token is required'
      });
    }

    // Check if token is blacklisted
    const isBlacklisted = await TokenBlacklist.isBlacklisted(token);
    if (isBlacklisted) {
      return res.status(401).json({
        success: false,
        message: 'Token is invalid',
        isValid: false
      });
    }

    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Check if user still exists and is active
    const user = await User.findById(decoded.id);
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Token is invalid',
        isValid: false
      });
    }

    res.json({
      success: true,
      message: 'Token is valid',
      isValid: true,
      expiresAt: new Date(decoded.exp * 1000)
    });
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Token expired',
        isValid: false
      });
    }

    res.status(401).json({
      success: false,
      message: 'Token is invalid',
      isValid: false
    });
  }
};

module.exports = {
  register,
  login,
  getMe,
  logout,
  logoutAll,
  verifyToken
};
