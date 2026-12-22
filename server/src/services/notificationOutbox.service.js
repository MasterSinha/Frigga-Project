const crypto = require('crypto');
const { Notification } = require('../models/Notification');
const { NotificationOutbox } = require('../models/NotificationOutbox');
const { logger } = require('../utils/logger');

const DEFAULT_MAX_ATTEMPTS = 5;
const STALE_LOCK_MS = 60 * 1000;
const BASE_BACKOFF_MS = 1000;

function computeBackoffMs(attemptNumber) {
  const exponent = Math.max(0, attemptNumber - 1);
  return Math.min(60 * 1000, BASE_BACKOFF_MS * Math.pow(2, exponent));
}

/**
 * Persist an event to NotificationOutbox idempotently, then attempt immediate delivery.
 * Note: On standalone MongoDB (without replica set transactions), the primary domain write
 * and outbox write are separate operations; failures in outbox/notification persistence
 * are logged and never roll back or fail the primary comment/task operation.
 */
async function enqueueAndDispatch({
  eventId,
  workspaceId,
  recipientId,
  actorId,
  type,
  title,
  message,
  entityType,
  entityId,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
  deliverImmediately = true,
}) {
  if (!recipientId || !actorId || String(recipientId) === String(actorId)) {
    return null;
  }

  const stableEventId =
    eventId ||
    `${type}:${entityType}:${entityId}:${recipientId}:${crypto.randomUUID()}`;

  try {
    const outbox = await NotificationOutbox.findOneAndUpdate(
      { eventId: stableEventId },
      {
        $setOnInsert: {
          eventId: stableEventId,
          workspaceId,
          recipientId,
          actorId,
          type,
          title: String(title).slice(0, 160),
          message: String(message).slice(0, 500),
          entityType,
          entityId,
          status: 'pending',
          attempts: 0,
          maxAttempts,
          nextRetryAt: new Date(),
        },
      },
      { upsert: true, returnDocument: 'after' }
    );

    if (deliverImmediately && outbox.status === 'pending') {
      const workerId = `inline-${crypto.randomUUID().slice(0, 8)}`;
      const claimed = await NotificationOutbox.findOneAndUpdate(
        { _id: outbox._id, status: 'pending' },
        {
          $set: {
            status: 'processing',
            lockedAt: new Date(),
            lockedBy: workerId,
          },
        },
        { returnDocument: 'after' }
      );

      if (claimed) {
        return await deliverClaimedEvent(claimed);
      }
    }

    return null;
  } catch (err) {
    logger.warn('Failed to enqueue notification outbox event', {
      eventId: stableEventId,
      type,
      message: err.message,
    });
    return null;
  }
}

/**
 * Atomically claim the next due pending event (or reclaim a stale processing lock).
 */
async function claimNextEvent(workerId) {
  const now = new Date();
  const staleCutoff = new Date(now.getTime() - STALE_LOCK_MS);

  return NotificationOutbox.findOneAndUpdate(
    {
      $or: [
        { status: 'pending', nextRetryAt: { $lte: now } },
        { status: 'processing', lockedAt: { $lte: staleCutoff } },
      ],
    },
    {
      $set: {
        status: 'processing',
        lockedAt: now,
        lockedBy: workerId,
      },
    },
    {
      sort: { nextRetryAt: 1, createdAt: 1 },
      returnDocument: 'after',
    }
  );
}

/**
 * Deliver a claimed outbox event to Notification with idempotency protection.
 */
async function deliverClaimedEvent(outboxDoc) {
  const nextAttempts = (outboxDoc.attempts || 0) + 1;

  try {
    let created = null;
    try {
      created = await Notification.create({
        workspaceId: outboxDoc.workspaceId,
        recipientId: outboxDoc.recipientId,
        actorId: outboxDoc.actorId,
        type: outboxDoc.type,
        title: outboxDoc.title,
        message: outboxDoc.message,
        entityType: outboxDoc.entityType,
        entityId: outboxDoc.entityId,
        dedupeKey: outboxDoc.eventId,
      });
    } catch (err) {
      // 11000 duplicate key on (recipientId, dedupeKey) means notification already exists
      if (err.code !== 11000) {
        throw err;
      }
    }

    await NotificationOutbox.updateOne(
      { _id: outboxDoc._id },
      {
        $set: {
          status: 'processed',
          attempts: nextAttempts,
          processedAt: new Date(),
          lockedAt: null,
          lockedBy: null,
          lastError: null,
        },
      }
    );

    return created ? created.toJSON() : null;
  } catch (err) {
    const isTerminal = nextAttempts >= (outboxDoc.maxAttempts || DEFAULT_MAX_ATTEMPTS);
    const errorMessage = String(err.message || 'Unknown delivery error').slice(0, 500);

    await NotificationOutbox.updateOne(
      { _id: outboxDoc._id },
      {
        $set: {
          status: isTerminal ? 'failed' : 'pending',
          attempts: nextAttempts,
          nextRetryAt: isTerminal
            ? outboxDoc.nextRetryAt
            : new Date(Date.now() + computeBackoffMs(nextAttempts)),
          failedAt: isTerminal ? new Date() : null,
          lockedAt: null,
          lockedBy: null,
          lastError: errorMessage,
        },
      }
    );

    logger.warn('Notification outbox delivery failed', {
      eventId: outboxDoc.eventId,
      attempts: nextAttempts,
      terminal: isTerminal,
      message: errorMessage,
    });

    return null;
  }
}

/**
 * Process up to `limit` due outbox events using atomic worker claiming.
 */
async function processPendingOutbox({
  limit = 25,
  workerId = `worker-${crypto.randomUUID().slice(0, 8)}`,
} = {}) {
  let processedCount = 0;
  let failedCount = 0;

  for (let i = 0; i < limit; i += 1) {
    const claimed = await claimNextEvent(workerId);
    if (!claimed) break;

    await deliverClaimedEvent(claimed);
    const updated = await NotificationOutbox.findById(claimed._id)
      .select('status')
      .lean();
    if (updated?.status === 'processed') {
      processedCount += 1;
    } else if (updated?.status === 'failed') {
      failedCount += 1;
    }
  }

  return { processedCount, failedCount };
}

module.exports = {
  enqueueAndDispatch,
  claimNextEvent,
  deliverClaimedEvent,
  processPendingOutbox,
  computeBackoffMs,
};
