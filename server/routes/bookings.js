import express from 'express';
import { body, validationResult } from 'express-validator';
import { TrainingSession } from '../models/TrainingSession.js';
import { Review } from '../models/Review.js';
import { Payment } from '../models/Payment.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

router.get('/my-bookings', authenticateToken, async (req, res) => {
  try {
    if (req.user.role !== 'pet_owner') {
      return res.status(403).json({ error: 'Only pet owners can view bookings' });
    }

    const bookings = await TrainingSession.findUserBookings(req.user.id);
    const withReviews = await Promise.all(bookings.map(async (b) => {
      const review = await Review.findByBookingId(b.id);
      return { ...b, has_review: !!review, review: review || null };
    }));

    res.json(Array.isArray(withReviews) ? withReviews : []);
  } catch (error) {
    console.error('Get my bookings error:', error);
    res.status(500).json({ error: 'Failed to fetch bookings' });
  }
});

router.post('/',
  authenticateToken,
  [
    body('session_id').isInt({ min: 1 }).withMessage('Session ID must be a valid number'),
    body('pet_id').isInt({ min: 1 }).withMessage('Pet ID must be a valid number'),
    body('notes').optional({ nullable: true, checkFalsy: true }).isString().trim(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const { session_id, pet_id, notes } = req.body;

      if (req.user.role !== 'pet_owner') {
        return res.status(403).json({ error: 'Only pet owners can book sessions' });
      }

      const existing = await TrainingSession.findById(session_id);
      if (!existing) {
        return res.status(404).json({ error: 'Session not found' });
      }

      if (existing.is_cancelled || existing.status === 'cancelled') {
        return res.status(400).json({ error: 'Cannot book cancelled session' });
      }

      // Check capacity
      const current = existing.current_participants ?? 0;
      const capacity = existing.capacity ?? 1;
      if (current >= capacity) {
        return res.status(400).json({ error: 'Session is full' });
      }

      // Verify pet belongs to owner
      const { Pet } = await import('../models/Pet.js');
      const pet = await Pet.findById(pet_id);
      if (!pet || pet.owner_id !== req.user.id) {
        return res.status(403).json({ error: 'Pet not found or does not belong to you' });
      }

      // Animal type / breed / spay-neuter validation
      const petType = (pet.animal_type || pet.species || '').toLowerCase().trim();
      if (existing.allowed_animal_types) {
        const allowed = existing.allowed_animal_types.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        if (allowed.length && !allowed.includes(petType)) {
          return res.status(400).json({ error: 'This session is not open to your pet\'s animal type' });
        }
      }
      const allowedBreeds = (existing.allowed_breeds || 'All').trim();
      if (allowedBreeds && allowedBreeds.toLowerCase() !== 'all') {
        const breeds = allowedBreeds.split(',').map(s => s.trim().toLowerCase());
        const petBreed = (pet.breed || '').toLowerCase();
        if (!breeds.some(b => petBreed === b || petBreed.includes(b))) {
          return res.status(400).json({ error: 'This session does not allow your pet\'s breed' });
        }
      }
      if (existing.spay_neuter_required && (petType === 'dog' || petType === 'cat')) {
        if (!pet.is_neutered && !pet.is_spayed) {
          return res.status(400).json({ error: 'This session requires the pet to be spayed or neutered' });
        }
      }

      // Check if user already has a booking for this session_id
      const { dbAll } = await import('../db/init.js');
      
      // For class sessions, check bookings by trainer_id + session_date
      // For individual sessions, check by session_id
      const userBookingsForSession = await dbAll(`
        SELECT id, pet_id FROM training_sessions 
        WHERE owner_id = ?
          AND (
            id = ?
            OR (session_type = 'class' AND trainer_id = ? AND session_date = ?)
          )
          AND (is_cancelled = 0 OR is_cancelled IS NULL)
          AND status != 'cancelled'
      `, [req.user.id, session_id, existing.trainer_id, existing.session_date]);
      
      if (userBookingsForSession.length > 0) {
        // Check if this pet is already booked
        const petBooked = userBookingsForSession.some(b => b.pet_id === pet_id);
        if (petBooked) {
          return res.status(400).json({ error: 'This pet is already booked for this session' });
        }
        // User has a booking for this session - only allow multiple bookings if it's a class session with different pets
        if (existing.session_type !== 'class') {
          return res.status(400).json({ error: 'You already have a booking for this session' });
        }
      }

      let bookedSession;

      // If slot is empty (no pet_id), update it
      if (!existing.pet_id) {
        await TrainingSession.update(session_id, {
          pet_id,
          owner_id: req.user.id,
          notes: notes || existing.notes,
          status: existing.status || 'scheduled', // Ensure status is set
        });
        await TrainingSession.incrementParticipantCount(session_id);
        bookedSession = await TrainingSession.findById(session_id);
      } else {
        // Slot already has a pet - for class sessions, create new session record
        if (existing.session_type === 'class') {
          const newSession = await TrainingSession.create({
            pet_id,
            trainer_id: existing.trainer_id,
            owner_id: req.user.id,
            session_date: existing.session_date,
            duration_minutes: existing.duration_minutes,
            notes: notes || null,
            min_participants: existing.min_participants,
          });
          // Copy class session properties and ensure status is set
          await TrainingSession.update(newSession.id, {
            session_type: 'class',
            capacity: existing.capacity,
            price: existing.price,
            status: 'scheduled', // Explicitly set status
          });
          await TrainingSession.incrementParticipantCount(session_id);
          bookedSession = await TrainingSession.findById(newSession.id);
        } else {
          // Individual session already booked
          return res.status(400).json({ error: 'This individual session is already booked' });
        }
      }

      // Create payment record
      const totalAmount = Number(bookedSession.price) || 0;
      const feePercent = Number(bookedSession.platform_fee_percent) || 3;
      await Payment.create({
        booking_id: bookedSession.id,
        trainer_id: bookedSession.trainer_id,
        total_amount: totalAmount,
        platform_fee_percent: feePercent,
      });

      res.status(201).json(bookedSession);
    } catch (error) {
      console.error('Create booking error:', error);
      res.status(500).json({ error: 'Failed to create booking' });
    }
  }
);

router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const session = await TrainingSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (req.user.role === 'pet_owner' && session.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // For class sessions, find the original slot to decrement its count
    let slotToUpdate = session.id;
    if (session.session_type === 'class') {
      const { dbGet } = await import('../db/init.js');
      // Find the original slot (lowest ID with same trainer_id and session_date)
      const originalSlot = await dbGet(`
        SELECT id FROM training_sessions 
        WHERE trainer_id = ? 
          AND session_date = ?
        ORDER BY id ASC
        LIMIT 1
      `, [session.trainer_id, session.session_date]);
      if (originalSlot) {
        slotToUpdate = originalSlot.id;
      }
    }

    // Cancel payment for this booking
    await Payment.cancelByBookingId(session.id);

    // Decrement participant count on the slot
    await TrainingSession.decrementParticipantCount(slotToUpdate);

    // Delete the booking record (or mark as cancelled if it's the original slot)
    if (slotToUpdate === session.id && !session.pet_id) {
      // This is the original slot, just mark as cancelled
      await TrainingSession.update(session.id, {
        status: 'cancelled',
        is_cancelled: true,
        pet_id: null,
        owner_id: null,
      });
    } else {
      // This is a booking record, delete it
      await TrainingSession.delete(session.id);
    }

    res.json({ message: 'Booking cancelled successfully' });
  } catch (error) {
    console.error('Cancel booking error:', error);
    res.status(500).json({ error: 'Failed to cancel booking' });
  }
});

export default router;
