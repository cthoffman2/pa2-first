import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../services/auth'
import { getPets, createPet, updatePet, deletePet } from '../services/pets'
import { PawPrint } from 'lucide-react'
import { ANIMAL_TYPES, getBreedsForAnimalType, getAnimalEmoji } from '../constants/petOptions'
import EmptyState from '../components/EmptyState'
import ConfirmModal from '../components/ConfirmModal'
import { SkeletonCardItems } from '../components/Skeleton'
import './Pets.css'

const Pets = () => {
  const { user } = useAuth()
  const [pets, setPets] = useState([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editingPet, setEditingPet] = useState(null)
  const [confirmDeletePet, setConfirmDeletePet] = useState(null)
  const [formData, setFormData] = useState({
    name: '',
    animal_type: '',
    species: '',
    breed: '',
    breedOther: '',
    age: '',
    notes: '',
    is_neutered: false,
    is_spayed: false,
    is_vaccinated: false
  })
  const [submitAttempted, setSubmitAttempted] = useState(false)

  useEffect(() => {
    if (user?.role === 'trainer') return
    loadPets()
  }, [user?.role])

  const loadPets = async () => {
    try {
      const response = await getPets()
      setPets(response.data)
    } catch (error) {
      console.error('Failed to load pets:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleChange = (e) => {
    const { name, type, value, checked } = e.target
    const next = { ...formData, [name]: type === 'checkbox' ? checked : value }
    if (name === 'animal_type') {
      next.breed = ''
      next.breedOther = ''
    }
    setFormData(next)
  }

  const getBreedValue = () => {
    if (formData.breed === 'Other' && formData.breedOther?.trim()) return formData.breedOther.trim()
    return formData.breed || ''
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitAttempted(true)
    if (!formData.is_vaccinated) {
      toast.error('Vaccination confirmation is required')
      return
    }
    const breed = getBreedValue()
    if (!breed) {
      toast.error('Please select or enter a breed')
      return
    }
    const payload = { ...formData, breed, species: formData.animal_type || formData.species || 'other' }
    try {
      if (editingPet) {
        await updatePet(editingPet.id, payload)
      } else {
        await createPet(payload)
      }
      setShowForm(false)
      setEditingPet(null)
      setFormData({ name: '', animal_type: '', species: '', breed: '', breedOther: '', age: '', notes: '', is_neutered: false, is_spayed: false, is_vaccinated: false })
      setSubmitAttempted(false)
      loadPets()
      toast.success(editingPet ? 'Pet updated' : 'Pet added')
    } catch (error) {
      console.error('Failed to save pet:', error)
      toast.error(error.response?.data?.error || 'Failed to save pet')
    }
  }

  const handleEdit = (pet) => {
    setEditingPet(pet)
    const at = pet.animal_type || (pet.species && ANIMAL_TYPES.some(a => a.value === pet.species) ? pet.species : '') || ''
    const breeds = getBreedsForAnimalType(at)
    const isOtherBreed = at && breeds.length && !breeds.includes(pet.breed)
    setFormData({
      name: pet.name,
      animal_type: at || '',
      species: pet.species || '',
      breed: isOtherBreed ? 'Other' : (pet.breed || ''),
      breedOther: isOtherBreed ? (pet.breed || '') : '',
      age: pet.age || '',
      notes: pet.notes || '',
      is_neutered: !!pet.is_neutered,
      is_spayed: !!pet.is_spayed,
      is_vaccinated: !!pet.is_vaccinated
    })
    setShowForm(true)
  }

  const handleDelete = async (id) => {
    try {
      await deletePet(id)
      loadPets()
      toast.success('Pet deleted')
    } catch (error) {
      console.error('Failed to delete pet:', error)
      toast.error(error.response?.data?.error || 'Failed to delete pet')
    }
  }

  const doDeletePet = () => {
    if (confirmDeletePet) {
      handleDelete(confirmDeletePet.id)
      setConfirmDeletePet(null)
    }
  }

  const canEdit = (pet) => {
    return user?.role === 'admin' || (user?.role === 'pet_owner' && pet.owner_id === user.id)
  }

  if (user?.role === 'trainer') return <Navigate to="/" replace />
  if (loading) {
    return (
      <div className="pets-page">
        <div className="page-header">
          <h1>Pets</h1>
        </div>
        <div className="pets-grid" style={{ marginTop: 24 }}>
          <SkeletonCardItems count={6} />
        </div>
      </div>
    )
  }

  return (
    <div className="pets-page">
      <div className="page-header">
        <h1>Pets</h1>
        {(user?.role === 'pet_owner' || user?.role === 'admin') && (
          <button onClick={() => setShowForm(true)}>Add Pet</button>
        )}
      </div>

      {showForm && (
        <div className="modal-overlay" onClick={() => {
          setShowForm(false)
          setEditingPet(null)
          setFormData({ name: '', animal_type: '', species: '', breed: '', breedOther: '', age: '', notes: '', is_neutered: false, is_spayed: false, is_vaccinated: false })
          setSubmitAttempted(false)
        }}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>{editingPet ? 'Edit Pet' : 'Add Pet'}</h2>
            <form onSubmit={handleSubmit}>
              <div className="form-group">
                <label>Name *</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  required
                />
              </div>
              <div className="form-group">
                <label>Animal type *</label>
                <select
                  name="animal_type"
                  value={formData.animal_type}
                  onChange={handleChange}
                  required
                >
                  <option value="">Select type</option>
                  {ANIMAL_TYPES.map(t => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Breed *</label>
                {getBreedsForAnimalType(formData.animal_type).length > 0 ? (
                  <>
                    <select
                      name="breed"
                      value={formData.breed}
                      onChange={handleChange}
                      required
                    >
                      <option value="">Select breed</option>
                      {getBreedsForAnimalType(formData.animal_type).map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                    {formData.breed === 'Other' && (
                      <input
                        type="text"
                        name="breedOther"
                        value={formData.breedOther}
                        onChange={handleChange}
                        placeholder="Enter breed"
                        className="breed-other-input"
                      />
                    )}
                  </>
                ) : (
                  <input
                    type="text"
                    name="breed"
                    value={formData.breed}
                    onChange={handleChange}
                    placeholder="Enter breed"
                  />
                )}
              </div>
              <div className="form-group checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    name="is_neutered"
                    checked={formData.is_neutered}
                    onChange={handleChange}
                  />
                  Neutered
                </label>
              </div>
              <div className="form-group checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    name="is_spayed"
                    checked={formData.is_spayed}
                    onChange={handleChange}
                  />
                  Spayed
                </label>
              </div>
              <div className="form-group checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    name="is_vaccinated"
                    checked={formData.is_vaccinated}
                    onChange={handleChange}
                  />
                  My pet is up to date on vaccinations
                </label>
                {submitAttempted && !formData.is_vaccinated && (
                  <p className="form-error">Vaccination confirmation is required</p>
                )}
              </div>
              <div className="form-group">
                <label>Age</label>
                <input
                  type="number"
                  name="age"
                  value={formData.age}
                  onChange={handleChange}
                />
              </div>
              <div className="form-group">
                <label>Notes</label>
                <textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleChange}
                  rows="3"
                />
              </div>
              <div className="form-actions">
                <button type="submit" disabled={!formData.is_vaccinated}>Save</button>
                <button type="button" onClick={() => {
                  setShowForm(false)
                  setEditingPet(null)
                  setFormData({ name: '', animal_type: '', species: '', breed: '', breedOther: '', age: '', notes: '', is_neutered: false, is_spayed: false, is_vaccinated: false })
                  setSubmitAttempted(false)
                }}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="pets-grid stagger-list">
        {pets.map(pet => (
          <div key={pet.id} className="pet-card">
            <div className="pet-card-emoji">{getAnimalEmoji(pet.animal_type || pet.species)}</div>
            <h3>{pet.name}</h3>
            <p><strong>Type:</strong> {(pet.animal_type || pet.species || '').replace('_', ' ')}</p>
            <p><strong>Breed:</strong> {pet.breed || '—'}</p>
            <p><strong>Neutered:</strong> {pet.is_neutered ? 'Yes' : 'No'}</p>
            <p><strong>Spayed:</strong> {pet.is_spayed ? 'Yes' : 'No'}</p>
            {pet.age != null && <p><strong>Age:</strong> {pet.age} years</p>}
            {pet.notes && <p><strong>Notes:</strong> {pet.notes}</p>}
            {pet.owner_name && <p><strong>Owner:</strong> {pet.owner_name}</p>}
            {canEdit(pet) && (
              <div className="pet-actions">
                <button onClick={() => handleEdit(pet)}>Edit</button>
                <button onClick={() => setConfirmDeletePet({ id: pet.id, name: pet.name })} className="delete">Delete</button>
              </div>
            )}
          </div>
        ))}
      </div>

      <ConfirmModal
        isOpen={confirmDeletePet != null}
        title="Delete pet"
        message={confirmDeletePet ? `Are you sure you want to delete ${confirmDeletePet.name}?` : ''}
        confirmLabel="Delete"
        onConfirm={doDeletePet}
        onCancel={() => setConfirmDeletePet(null)}
      />
    </div>
  )
}

export default Pets
