import { dbGet, dbRun, dbAll } from '../db/init.js';

export class Payment {
  static async create({ booking_id, trainer_id, total_amount, platform_fee_percent = 3 }) {
    const feePct = Number(platform_fee_percent) || 3;
    const platform_fee = Math.round((total_amount * (feePct / 100)) * 100) / 100;
    const trainer_earnings = Math.round((total_amount - platform_fee) * 100) / 100;
    await dbRun(
      `INSERT INTO payments (booking_id, trainer_id, total_amount, platform_fee, trainer_earnings, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [booking_id, trainer_id, total_amount, platform_fee, trainer_earnings]
    );
    return await this.findByBookingId(booking_id);
  }

  static async findById(id) {
    return await dbGet('SELECT * FROM payments WHERE id = ?', [id]);
  }

  static async findByBookingId(booking_id) {
    return await dbGet('SELECT * FROM payments WHERE booking_id = ? ORDER BY id DESC LIMIT 1', [booking_id]);
  }

  static async findByTrainerId(trainerId) {
    return await dbAll(
      `SELECT * FROM payments WHERE trainer_id = ? ORDER BY created_at DESC`,
      [trainerId]
    );
  }

  static async getTrainerBalance(trainerId) {
    const rows = await dbAll(
      `SELECT 
         COALESCE(SUM(CASE WHEN status = 'pending' THEN trainer_earnings ELSE 0 END), 0) as pending,
         COALESCE(SUM(CASE WHEN status = 'paid' THEN trainer_earnings ELSE 0 END), 0) as total_paid
       FROM payments WHERE trainer_id = ? AND status IN ('pending', 'paid')`,
      [trainerId]
    );
    const r = rows?.[0];
    return {
      pending: r?.pending != null ? Math.round(Number(r.pending) * 100) / 100 : 0,
      totalPaid: r?.total_paid != null ? Math.round(Number(r.total_paid) * 100) / 100 : 0,
    };
  }

  static async getTrainerBreakdownBySessionType(trainerId) {
    const rows = await dbAll(
      `SELECT COALESCE(ts.session_type, 'individual') as session_type,
              SUM(p.trainer_earnings) as total
       FROM payments p
       LEFT JOIN training_sessions ts ON p.booking_id = ts.id
       WHERE p.trainer_id = ? AND p.status IN ('pending', 'paid')
       GROUP BY COALESCE(ts.session_type, 'individual')`,
      [trainerId]
    );
    const out = { class: 0, individual: 0 };
    for (const row of rows || []) {
      const key = (row.session_type || 'individual').toLowerCase();
      if (key in out) out[key] = Math.round(Number(row.total) * 100) / 100;
    }
    return out;
  }

  static async findByTrainerIdWithSessionType(trainerId, limit = 10) {
    return await dbAll(
      `SELECT p.*, COALESCE(ts.session_type, 'individual') as session_type
       FROM payments p
       LEFT JOIN training_sessions ts ON p.booking_id = ts.id
       WHERE p.trainer_id = ?
       ORDER BY p.created_at DESC
       LIMIT ?`,
      [trainerId, limit]
    );
  }

  static async getPlatformRevenue() {
    const rows = await dbAll(
      `SELECT 
         COALESCE(SUM(CASE WHEN status = 'pending' THEN platform_fee ELSE 0 END), 0) as pending_fees,
         COALESCE(SUM(CASE WHEN status = 'paid' THEN platform_fee ELSE 0 END), 0) as total_collected
       FROM payments WHERE status IN ('pending', 'paid')`
    );
    const r = rows?.[0];
    return {
      pendingFees: r?.pending_fees != null ? Math.round(Number(r.pending_fees) * 100) / 100 : 0,
      totalCollected: r?.total_collected != null ? Math.round(Number(r.total_collected) * 100) / 100 : 0,
    };
  }

  static async markPaid(id) {
    const payment = await this.findById(id);
    if (!payment) return null;
    await dbRun('UPDATE payments SET status = ? WHERE id = ?', ['paid', id]);
    return await this.findById(id);
  }

  /** Find payments by booking_id, set status to 'cancelled', return updated records. */
  static async cancelByBookingId(booking_id) {
    await dbRun(
      "UPDATE payments SET status = 'cancelled' WHERE booking_id = ? AND status = 'pending'",
      [booking_id]
    );
    return await dbAll('SELECT * FROM payments WHERE booking_id = ?', [booking_id]);
  }
}
