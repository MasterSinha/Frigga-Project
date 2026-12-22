const mongoose = require('mongoose');

const PROJECT_STATUSES = ['planning', 'active', 'on_hold', 'completed', 'archived'];
const PROJECT_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const PRIORITY_WEIGHTS = {
  low: 1,
  medium: 2,
  high: 3,
  urgent: 4,
};

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [120, 'Project name must not exceed 120 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [2000, 'Description must not exceed 2000 characters'],
    },
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: [true, 'Workspace ID is required'],
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Project owner is required'],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Project creator is required'],
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    status: {
      type: String,
      enum: {
        values: PROJECT_STATUSES,
        message: 'Invalid project status',
      },
      default: 'active',
    },
    priority: {
      type: String,
      enum: {
        values: PROJECT_PRIORITIES,
        message: 'Invalid project priority',
      },
      default: 'medium',
    },
    priorityWeight: {
      type: Number,
      default: 2,
      select: false,
    },
    startDate: {
      type: Date,
      default: null,
    },
    dueDate: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.priorityWeight;
        delete ret.__v;
        return ret;
      },
    },
  }
);

projectSchema.pre('validate', function syncPriorityAndDates() {
  if (this.priority && PRIORITY_WEIGHTS[this.priority]) {
    this.priorityWeight = PRIORITY_WEIGHTS[this.priority];
  }
  if (this.startDate && this.dueDate && this.dueDate < this.startDate) {
    this.invalidate('dueDate', 'Due date must be on or after start date');
  }
});

projectSchema.index({ workspaceId: 1, status: 1, updatedAt: -1 });
projectSchema.index({ workspaceId: 1, ownerId: 1 });
projectSchema.index({ workspaceId: 1, priorityWeight: -1 });
projectSchema.index({ workspaceId: 1, dueDate: 1 });
projectSchema.index({ workspaceId: 1, name: 1 });

const Project = mongoose.model('Project', projectSchema);

module.exports = { Project, PROJECT_STATUSES, PROJECT_PRIORITIES, PRIORITY_WEIGHTS };
