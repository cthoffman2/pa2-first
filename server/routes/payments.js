import express from 'express';
import { Payment } from '../models/Payment.js';
import { authenticateToken, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

router.get('/trainer/earnings', authenticateToken, authorizeRoles('trainer'), async (req, res) => {
  try {
    const balance = await Payment.getTrainerBalance(req.user.id);
    const payments = await Payment.findByTrainerIdWithSessionType(req.user.id, 10);
    const breakdown = await Payment.getTrainerBreakdownBySessionType(req.user.id);
    res.json({
      pendingEarnings: balance.pending,
      totalEarnings: balance.totalPaid,
      payments,
      breakdownBySessionType: breakdown,
    });
  } catch (error) {
    console.error('Get trainer earnings error:', error);
    res.status(500).json({ error: 'Failed to fetch earnings' });
  }
});

router.get('/admin/revenue', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const { dbAll } = await import('../db/init.js');
    const revenue = await Payment.getPlatformRevenue();
    const pendingPayments = await dbAll(
      `SELECT p.*, u.name as trainer_name 
       FROM payments p 
       JOIN users u ON p.trainer_id = u.id 
       WHERE p.status = 'pending' 
       ORDER BY p.created_at ASC`
    );
    res.json({
      pendingFees: revenue.pendingFees,
      totalCollected: revenue.totalCollected,
      pendingPayments,
    });
  } catch (error) {
    console.error('Get admin revenue error:', error);
    res.status(500).json({ error: 'Failed to fetch revenue' });
  }
});

router.post('/mark-paid/:id', authenticateToken, authorizeRoles('admin'), async (req, res) => {
  try {
    const payment = await Payment.findById(parseInt(req.params.id, 10));
    if (!payment) {
      return res.status(404).json({ error: 'Payment not found' });
    }
    if (payment.status !== 'pending') {
      return res.status(400).json({ error: 'Payment is not pending' });
    }
    const updated = await Payment.markPaid(payment.id);
    res.json(updated);
  } catch (error) {
    console.error('Mark paid error:', error);
    res.status(500).json({ error: 'Failed to update payment' });
  }
});

export default router;
