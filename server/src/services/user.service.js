const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const AppError = require('../utils/AppError');

async function updateProfile(userId, updates) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  if (updates.name !== undefined) user.name = updates.name;
  if (updates.jobTitle !== undefined) user.jobTitle = updates.jobTitle;
  if (updates.preferences) {
    user.preferences = {
      ...(user.preferences?.toObject ? user.preferences.toObject() : user.preferences),
      ...updates.preferences,
    };
  }

  await user.save();
  return user.toJSON();
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError('User not found', 404, 'USER_NOT_FOUND');
  }

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    throw new AppError(
      'Current password is incorrect',
      400,
      'INVALID_CURRENT_PASSWORD'
    );
  }

  user.passwordHash = await User.hashPassword(newPassword);
  await user.save();

  // Revoke all active refresh token sessions so compromised sessions cannot persist
  await RefreshToken.updateMany(
    { userId: user._id, isRevoked: false },
    { $set: { isRevoked: true, revokedAt: new Date() } }
  );

  return { message: 'Password updated. Please sign in again.' };
}

module.exports = { updateProfile, changePassword };
