import express from 'express';
import { User } from '../models/User.js';
import { authenticateToken, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const users = await User.getAll();
    res.json(users);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

router.get('/trainers', authenticateToken, async (req, res) => {
  try {
    const users = await User.getAll();
    const trainers = users.filter(u => u.role === 'trainer');
    res.json(trainers);
  } catch (error) {
    console.error('Get trainers error:', error);
    res.status(500).json({ error: 'Failed to fetch trainers' });
  }
});

router.get('/pet-owners', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const { dbAll } = await import('../db/init.js');
    const rows = await dbAll(`
      SELECT u.id, u.name, u.email, u.phone,
             (SELECT COUNT(*) FROM pets p WHERE p.owner_id = u.id) as pet_count,
             ((SELECT COUNT(*) FROM training_sessions ts WHERE ts.owner_id = u.id AND ts.pet_id IS NOT NULL
               AND (COALESCE(ts.is_cancelled, 0) = 0 AND COALESCE(ts.status, 'scheduled') != 'cancelled')) > 0) as has_bookings
      FROM users u
      WHERE u.role = 'pet_owner'
      ORDER BY u.name
    `);
    const list = rows.map(r => ({
      id: r.id,
      name: r.name,
      email: r.email,
      phone: r.phone || '',
      petCount: r.pet_count ?? 0,
      hasBookings: !!r.has_bookings,
    }));
    res.json(list);
  } catch (error) {
    console.error('Get pet owners error:', error);
    res.status(500).json({ error: 'Failed to fetch pet owners' });
  }
});

router.get('/trainers-list', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const { dbAll } = await import('../db/init.js');
    const { Payment } = await import('../models/Payment.js');
    const { Review } = await import('../models/Review.js');
    const rows = await dbAll(`
      SELECT u.id, u.name, u.email, u.phone,
             (SELECT COUNT(*) FROM training_sessions ts WHERE ts.trainer_id = u.id) as session_count,
             (SELECT COUNT(*) FROM training_sessions ts WHERE ts.trainer_id = u.id AND ts.pet_id IS NOT NULL
              AND (COALESCE(ts.is_cancelled, 0) = 0 AND COALESCE(ts.status, 'scheduled') != 'cancelled')) as booking_count
      FROM users u
      WHERE u.role = 'trainer'
      ORDER BY u.name
    `);
    const trainerIds = rows.map(r => r.id);
    const reviewStats = trainerIds.length ? await Review.getStatsByTrainerIds(trainerIds) : {};
    const list = await Promise.all(rows.map(async (r) => {
      const balance = await Payment.getTrainerBalance(r.id);
      const stats = reviewStats[r.id];
      return {
        id: r.id,
        name: r.name,
        email: r.email,
        phone: r.phone || '',
        sessionCount: r.session_count ?? 0,
        bookingCount: r.booking_count ?? 0,
        avgRating: stats?.avgRating ?? null,
        reviewCount: stats?.count ?? 0,
        totalEarnings: balance.totalPaid,
        pendingPayments: balance.pending,
      };
    }));
    res.json(list);
  } catch (error) {
    console.error('Get trainers list error:', error);
    res.status(500).json({ error: 'Failed to fetch trainers' });
  }
});

router.get('/:id/owner-detail', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const { dbAll, dbGet } = await import('../db/init.js');
    const user = await User.findById(req.params.id);
    if (!user || user.role !== 'pet_owner') {
      return res.status(404).json({ error: 'Pet owner not found' });
    }
    const pets = await dbAll(
      'SELECT id, name, species, breed, animal_type FROM pets WHERE owner_id = ? ORDER BY name',
      [req.params.id]
    );
    const bookings = await dbAll(`
      SELECT ts.id, ts.session_date, ts.session_type, ts.price, t.name as trainer_name
      FROM training_sessions ts
      JOIN users t ON ts.trainer_id = t.id
      WHERE ts.owner_id = ? AND ts.pet_id IS NOT NULL
        AND (COALESCE(ts.is_cancelled, 0) = 0 AND COALESCE(ts.status, 'scheduled') != 'cancelled')
      ORDER BY ts.session_date DESC
    `, [req.params.id]);
    const totalSpent = bookings.reduce((s, b) => s + (Number(b.price) || 0), 0);
    res.json({
      ...user,
      pets,
      bookings,
      totalBookings: bookings.length,
      totalSpent: Math.round(totalSpent * 100) / 100,
    });
  } catch (error) {
    console.error('Get owner detail error:', error);
    res.status(500).json({ error: 'Failed to fetch owner detail' });
  }
});

router.get('/:id/trainer-detail', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const { dbAll } = await import('../db/init.js');
    const { Payment } = await import('../models/Payment.js');
    const { Review } = await import('../models/Review.js');
    const user = await User.findById(req.params.id);
    if (!user || user.role !== 'trainer') {
      return res.status(404).json({ error: 'Trainer not found' });
    }
    const sessionCount = await dbAll(
      'SELECT COUNT(*) as c FROM training_sessions WHERE trainer_id = ?',
      [req.params.id]
    );
    const bookingCount = await dbAll(
      `SELECT COUNT(*) as c FROM training_sessions WHERE trainer_id = ? AND pet_id IS NOT NULL
       AND (COALESCE(is_cancelled, 0) = 0 AND COALESCE(status, 'scheduled') != 'cancelled')`,
      [req.params.id]
    );
    const recentSessions = await dbAll(`
      SELECT ts.id, ts.session_date, ts.session_type, ts.price, ts.status
      FROM training_sessions ts
      WHERE ts.trainer_id = ?
      ORDER BY ts.session_date DESC
      LIMIT 15
    `, [req.params.id]);
    const reviews = await dbAll(
      `SELECT r.id, r.rating, r.review_text, r.created_at, u.name as owner_name
       FROM reviews r
       JOIN users u ON r.pet_owner_id = u.id
       WHERE r.trainer_id = ? AND (r.is_flagged = 0 OR r.is_flagged IS NULL)
       ORDER BY r.created_at DESC LIMIT 10`,
      [req.params.id]
    );
    const balance = await Payment.getTrainerBalance(req.params.id);
    const reviewStats = await Review.getTrainerStats(req.params.id);
    res.json({
      ...user,
      sessionCount: sessionCount?.[0]?.c ?? 0,
      bookingCount: bookingCount?.[0]?.c ?? 0,
      recentSessions: recentSessions || [],
      reviews: reviews || [],
      totalEarnings: balance.totalPaid,
      pendingPayments: balance.pending,
      avgRating: reviewStats.avgRating,
      reviewCount: reviewStats.count,
    });
  } catch (error) {
    console.error('Get trainer detail error:', error);
    res.status(500).json({ error: 'Failed to fetch trainer detail' });
  }
});

export default router;
