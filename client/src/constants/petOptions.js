export const ANIMAL_TYPES = [
  { value: 'dog', label: 'Dog' },
  { value: 'cat', label: 'Cat' },
  { value: 'bird', label: 'Bird' },
  { value: 'reptile', label: 'Reptile' },
  { value: 'small_mammal', label: 'Small mammal' },
  { value: 'other', label: 'Other' },
]

export const BREEDS_BY_TYPE = {
  dog: ['Labrador Retriever', 'German Shepherd', 'Golden Retriever', 'French Bulldog', 'Bulldog', 'Poodle', 'Beagle', 'Rottweiler', 'Yorkshire Terrier', 'Boxer', 'Dachshund', 'Other'],
  cat: ['Siamese', 'Persian', 'Maine Coon', 'Ragdoll', 'British Shorthair', 'Abyssinian', 'Bengal', 'Birman', 'Oriental', 'Sphynx', 'Other'],
  bird: ['Parakeet', 'Cockatiel', 'Budgerigar', 'Macaw', 'Cockatoo', 'African Grey', 'Canary', 'Finch', 'Lovebird', 'Conure', 'Other'],
  reptile: ['Bearded Dragon', 'Ball Python', 'Leopard Gecko', 'Crested Gecko', 'Corn Snake', 'Red-Eared Slider', 'Uromastyx', 'Other'],
  small_mammal: ['Guinea Pig', 'Hamster', 'Rabbit', 'Ferret', 'Chinchilla', 'Rat', 'Mouse', 'Gerbil', 'Hedgehog', 'Other'],
  other: [],
}

export function getBreedsForAnimalType(animalType) {
  if (!animalType || animalType === 'other') return []
  return BREEDS_BY_TYPE[animalType] || []
}

const ANIMAL_EMOJI = {
  dog: '🐕',
  cat: '🐱',
  bird: '🦜',
  reptile: '🦎',
  small_mammal: '🐹',
  other: '🐾',
}

export function getAnimalEmoji(animalType) {
  if (!animalType) return ANIMAL_EMOJI.other
  const key = String(animalType).toLowerCase().trim().replace(/\s+/g, '_')
  return ANIMAL_EMOJI[key] || ANIMAL_EMOJI.other
}
