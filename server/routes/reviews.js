import express from 'express';
import { body, validationResult } from 'express-validator';
import { Review } from '../models/Review.js';
import { TrainingSession } from '../models/TrainingSession.js';
import { authenticateToken, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

router.post('/',
  authenticateToken,
  [
    body('booking_id').isInt({ min: 1 }).withMessage('Booking ID required'),
    body('rating').isInt({ min: 1, max: 5 }).withMessage('Rating must be 1-5'),
    body('review_text').optional().isString().trim(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      if (req.user.role !== 'pet_owner') {
        return res.status(403).json({ error: 'Only pet owners can leave reviews' });
      }

      const { booking_id, rating, review_text } = req.body;

      const booking = await TrainingSession.findById(booking_id);
      if (!booking) {
        return res.status(404).json({ error: 'Booking not found' });
      }

      if (booking.owner_id !== req.user.id) {
        return res.status(403).json({ error: 'You can only review your own bookings' });
      }

      if (booking.is_cancelled || booking.status === 'cancelled') {
        return res.status(400).json({ error: 'Cannot review cancelled sessions' });
      }

      const sessionDate = new Date(booking.session_date);
      if (sessionDate > new Date()) {
        return res.status(400).json({ error: 'Cannot review until session date has passed' });
      }

      const existing = await Review.findByBookingId(booking_id);
      if (existing) {
        return res.status(400).json({ error: 'You have already reviewed this booking' });
      }

      const review = await Review.create({
        trainer_id: booking.trainer_id,
        pet_owner_id: req.user.id,
        booking_id,
        rating,
        review_text: review_text || null,
      });

      res.status(201).json(review);
    } catch (error) {
      console.error('Create review error:', error);
      res.status(500).json({ error: 'Failed to create review' });
    }
  }
);

router.get('/trainer/:trainerId', authenticateToken, async (req, res) => {
  try {
    const includeFlagged = req.user.role === 'admin';
    const reviews = await Review.findByTrainerId(parseInt(req.params.trainerId, 10), includeFlagged);
    res.json(reviews);
  } catch (error) {
    console.error('Get trainer reviews error:', error);
    res.status(500).json({ error: 'Failed to fetch reviews' });
  }
});

router.get('/trainer/:trainerId/summary', authenticateToken, async (req, res) => {
  try {
    const stats = await Review.getTrainerStats(parseInt(req.params.trainerId, 10));
    res.json(stats);
  } catch (error) {
    console.error('Get trainer stats error:', error);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

router.get('/for-session/:sessionId', authenticateToken, async (req, res) => {
  try {
    const session = await TrainingSession.findById(req.params.sessionId);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (req.user.role === 'trainer' && session.trainer_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    const reviews = await Review.findBySession(session);
    const avgRating = reviews.length
      ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
      : null;
    res.json({ reviews, avgRating });
  } catch (error) {
    console.error('Get session reviews error:', error);
    res.status(500).json({ error: 'Failed to fetch reviews' });
  }
});

router.get('/trainers-stats', authenticateToken, async (req, res) => {
  try {
    const idsParam = req.query.trainerIds || req.query.ids;
    const trainerIds = idsParam
      ? String(idsParam).split(',').map((id) => parseInt(id.trim(), 10)).filter((id) => !isNaN(id))
      : [];
    const stats = await Review.getStatsByTrainerIds(trainerIds);
    res.json(stats);
  } catch (error) {
    console.error('Get trainers stats error:', error);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

router.get('/flagged', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const reviews = await Review.findFlagged();
    res.json(reviews);
  } catch (error) {
    console.error('Get flagged reviews error:', error);
    res.status(500).json({ error: 'Failed to fetch flagged reviews' });
  }
});

router.patch('/:id/flag',
  authenticateToken,
  authorizeRoles('admin'),
  [body('flagged').optional().isBoolean()],
  async (req, res) => {
    try {
      const review = await Review.findById(req.params.id);
      if (!review) {
        return res.status(404).json({ error: 'Review not found' });
      }

      const shouldFlag = req.body.flagged === true;
      const updated = await Review.flagReview(review.id, shouldFlag);
      res.json(updated);
    } catch (error) {
      console.error('Flag review error:', error);
      res.status(500).json({ error: 'Failed to update review' });
    }
  }
);

router.delete('/:id', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) {
      return res.status(404).json({ error: 'Review not found' });
    }

    await Review.delete(review.id);
    res.json({ message: 'Review deleted' });
  } catch (error) {
    console.error('Delete review error:', error);
    res.status(500).json({ error: 'Failed to delete review' });
  }
});

export default router;
