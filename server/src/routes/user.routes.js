const express = require('express');
const authenticate = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const {
  updateProfileSchema,
  changePasswordSchema,
} = require('../validators/user.validator');
const userController = require('../controllers/user.controller');

const router = express.Router();

router.use(authenticate);

router.patch('/me', validate(updateProfileSchema), userController.updateProfile);
router.patch(
  '/me/password',
  validate(changePasswordSchema),
  userController.changePassword
);

module.exports = router;
