const express = require('express');
const authenticate = require('../middleware/authenticate');
const validate = require('../middleware/validate');
const {
  listNotificationsSchema,
  notificationIdParamSchema,
  readAllNotificationsSchema,
} = require('../validators/notification.validator');
const notificationController = require('../controllers/notification.controller');

const router = express.Router();

router.use(authenticate);

router.get(
  '/',
  validate(listNotificationsSchema),
  notificationController.listNotifications
);

router.patch(
  '/read-all',
  validate(readAllNotificationsSchema),
  notificationController.markAllAsRead
);

router.patch(
  '/:notificationId/read',
  validate(notificationIdParamSchema),
  notificationController.markAsRead
);

module.exports = router;
