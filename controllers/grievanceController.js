const Grievance = require('../models/Grievance');

const createGrievance = async (req, res) => {
  try {
    const grievanceData = {
      user: req.user._id,
      name: req.body.name,
      street: req.body.street,
      locality: req.body.locality,
      city: req.body.city,
      state: req.body.state,
      department: req.body.department,
      description: req.body.description,
      phoneNumber: req.body.phoneNumber,
      image: req.body.image,
      createdAt: new Date(),
      updatedAt: new Date(),
      status: 'pending',
      upvotes: 0,
      upvotedBy: [],
    };

    const grievance = await Grievance.create(grievanceData);

    res.status(201).json({
      success: true,
      data: grievance,
      message: 'Grievance created successfully',
    });
  } catch (error) {
    console.error('Create grievance error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


const getAllGrievances = async (req, res) => {
  try {
    const { page = 1, limit = 20, department, locality, sortBy = 'createdAt' } = req.query;

    const query = { status: { $ne: 'solved' } };

    if (department) query.department = department;
    if (locality) query.locality = new RegExp(locality, 'i');

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const grievances = await Grievance.find(query)
      .populate('user', 'name email')
      .sort({ [sortBy]: -1 })
      .limit(parseInt(limit))
      .skip(skip)
      .lean();

    const total = await Grievance.countDocuments(query);

    res.json({
      success: true,
      data: grievances,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / parseInt(limit)),
        totalItems: total,
        itemsPerPage: parseInt(limit),
      },
    });
  } catch (error) {
    console.error('Get all grievances error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * @desc    Get user's grievances
 * @route   GET /api/grievances/my-grievances
 * @access  Private
 */
const getMyGrievances = async (req, res) => {
  try {
    const grievances = await Grievance.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      data: grievances,
      count: grievances.length,
    });
  } catch (error) {
    console.error('Get my grievances error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * @desc    Upvote grievance
 * @route   PUT /api/grievances/:id/upvote
 * @access  Private
 */
const upvoteGrievance = async (req, res) => {
  try {
    const grievanceId = req.params.id;

    const grievance = await Grievance.findById(grievanceId);

    if (!grievance) {
      return res.status(404).json({
        success: false,
        message: 'Grievance not found',
      });
    }

    // Check if already upvoted
    const hasUpvoted = grievance.upvotedBy.some(
      (id) => id.toString() === req.user._id.toString()
    );

    if (hasUpvoted) {
      return res.status(400).json({
        success: false,
        message: 'You have already upvoted this grievance',
      });
    }

    // Update grievance
    grievance.upvotes += 1;
    grievance.upvotedBy.push(req.user._id);
    await grievance.save();

    res.json({
      success: true,
      data: {
        upvotes: grievance.upvotes,
      },
      message: 'Upvoted successfully',
    });
  } catch (error) {
    console.error('Upvote grievance error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * @desc    Update grievance status
 * @route   PUT /api/grievances/:id/status
 * @access  Private (Government Officials)
 */
const updateGrievanceStatus = async (req, res) => {
  try {
    const { status, solvedImage } = req.body;
    const grievanceId = req.params.id;

    const grievance = await Grievance.findById(grievanceId);

    if (!grievance) {
      return res.status(404).json({
        success: false,
        message: 'Grievance not found',
      });
    }

    if (grievance.status === 'solved') {
      return res.status(400).json({
        success: false,
        message: 'Cannot update a solved grievance',
      });
    }

    // Update status
    grievance.status = status;
    if (status === 'solved') {
      grievance.solvedOn = new Date();
      if (solvedImage) {
        grievance.solvedImage = solvedImage;
      }
    }
    grievance.updatedAt = new Date();

    await grievance.save();

    res.json({
      success: true,
      data: grievance,
      message: 'Status updated successfully',
    });
  } catch (error) {
    console.error('Update status error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * @desc    Delete grievance
 * @route   DELETE /api/grievances/:id
 * @access  Private (Owner only)
 */
const deleteGrievance = async (req, res) => {
  try {
    const grievanceId = req.params.id;

    const grievance = await Grievance.findById(grievanceId);

    if (!grievance) {
      return res.status(404).json({
        success: false,
        message: 'Grievance not found',
      });
    }

    if (grievance.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this grievance',
      });
    }

    await Grievance.findByIdAndDelete(grievanceId);

    res.json({
      success: true,
      message: 'Grievance deleted successfully',
    });
  } catch (error) {
    console.error('Delete grievance error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

/**
 * @desc    Get grievance statistics
 * @route   GET /api/grievances/stats
 * @access  Private
 */
const getGrievanceStats = async (req, res) => {
  try {
    const [
      departmentStats,
      statusStats,
      localityStats,
      totalGrievances,
      pendingCount,
      inProcessCount,
      solvedCount,
      avgResolutionTime,
    ] = await Promise.all([
      Grievance.aggregate([
        { $group: { _id: '$department', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      Grievance.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Grievance.aggregate([
        { $group: { _id: '$locality', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
      Grievance.countDocuments(),
      Grievance.countDocuments({ status: 'pending' }),
      Grievance.countDocuments({ status: 'In process' }),
      Grievance.countDocuments({ status: 'solved' }),
      Grievance.aggregate([
        { $match: { status: 'solved', solvedOn: { $exists: true } } },
        {
          $project: {
            resolutionTime: {
              $divide: [
                { $subtract: ['$solvedOn', '$createdAt'] },
                1000 * 60 * 60 * 24,
              ],
            },
          },
        },
        { $group: { _id: null, avgDays: { $avg: '$resolutionTime' } } },
      ]),
    ]);

    const stats = {
      total: totalGrievances,
      pending: pendingCount,
      inProcess: inProcessCount,
      solved: solvedCount,
      departmentStats,
      statusStats,
      localityStats,
      avgResolutionDays: avgResolutionTime[0]?.avgDays?.toFixed(2) || 0,
    };

    res.json({
      success: true,
      data: stats,
    });
  } catch (error) {
    console.error('Get stats error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const getGrievancesByStatus = async (req, res) => {
  try {
    const { status } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const grievances = await Grievance.find({ status })
      .populate('user', 'name email phoneNumber')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(skip)
      .lean();

    const total = await Grievance.countDocuments({ status });

    res.json({
      success: true,
      data: grievances,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / parseInt(limit)),
        totalItems: total,
      },
    });
  } catch (error) {
    console.error('Get grievances by status error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const getSolvedGrievances = async (req, res) => {
  try {
    const { page = 1, limit = 20, locality } = req.query;

    const query = { status: 'solved' };
    if (locality) query.locality = new RegExp(locality, 'i');

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const grievances = await Grievance.find(query)
      .populate('user', 'name')
      .sort({ solvedOn: -1 })
      .limit(parseInt(limit))
      .skip(skip)
      .lean();

    const total = await Grievance.countDocuments(query);

    res.json({
      success: true,
      data: grievances,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / parseInt(limit)),
        totalItems: total,
      },
    });
  } catch (error) {
    console.error('Get solved grievances error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const getGrievancesByDepartment = async (req, res) => {
  try {
    const { department } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const grievances = await Grievance.find({ department })
      .populate('user', 'name')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(skip)
      .lean();

    const total = await Grievance.countDocuments({ department });

    res.json({
      success: true,
      data: grievances,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / parseInt(limit)),
        totalItems: total,
      },
    });
  } catch (error) {
    console.error('Get grievances by department error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const searchGrievances = async (req, res) => {
  try {
    const { query, page = 1, limit = 20 } = req.query;

    if (!query || query.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Search query is required',
      });
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const grievances = await Grievance.find(
      { $text: { $search: query } },
      { score: { $meta: 'textScore' } }
    )
      .sort({ score: { $meta: 'textScore' } })
      .populate('user', 'name')
      .limit(parseInt(limit))
      .skip(skip)
      .lean();

    const total = await Grievance.countDocuments({ $text: { $search: query } });

    res.json({
      success: true,
      data: grievances,
      pagination: {
        currentPage: parseInt(page),
        totalPages: Math.ceil(total / parseInt(limit)),
        totalItems: total,
      },
    });
  } catch (error) {
    console.error('Search grievances error:', error);
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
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
  searchGrievances,
};
