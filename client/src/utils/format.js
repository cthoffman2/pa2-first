export const formatRole = (role) => {
  if (!role) return ''
  const labels = { pet_owner: 'Pet Owner', trainer: 'Trainer', admin: 'Admin' }
  return labels[role] || role.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

/** Date + time without seconds (e.g. "3/1/2025, 12:00 PM"). */
export function formatDateTime(dateInput) {
  if (dateInput == null) return ''
  const d = new Date(dateInput)
  return isNaN(d.getTime()) ? '' : d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' })
}

/** Date only, no time (e.g. "3/1/2025"). */
export function formatDateOnly(dateInput) {
  if (dateInput == null) return ''
  const d = new Date(dateInput)
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { dateStyle: 'short' })
}
