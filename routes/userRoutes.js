const express = require('express');
const {
  getUserProfile,
  updateUserProfile,
  changePassword,
  deactivateAccount,
  reactivateAccount
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// Protected routes (user can only access their own data)
router.route('/profile')
  .get(protect, getUserProfile)
  .put(protect, updateUserProfile);

router.put('/change-password', protect, changePassword);
router.put('/deactivate', protect, deactivateAccount);

// Public route for reactivation
router.put('/reactivate', reactivateAccount);

module.exports = router;