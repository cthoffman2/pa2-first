import { dbGet, dbRun, dbAll } from '../db/init.js';

export class TrainingSession {
  static async findById(id) {
    return await dbGet(`
      SELECT ts.*, 
             p.name as pet_name, p.species, p.breed,
             t.name as trainer_name, t.email as trainer_email,
             o.name as owner_name, o.email as owner_email
      FROM training_sessions ts
      LEFT JOIN pets p ON ts.pet_id = p.id
      JOIN users t ON ts.trainer_id = t.id
      LEFT JOIN users o ON ts.owner_id = o.id
      WHERE ts.id = ?
    `, [id]);
  }

  static async findByOwner(ownerId) {
    return await dbAll(`
      SELECT ts.*, 
             p.name as pet_name, p.species, p.breed,
             t.name as trainer_name, t.email as trainer_email
      FROM training_sessions ts
      LEFT JOIN pets p ON ts.pet_id = p.id
      JOIN users t ON ts.trainer_id = t.id
      WHERE ts.owner_id = ?
      ORDER BY ts.session_date DESC
    `, [ownerId]);
  }

  static async findUserBookings(ownerId) {
    // Find all bookings for this owner (including cancelled, so they can see cancellation reason)
    return await dbAll(`
      SELECT ts.*, 
             p.name as pet_name, p.species, p.breed,
             t.name as trainer_name, t.email as trainer_email
      FROM training_sessions ts
      LEFT JOIN pets p ON ts.pet_id = p.id
      JOIN users t ON ts.trainer_id = t.id
      WHERE ts.owner_id = ?
        AND ts.pet_id IS NOT NULL
      ORDER BY ts.session_date ASC
    `, [ownerId]);
  }

  static async hasUserBookingForSession(ownerId, trainerId, sessionDate) {
    const bookings = await dbAll(`
      SELECT id FROM training_sessions 
      WHERE owner_id = ?
        AND trainer_id = ?
        AND session_date = ?
        AND (is_cancelled = 0 OR is_cancelled IS NULL)
        AND status != 'cancelled'
        AND pet_id IS NOT NULL
    `, [ownerId, trainerId, sessionDate]);
    return bookings.length > 0;
  }

  static async getUserBookingsForSessionSlot(ownerId, trainerId, sessionDate) {
    return await dbAll(`
      SELECT ts.*, 
             p.name as pet_name, p.species, p.breed
      FROM training_sessions ts
      LEFT JOIN pets p ON ts.pet_id = p.id
      WHERE ts.owner_id = ?
        AND ts.trainer_id = ?
        AND ts.session_date = ?
        AND (ts.is_cancelled = 0 OR ts.is_cancelled IS NULL)
        AND ts.status != 'cancelled'
        AND ts.pet_id IS NOT NULL
    `, [ownerId, trainerId, sessionDate]);
  }

  static async findByTrainer(trainerId) {
    return await dbAll(`
      SELECT ts.*, 
             p.name as pet_name, p.species, p.breed,
             o.name as owner_name, o.email as owner_email,
             (SELECT COUNT(*) FROM reviews r 
              JOIN training_sessions ts2 ON r.booking_id = ts2.id 
              WHERE ts2.trainer_id = ts.trainer_id AND ts2.session_date = ts.session_date
              AND (r.is_flagged = 0 OR r.is_flagged IS NULL)) as review_count
      FROM training_sessions ts
      LEFT JOIN pets p ON ts.pet_id = p.id
      LEFT JOIN users o ON ts.owner_id = o.id
      WHERE ts.trainer_id = ?
      ORDER BY ts.session_date DESC
    `, [trainerId]);
  }

  static async getAll() {
    return await dbAll(`
      SELECT ts.*, 
             p.name as pet_name, p.species, p.breed,
             t.name as trainer_name, t.email as trainer_email,
             o.name as owner_name, o.email as owner_email
      FROM training_sessions ts
      LEFT JOIN pets p ON ts.pet_id = p.id
      JOIN users t ON ts.trainer_id = t.id
      LEFT JOIN users o ON ts.owner_id = o.id
      ORDER BY ts.session_date DESC
    `);
  }

  static async findAvailable() {
    // Find available slots (pet_id IS NULL) or class sessions with capacity
    // For class sessions, only return the canonical slot (lowest id per trainer+date) to avoid duplicates from multi-pet bookings
    return await dbAll(`
      SELECT ts.*, 
             p.name as pet_name, p.species, p.breed,
             t.name as trainer_name, t.email as trainer_email,
             o.name as owner_name, o.email as owner_email
      FROM training_sessions ts
      LEFT JOIN pets p ON ts.pet_id = p.id
      JOIN users t ON ts.trainer_id = t.id
      LEFT JOIN users o ON ts.owner_id = o.id
      WHERE (ts.is_cancelled = 0 OR ts.is_cancelled IS NULL)
        AND ts.status != 'cancelled'
        AND ts.session_date > datetime('now')
        AND (
          ts.pet_id IS NULL 
          OR (
            ts.session_type = 'class' 
            AND (ts.capacity IS NULL OR COALESCE(ts.current_participants, 0) < ts.capacity)
          )
        )
        AND (
          COALESCE(ts.session_type, 'individual') != 'class'
          OR ts.id = (
            SELECT MIN(ts2.id) FROM training_sessions ts2 
            WHERE ts2.trainer_id = ts.trainer_id AND ts2.session_date = ts.session_date
          )
        )
      ORDER BY ts.session_date ASC
    `);
  }

  static async create({ pet_id, trainer_id, owner_id, session_date, duration_minutes, notes, min_participants }) {
    const minPart = min_participants ?? 1;
    const result = await dbRun(
      `INSERT INTO training_sessions (pet_id, trainer_id, owner_id, session_date, duration_minutes, notes, min_participants, current_participants, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'scheduled')`,
      [pet_id, trainer_id, owner_id, session_date, duration_minutes || 60, notes || null, minPart]
    );
    return await this.findById(result.lastID);
  }

  static async createTrainerSlot({ trainer_id, session_date, duration_minutes, session_type, capacity, min_participants, price, notes, allowed_animal_types, allowed_breeds, spay_neuter_required }) {
    const minPart = min_participants ?? 1;
    const cap = capacity ?? 1;
    const result = await dbRun(
      `INSERT INTO training_sessions (trainer_id, session_date, duration_minutes, session_type, capacity, min_participants, price, notes, current_participants, allowed_animal_types, allowed_breeds, spay_neuter_required)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [trainer_id, session_date, duration_minutes || 60, session_type || 'individual', cap, minPart, price ?? null, notes || null, allowed_animal_types ?? null, allowed_breeds ?? 'All', spay_neuter_required ? 1 : 0]
    );
    return await this.findById(result.lastID);
  }

  static incrementParticipantCount(id) {
    return dbRun(
      "UPDATE training_sessions SET current_participants = COALESCE(current_participants, 0) + 1 WHERE id = ?",
      [id]
    );
  }

  static decrementParticipantCount(id) {
    return dbRun(
      "UPDATE training_sessions SET current_participants = MAX(0, COALESCE(current_participants, 0) - 1) WHERE id = ?",
      [id]
    );
  }

  static shouldAutoCancel(session) {
    if (!session || session.is_cancelled || session.status === 'cancelled') return false;
    const minPart = session.min_participants ?? 1;
    const current = session.current_participants ?? 0;
    return current < minPart && new Date() > new Date(session.session_date);
  }

  /** Auto-cancel sessions whose scheduled time has passed and enrollment is below minimum. Returns { cancelledIds, count }. */
  static async runAutoCancelCheck() {
    const now = new Date().toISOString();
    const pastSessions = await dbAll(`
      SELECT id, trainer_id, session_date, session_type, min_participants, current_participants
      FROM training_sessions
      WHERE session_date < ? AND (status IS NULL OR status != 'cancelled') AND (is_cancelled = 0 OR is_cancelled IS NULL)
    `, [now]);
    const classSlotByKey = new Map();
    for (const row of pastSessions) {
      if (row.session_type === 'class') {
        const key = `${row.trainer_id}|${row.session_date}`;
        const existing = classSlotByKey.get(key);
        if (!existing || row.id < existing.id) classSlotByKey.set(key, row);
      }
    }
    const keysToCancel = new Set();
    for (const row of pastSessions) {
      const minPart = row.min_participants ?? 1;
      const current = row.current_participants ?? 0;
      if (current >= minPart) continue;
      if (row.session_type === 'class') {
        const key = `${row.trainer_id}|${row.session_date}`;
        const slot = classSlotByKey.get(key);
        if (slot && slot.id === row.id) keysToCancel.add(key);
      } else {
        keysToCancel.add(`id|${row.id}`);
      }
    }
    const reason = 'Below minimum enrollment';
    const { Payment } = await import('./Payment.js');
    const cancelledIds = [];
    for (const key of keysToCancel) {
      let ids;
      if (key.startsWith('id|')) {
        ids = [Number(key.slice(3))];
      } else {
        const [trainerId, sessionDate] = key.split('|');
        const rows = await dbAll(
          'SELECT id FROM training_sessions WHERE trainer_id = ? AND session_date = ?',
          [trainerId, sessionDate]
        );
        ids = rows.map(r => r.id);
      }
      for (const id of ids) {
        await dbRun(
          `UPDATE training_sessions SET status = 'cancelled', is_cancelled = 1, cancellation_reason = ?, current_participants = 0 WHERE id = ?`,
          [reason, id]
        );
        await Payment.cancelByBookingId(id);
        cancelledIds.push(id);
      }
    }
    return { cancelledIds, count: cancelledIds.length };
  }

  static async update(id, { session_date, duration_minutes, status, notes, min_participants, is_cancelled, session_type, capacity, price, pet_id, owner_id, allowed_animal_types, allowed_breeds, spay_neuter_required, cancellation_reason }) {
    const updates = [];
    const values = [];

    if (allowed_animal_types !== undefined) {
      updates.push("allowed_animal_types = ?");
      values.push(Array.isArray(allowed_animal_types) ? allowed_animal_types.join(',') : allowed_animal_types);
    }
    if (allowed_breeds !== undefined) {
      updates.push("allowed_breeds = ?");
      values.push(typeof allowed_breeds === 'string' ? allowed_breeds : (allowed_breeds ?? 'All'));
    }
    if (spay_neuter_required !== undefined) {
      updates.push("spay_neuter_required = ?");
      values.push(spay_neuter_required ? 1 : 0);
    }
    if (pet_id !== undefined) {
      updates.push("pet_id = ?");
      values.push(pet_id);
    }
    if (owner_id !== undefined) {
      updates.push("owner_id = ?");
      values.push(owner_id);
    }
    if (session_date !== undefined) {
      updates.push("session_date = ?");
      values.push(session_date);
    }
    if (duration_minutes !== undefined) {
      updates.push("duration_minutes = ?");
      values.push(duration_minutes);
    }
    if (status !== undefined) {
      updates.push("status = ?");
      values.push(status);
      if (status === 'cancelled') {
        updates.push("is_cancelled = 1", "current_participants = 0");
      }
    }
    if (notes !== undefined) {
      updates.push("notes = ?");
      values.push(notes);
    }
    if (min_participants !== undefined) {
      updates.push("min_participants = ?");
      values.push(min_participants);
    }
    if (is_cancelled !== undefined) {
      updates.push("is_cancelled = ?");
      values.push(is_cancelled ? 1 : 0);
    }
    if (cancellation_reason !== undefined) {
      updates.push("cancellation_reason = ?");
      values.push(cancellation_reason);
    }
    if (session_type !== undefined) {
      updates.push("session_type = ?");
      values.push(session_type);
    }
    if (capacity !== undefined) {
      updates.push("capacity = ?");
      values.push(capacity);
    }
    if (price !== undefined) {
      updates.push("price = ?");
      values.push(price ?? null);
    }

    if (updates.length === 0) {
      return await this.findById(id);
    }

    values.push(id);
    await dbRun(
      `UPDATE training_sessions SET ${updates.join(', ')} WHERE id = ?`,
      values
    );
    return await this.findById(id);
  }

  static async delete(id) {
    await dbRun("DELETE FROM training_sessions WHERE id = ?", [id]);
  }
}
