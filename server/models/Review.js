import { dbGet, dbRun, dbAll } from '../db/init.js';

export class Review {
  static async create({ trainer_id, pet_owner_id, booking_id, rating, review_text }) {
    const result = await dbRun(
      `INSERT INTO reviews (trainer_id, pet_owner_id, booking_id, rating, review_text)
       VALUES (?, ?, ?, ?, ?)`,
      [trainer_id, pet_owner_id, booking_id, rating, review_text || null]
    );
    return await this.findById(result.lastID);
  }

  static async findById(id) {
    return await dbGet(`
      SELECT r.*, u.name as owner_name
      FROM reviews r
      JOIN users u ON r.pet_owner_id = u.id
      WHERE r.id = ?
    `, [id]);
  }

  static async findByTrainerId(trainerId, includeFlagged = false) {
    const flaggedClause = includeFlagged ? '' : 'AND (r.is_flagged = 0 OR r.is_flagged IS NULL)';
    return await dbAll(`
      SELECT r.*, u.name as owner_name
      FROM reviews r
      JOIN users u ON r.pet_owner_id = u.id
      WHERE r.trainer_id = ? ${flaggedClause}
      ORDER BY r.created_at DESC
    `, [trainerId]);
  }

  static async findByBookingId(bookingId) {
    return await dbGet(`
      SELECT r.*, u.name as owner_name, p.name as pet_name
      FROM reviews r
      JOIN users u ON r.pet_owner_id = u.id
      LEFT JOIN training_sessions ts ON r.booking_id = ts.id
      LEFT JOIN pets p ON ts.pet_id = p.id
      WHERE r.booking_id = ?
    `, [bookingId]);
  }

  static async findBySession(session) {
    const { dbAll } = await import('../db/init.js');
    const trainerId = session.trainer_id;
    const sessionDate = session.session_date;
    const sessionIds = await dbAll(
      `SELECT id FROM training_sessions WHERE trainer_id = ? AND session_date = ?`,
      [trainerId, sessionDate]
    );
    const ids = sessionIds.map(s => s.id);
    if (!ids.length) return [];
    const placeholders = ids.map(() => '?').join(',');
    return await dbAll(`
      SELECT r.*, u.name as owner_name, p.name as pet_name
      FROM reviews r
      JOIN users u ON r.pet_owner_id = u.id
      JOIN training_sessions ts ON r.booking_id = ts.id
      LEFT JOIN pets p ON ts.pet_id = p.id
      WHERE r.booking_id IN (${placeholders}) AND (r.is_flagged = 0 OR r.is_flagged IS NULL)
      ORDER BY r.created_at DESC
    `, ids);
  }

  static async getTrainerStats(trainerId) {
    const row = await dbGet(`
      SELECT COUNT(*) as count, AVG(rating) as avg_rating
      FROM reviews
      WHERE trainer_id = ? AND (is_flagged = 0 OR is_flagged IS NULL)
    `, [trainerId]);
    return {
      count: row?.count ?? 0,
      avgRating: row?.avg_rating != null ? Math.round(parseFloat(row.avg_rating) * 10) / 10 : null,
    };
  }

  static async getStatsByTrainerIds(trainerIds) {
    if (!trainerIds?.length) return {};
    const placeholders = trainerIds.map(() => '?').join(',');
    const rows = await dbAll(`
      SELECT trainer_id, COUNT(*) as count, AVG(rating) as avg_rating
      FROM reviews
      WHERE trainer_id IN (${placeholders}) AND (is_flagged = 0 OR is_flagged IS NULL)
      GROUP BY trainer_id
    `, trainerIds);
    const map = {};
    for (const row of rows) {
      map[row.trainer_id] = {
        count: row.count,
        avgRating: row.avg_rating != null ? Math.round(parseFloat(row.avg_rating) * 10) / 10 : null,
      };
    }
    return map;
  }

  static async findFlagged() {
    return await dbAll(`
      SELECT r.*, u.name as owner_name, t.name as trainer_name
      FROM reviews r
      JOIN users u ON r.pet_owner_id = u.id
      JOIN users t ON r.trainer_id = t.id
      WHERE r.is_flagged = 1
      ORDER BY r.created_at DESC
    `);
  }

  static async flagReview(id, flagged = true) {
    await dbRun(
      'UPDATE reviews SET is_flagged = ? WHERE id = ?',
      [flagged ? 1 : 0, id]
    );
    return await this.findById(id);
  }

  static async delete(id) {
    await dbRun('DELETE FROM reviews WHERE id = ?', [id]);
  }
}
