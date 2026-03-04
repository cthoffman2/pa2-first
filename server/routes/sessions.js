import express from 'express';
import { body, validationResult } from 'express-validator';
import { TrainingSession } from '../models/TrainingSession.js';
import { authenticateToken, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

router.post('/run-auto-cancel', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const result = await TrainingSession.runAutoCancelCheck();
    res.json({ message: `Auto-cancel check complete. ${result.count} session(s) cancelled.`, ...result });
  } catch (error) {
    console.error('Run auto-cancel error:', error);
    res.status(500).json({ error: 'Failed to run auto-cancel check' });
  }
});

router.get('/my-sessions', authenticateToken, authorizeRoles('trainer'), async (req, res) => {
  try {
    const sessions = await TrainingSession.findByTrainer(req.user.id);
    res.json(sessions);
  } catch (error) {
    console.error('Get my sessions error:', error);
    res.status(500).json({ error: 'Failed to fetch sessions' });
  }
});

router.get('/', authenticateToken, async (req, res) => {
  try {
    let sessions;
    if (req.user.role === 'pet_owner') {
      // Pet owners see available sessions to book
      sessions = await TrainingSession.findAvailable();
    } else if (req.user.role === 'trainer') {
      sessions = await TrainingSession.findByTrainer(req.user.id);
    } else {
      sessions = await TrainingSession.getAll();
    }
    res.json(sessions);
  } catch (error) {
    console.error('Get sessions error:', error);
    res.status(500).json({ error: 'Failed to fetch sessions' });
  }
});

router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const session = await TrainingSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (req.user.role === 'pet_owner' && session.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }
    if (req.user.role === 'trainer' && session.trainer_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(session);
  } catch (error) {
    console.error('Get session error:', error);
    res.status(500).json({ error: 'Failed to fetch session' });
  }
});

router.post('/',
  authenticateToken,
  [
    body('pet_id').optional().isInt(),
    body('trainer_id').optional().isInt(),
    body('session_date').isISO8601(),
    body('duration_minutes').optional().isInt({ min: 15 }),
    body('min_participants').optional().isInt({ min: 1 }),
    body('session_type').optional().isIn(['class', 'individual']),
    body('capacity').optional().isInt({ min: 1 }),
    body('price').optional().isFloat({ min: 0 }),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      // Trainer or admin creating session slot (no pet/owner)
      if (req.user.role === 'trainer' || (req.user.role === 'admin' && req.body.trainer_id && !req.body.pet_id)) {
        const trainerId = req.user.role === 'trainer' ? req.user.id : req.body.trainer_id;
        const allowedTypes = Array.isArray(req.body.allowed_animal_types)
          ? req.body.allowed_animal_types.join(',')
          : (typeof req.body.allowed_animal_types === 'string' ? req.body.allowed_animal_types : null);
        const session = await TrainingSession.createTrainerSlot({
          trainer_id: trainerId,
          session_date: req.body.session_date,
          duration_minutes: req.body.duration_minutes,
          session_type: req.body.session_type || 'individual',
          capacity: req.body.capacity,
          min_participants: req.body.min_participants,
          price: req.body.price,
          notes: req.body.notes,
          allowed_animal_types: allowedTypes,
          allowed_breeds: req.body.allowed_breeds ?? 'All',
          spay_neuter_required: !!req.body.spay_neuter_required,
        });
        return res.status(201).json(session);
      }

      // Pet owner booking session
      const ownerId = req.user.role === 'pet_owner' ? req.user.id : req.body.owner_id;
      if (!ownerId) {
        return res.status(400).json({ error: 'Owner ID required' });
      }
      if (!req.body.pet_id || !req.body.trainer_id) {
        return res.status(400).json({ error: 'Pet ID and Trainer ID required for booking' });
      }

      const session = await TrainingSession.create({
        pet_id: req.body.pet_id,
        trainer_id: req.body.trainer_id,
        owner_id: ownerId,
        session_date: req.body.session_date,
        duration_minutes: req.body.duration_minutes,
        notes: req.body.notes,
        min_participants: req.body.min_participants,
      });

      res.status(201).json(session);
    } catch (error) {
      console.error('Create session error:', error);
      res.status(500).json({ error: 'Failed to create session' });
    }
  }
);

router.put('/:id',
  authenticateToken,
  [
    body('session_date').optional().isISO8601(),
    body('duration_minutes').optional().isInt({ min: 15 }),
    body('status').optional().isIn(['scheduled', 'completed', 'cancelled']),
    body('min_participants').optional().isInt({ min: 1 }),
    body('session_type').optional().isIn(['class', 'individual']),
    body('capacity').optional().isInt({ min: 1 }),
    body('price').optional().isFloat({ min: 0 }),
    body('allowed_animal_types').optional(),
    body('allowed_breeds').optional(),
    body('spay_neuter_required').optional().isBoolean(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const session = await TrainingSession.findById(req.params.id);
      if (!session) {
        return res.status(404).json({ error: 'Session not found' });
      }

      if (req.user.role === 'pet_owner' && session.owner_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied' });
      }

      if (req.user.role === 'trainer' && session.trainer_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const updatedSession = await TrainingSession.update(req.params.id, req.body);
      res.json(updatedSession);
    } catch (error) {
      console.error('Update session error:', error);
      res.status(500).json({ error: 'Failed to update session' });
    }
  }
);

router.delete('/:id', authenticateToken, authorizeRoles('admin', 'trainer'), async (req, res) => {
  try {
    const session = await TrainingSession.findById(req.params.id);
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }
    if (req.user.role === 'trainer' && session.trainer_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    await TrainingSession.delete(req.params.id);
    res.json({ message: 'Session deleted successfully' });
  } catch (error) {
    console.error('Delete session error:', error);
    res.status(500).json({ error: 'Failed to delete session' });
  }
});

export default router;
