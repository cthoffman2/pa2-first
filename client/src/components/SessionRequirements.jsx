const ANIMAL_TYPE_COLORS = {
  dog: '#C8A567',
  cat: '#e74c3c',
  bird: '#f39c12',
  reptile: '#27ae60',
  small_mammal: '#9b59b6',
  other: '#95a5a6',
}

const SessionRequirements = ({ session }) => {
  const types = session?.allowed_animal_types
    ? session.allowed_animal_types.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
    : []
  const breedsText = (session?.allowed_breeds || 'All').trim()
  const hasSpayNeuter = !!session?.spay_neuter_required

  return (
    <div className="session-requirements">
      <div className="session-requirement-row">
        <span className="session-requirement-icon">🐾</span>
        <span className="session-requirement-label">Animal Types:</span>
        {types.length > 0 ? (
          <div className="session-requirement-badges">
            {types.map(t => (
              <span
                key={t}
                className="session-requirement-type-badge"
                style={{ backgroundColor: ANIMAL_TYPE_COLORS[t] || ANIMAL_TYPE_COLORS.other }}
              >
                {t.replace('_', ' ')}
              </span>
            ))}
          </div>
        ) : (
          <span className="session-requirement-value">All Animals</span>
        )}
      </div>
      <div className="session-requirement-row">
        <span className="session-requirement-icon">🔖</span>
        <span className="session-requirement-label">Breeds:</span>
        <span className="session-requirement-value">{breedsText}</span>
      </div>
      {hasSpayNeuter && (
        <div className="session-requirement-row session-requirement-spay">
          <span className="session-requirement-icon">✂️</span>
          <span className="session-requirement-badge">Spay/Neuter Required</span>
        </div>
      )}
    </div>
  )
}

export default SessionRequirements
