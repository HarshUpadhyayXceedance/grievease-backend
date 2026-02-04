const express = require('express');
const {
  createGrievance,
  getAllGrievances,
  getMyGrievances,
  getGrievancesByStatus,
  getSolvedGrievances,
  getGrievancesByDepartment,
  upvoteGrievance,
  updateGrievanceStatus,
  deleteGrievance,
  getGrievanceStats,
  searchGrievances
} = require('../controllers/grievanceController');
const { protect, isGovernmentOfficial } = require('../middleware/authMiddleware');
const {
  grievanceCreateLimiter,
  upvoteLimiter,
  statusUpdateLimiter
} = require('../middleware/rateLimiter');

const router = express.Router();

// Public/User routes
router.post('/', protect, grievanceCreateLimiter, createGrievance);
router.get('/', protect, getAllGrievances);
router.get('/my-grievances', protect, getMyGrievances);
router.get('/solved', protect, getSolvedGrievances);
router.get('/stats', protect, getGrievanceStats);
router.get('/search', protect, searchGrievances);
router.get('/department/:department', protect, getGrievancesByDepartment);
router.put('/:id/upvote', protect, upvoteLimiter, upvoteGrievance);
router.delete('/:id', protect, deleteGrievance);

// Government Official routes
router.get('/status/:status', protect, isGovernmentOfficial, getGrievancesByStatus);
router.put('/:id/status', protect, isGovernmentOfficial, statusUpdateLimiter, updateGrievanceStatus);

module.exports = router;