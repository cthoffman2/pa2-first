import { dbGet, dbRun, dbAll } from '../db/init.js';

export class Pet {
  static async findById(id) {
    return await dbGet("SELECT * FROM pets WHERE id = ?", [id]);
  }

  static async findByOwner(ownerId) {
    return await dbAll("SELECT * FROM pets WHERE owner_id = ?", [ownerId]);
  }

  static async create({ owner_id, name, species, breed, age, notes, is_neutered, is_spayed, animal_type }) {
    const neutered = is_neutered ? 1 : 0;
    const spayed = is_spayed ? 1 : 0;
    const type = animal_type || species || 'other';
    const result = await dbRun(
      "INSERT INTO pets (owner_id, name, species, breed, age, notes, is_neutered, is_spayed, animal_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [owner_id, name, species || type, breed || null, age || null, notes || null, neutered, spayed, type]
    );
    return await this.findById(result.lastID);
  }

  static async update(id, updates) {
    const { name, species, breed, age, notes, is_neutered, is_spayed, animal_type } = updates;
    const current = await dbGet("SELECT * FROM pets WHERE id = ?", [id]);
    if (!current) return null;
    const merged = { ...current, ...updates };
    const neutered = merged.is_neutered ? 1 : 0;
    const spayed = merged.is_spayed ? 1 : 0;
    const type = merged.animal_type ?? merged.species ?? 'other';
    await dbRun(
      "UPDATE pets SET name = ?, species = ?, breed = ?, age = ?, notes = ?, is_neutered = ?, is_spayed = ?, animal_type = ? WHERE id = ?",
      [merged.name, merged.species ?? type, merged.breed ?? null, merged.age ?? null, merged.notes ?? null, neutered, spayed, type, id]
    );
    return await this.findById(id);
  }

  static async delete(id) {
    await dbRun("DELETE FROM pets WHERE id = ?", [id]);
  }

  static async getAll() {
    return await dbAll(`
      SELECT p.*, u.name as owner_name, u.email as owner_email 
      FROM pets p 
      JOIN users u ON p.owner_id = u.id
    `);
  }
}
