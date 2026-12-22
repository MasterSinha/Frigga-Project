const mongoose = require('mongoose');
const { Project, PROJECT_STATUSES } = require('../models/Project');
const { Task, TASK_STATUSES, TASK_PRIORITIES } = require('../models/Task');
const { WorkspaceMember } = require('../models/WorkspaceMember');

async function getWorkspaceAnalytics(workspaceId) {
  const wsObjectId = new mongoose.Types.ObjectId(String(workspaceId));
  const now = new Date();

  const [projectAgg, taskAgg, teamAgg, unassignedCount] = await Promise.all([
    // 1. Project status counts & per-project task completion
    Project.aggregate([
      { $match: { workspaceId: wsObjectId } },
      {
        $lookup: {
          from: 'tasks',
          let: { pid: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$projectId', '$$pid'] },
                    { $eq: ['$workspaceId', wsObjectId] },
                  ],
                },
              },
            },
            {
              $group: {
                _id: null,
                totalTasks: { $sum: 1 },
                completedTasks: {
                  $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] },
                },
              },
            },
          ],
          as: 'taskStats',
        },
      },
      {
        $addFields: {
          totalTasks: {
            $ifNull: [{ $arrayElemAt: ['$taskStats.totalTasks', 0] }, 0],
          },
          completedTasks: {
            $ifNull: [{ $arrayElemAt: ['$taskStats.completedTasks', 0] }, 0],
          },
        },
      },
      {
        $project: {
          _id: 1,
          name: 1,
          status: 1,
          totalTasks: 1,
          completedTasks: 1,
        },
      },
      { $sort: { name: 1 } },
    ]),

    // 2. Workspace task summary, status distribution, priority distribution
    Task.aggregate([
      { $match: { workspaceId: wsObjectId } },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalTasks: { $sum: 1 },
                completedTasks: {
                  $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] },
                },
                overdueTasks: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          { $ne: ['$dueDate', null] },
                          { $lt: ['$dueDate', now] },
                          { $ne: ['$status', 'done'] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
          byStatus: [
            { $group: { _id: '$status', count: { $sum: 1 } } },
          ],
          byPriority: [
            { $group: { _id: '$priority', count: { $sum: 1 } } },
          ],
        },
      },
    ]),

    // 3. Team productivity (assigned vs completed per workspace member)
    WorkspaceMember.aggregate([
      { $match: { workspaceId: wsObjectId } },
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: '$user' },
      {
        $lookup: {
          from: 'tasks',
          let: { uid: '$userId' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$assignedTo', '$$uid'] },
                    { $eq: ['$workspaceId', wsObjectId] },
                  ],
                },
              },
            },
            {
              $group: {
                _id: null,
                assignedTasks: { $sum: 1 },
                completedTasks: {
                  $sum: { $cond: [{ $eq: ['$status', 'done'] }, 1, 0] },
                },
              },
            },
          ],
          as: 'stats',
        },
      },
      {
        $project: {
          _id: 0,
          userId: '$user._id',
          name: '$user.name',
          email: '$user.email',
          role: '$role',
          assignedTasks: {
            $ifNull: [{ $arrayElemAt: ['$stats.assignedTasks', 0] }, 0],
          },
          completedTasks: {
            $ifNull: [{ $arrayElemAt: ['$stats.completedTasks', 0] }, 0],
          },
        },
      },
      { $sort: { assignedTasks: -1, name: 1 } },
    ]),

    // 4. Unassigned tasks
    Task.countDocuments({ workspaceId: wsObjectId, assignedTo: null }),
  ]);

  // Project analytics
  const projectStatusMap = new Map(PROJECT_STATUSES.map((s) => [s, 0]));
  const projectCompletion = projectAgg.map((p) => {
    projectStatusMap.set(p.status, (projectStatusMap.get(p.status) || 0) + 1);
    const rate =
      p.totalTasks > 0
        ? Number(((p.completedTasks / p.totalTasks) * 100).toFixed(1))
        : 0;
    return {
      projectId: p._id,
      name: p.name,
      status: p.status,
      totalTasks: p.totalTasks,
      completedTasks: p.completedTasks,
      completionRate: rate,
    };
  });

  const totalProjects = projectAgg.length;
  const activeProjects = projectStatusMap.get('active') || 0;

  // Task analytics
  const facet = taskAgg[0] || {};
  const rawSummary = facet.summary?.[0] || {};
  const totalTasks = rawSummary.totalTasks || 0;
  const completedTasks = rawSummary.completedTasks || 0;
  const pendingTasks = totalTasks - completedTasks;
  const overdueTasks = rawSummary.overdueTasks || 0;
  const completionRate =
    totalTasks > 0
      ? Number(((completedTasks / totalTasks) * 100).toFixed(1))
      : 0;

  const statusMap = new Map(TASK_STATUSES.map((s) => [s, 0]));
  for (const row of facet.byStatus || []) {
    if (statusMap.has(row._id)) statusMap.set(row._id, row.count);
  }

  const priorityMap = new Map(TASK_PRIORITIES.map((p) => [p, 0]));
  for (const row of facet.byPriority || []) {
    if (priorityMap.has(row._id)) priorityMap.set(row._id, row.count);
  }

  const teamProductivity = teamAgg.map((m) => ({
    ...m,
    completionRate:
      m.assignedTasks > 0
        ? Number(((m.completedTasks / m.assignedTasks) * 100).toFixed(1))
        : 0,
  }));

  return {
    summary: {
      totalProjects,
      activeProjects,
      totalTasks,
      completedTasks,
      pendingTasks,
      overdueTasks,
      completionRate,
    },
    tasksByStatus: TASK_STATUSES.map((status) => ({
      status,
      count: statusMap.get(status) || 0,
    })),
    tasksByPriority: TASK_PRIORITIES.map((priority) => ({
      priority,
      count: priorityMap.get(priority) || 0,
    })),
    completedVsPending: {
      completed: completedTasks,
      pending: pendingTasks,
    },
    projectStatusDistribution: PROJECT_STATUSES.map((status) => ({
      status,
      count: projectStatusMap.get(status) || 0,
    })),
    projectCompletion,
    teamProductivity,
    unassignedTasks: unassignedCount,
  };
}

module.exports = { getWorkspaceAnalytics };
