import express from 'express';
import { body, validationResult } from 'express-validator';
import { Pet } from '../models/Pet.js';
import { authenticateToken, authorizeRoles } from '../middleware/auth.js';

const router = express.Router();

router.get('/', authenticateToken, async (req, res) => {
  try {
    let pets;
    if (req.user.role === 'pet_owner') {
      pets = await Pet.findByOwner(req.user.id);
    } else {
      pets = await Pet.getAll();
    }
    res.json(pets);
  } catch (error) {
    console.error('Get pets error:', error);
    res.status(500).json({ error: 'Failed to fetch pets' });
  }
});

router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const pet = await Pet.findById(req.params.id);
    if (!pet) {
      return res.status(404).json({ error: 'Pet not found' });
    }

    if (req.user.role === 'pet_owner' && pet.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(pet);
  } catch (error) {
    console.error('Get pet error:', error);
    res.status(500).json({ error: 'Failed to fetch pet' });
  }
});

const ANIMAL_TYPES = ['dog', 'cat', 'bird', 'reptile', 'small_mammal', 'other'];

router.post('/',
  authenticateToken,
  [
    body('name').trim().notEmpty(),
    body('animal_type').optional().isIn(ANIMAL_TYPES),
    body('species').optional().trim(),
    body('breed').trim().notEmpty().withMessage('Breed is required'),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const ownerId = req.user.role === 'pet_owner' ? req.user.id : req.body.owner_id;
      if (!ownerId) {
        return res.status(400).json({ error: 'Owner ID required' });
      }

      const animalType = req.body.animal_type || req.body.species || 'other';
      const species = req.body.species || animalType;

      const pet = await Pet.create({
        owner_id: ownerId,
        name: req.body.name,
        species,
        breed: req.body.breed,
        age: req.body.age,
        notes: req.body.notes,
        is_neutered: req.body.is_neutered,
        is_spayed: req.body.is_spayed,
        animal_type: ANIMAL_TYPES.includes(animalType) ? animalType : 'other',
      });

      res.status(201).json(pet);
    } catch (error) {
      console.error('Create pet error:', error);
      res.status(500).json({ error: 'Failed to create pet' });
    }
  }
);

router.put('/:id',
  authenticateToken,
  [
    body('name').optional().trim().notEmpty(),
    body('animal_type').optional().isIn(ANIMAL_TYPES),
    body('species').optional().trim(),
    body('breed').optional().trim(),
  ],
  async (req, res) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
      }

      const pet = await Pet.findById(req.params.id);
      if (!pet) {
        return res.status(404).json({ error: 'Pet not found' });
      }

      if (req.user.role === 'pet_owner' && pet.owner_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied' });
      }

      const updatedPet = await Pet.update(req.params.id, req.body);
      res.json(updatedPet);
    } catch (error) {
      console.error('Update pet error:', error);
      res.status(500).json({ error: 'Failed to update pet' });
    }
  }
);

router.delete('/:id', authenticateToken, authorizeRoles('admin', 'pet_owner'), async (req, res) => {
  try {
    const pet = await Pet.findById(req.params.id);
    if (!pet) {
      return res.status(404).json({ error: 'Pet not found' });
    }

    if (req.user.role === 'pet_owner' && pet.owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied' });
    }

    await Pet.delete(req.params.id);
    res.json({ message: 'Pet deleted successfully' });
  } catch (error) {
    console.error('Delete pet error:', error);
    res.status(500).json({ error: 'Failed to delete pet' });
  }
});

export default router;
