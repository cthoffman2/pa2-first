import { dbGet, dbRun, dbAll } from '../db/init.js';
import bcrypt from 'bcryptjs';

export class User {
  static async findByEmail(email) {
    return await dbGet("SELECT * FROM users WHERE email = ?", [email]);
  }

  static async findById(id) {
    return await dbGet(
      "SELECT id, email, role, name, phone, address, bio, specialties, hourly_rate, created_at FROM users WHERE id = ?",
      [id]
    );
  }

  static async create({ email, password, role, name, phone, address, bio, specialties, hourly_rate }) {
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await dbRun(
      `INSERT INTO users (email, password, role, name, phone, address, bio, specialties, hourly_rate)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [email, hashedPassword, role, name, phone || null, address || null, bio || null, specialties || null, hourly_rate ?? null]
    );
    return { id: result.lastID, email, role, name, phone, address, bio, specialties, hourly_rate };
  }

  static async verifyPassword(plainPassword, hashedPassword) {
    return await bcrypt.compare(plainPassword, hashedPassword);
  }

  static async getAll() {
    return await dbAll("SELECT id, email, role, name, phone, address, bio, specialties, hourly_rate, created_at FROM users");
  }

  static async update(id, updates) {
    const allowed = ['name', 'phone', 'address', 'bio', 'specialties', 'hourly_rate'];
    const current = await dbGet("SELECT * FROM users WHERE id = ?", [id]);
    if (!current) return null;
    const merged = { ...current, ...updates };
    const vals = allowed.map(k => merged[k] ?? null);
    await dbRun(
      `UPDATE users SET name = ?, phone = ?, address = ?, bio = ?, specialties = ?, hourly_rate = ? WHERE id = ?`,
      [...vals, id]
    );
    return await this.findById(id);
  }
}
