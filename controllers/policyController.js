const User = require('../models/User');
const Policy = require('../models/Policy');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const searchPoliciesByUsername = async (req, res) => {
  try {
    const rawUsername = req.query.username || req.query.firstName || req.params.username;

    if (!rawUsername || !String(rawUsername).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a username query parameter (e.g., ?username=John).',
      });
    }

    const searchRegex = new RegExp(escapeRegex(String(rawUsername).trim()), 'i');
    const users = await User.find({ firstName: searchRegex }).select('_id firstName email');

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No user found matching "${rawUsername}".`,
      });
    }

    const userIds = users.map((u) => u._id);

    const policies = await Policy.find({ userId: { $in: userIds } })
      .populate({
        path: 'userId',
        populate: { path: 'agentId', select: 'agentName' },
      })
      .populate('categoryId', 'category_name')
      .populate('companyId', 'company_name');

    return res.status(200).json({
      success: true,
      count: policies.length,
      policies,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to search policies.',
      error: error.message,
    });
  }
};

const getAggregatedPoliciesByUser = async (req, res) => {
  try {
    const aggregatedPolicies = await Policy.aggregate([
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: 'user',
        },
      },
      {
        $unwind: {
          path: '$user',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: 'lobs',
          localField: 'categoryId',
          foreignField: '_id',
          as: 'category',
        },
      },
      {
        $unwind: {
          path: '$category',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: 'carriers',
          localField: 'companyId',
          foreignField: '_id',
          as: 'carrier',
        },
      },
      {
        $unwind: {
          path: '$carrier',
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $group: {
          _id: '$userId',
          user: { $first: '$user' },
          totalPolicies: { $sum: 1 },
          policies: {
            $push: {
              _id: '$_id',
              policyNumber: '$policyNumber',
              startDate: '$startDate',
              endDate: '$endDate',
              category: '$category.category_name',
              carrier: '$carrier.company_name',
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          userId: '$_id',
          user: 1,
          totalPolicies: 1,
          policies: 1,
        },
      },
      {
        $sort: { totalPolicies: -1 },
      },
    ]);

    return res.status(200).json({
      success: true,
      count: aggregatedPolicies.length,
      data: aggregatedPolicies,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to aggregate policies by user.',
      error: error.message,
    });
  }
};

module.exports = { searchPoliciesByUsername, getAggregatedPoliciesByUser };
