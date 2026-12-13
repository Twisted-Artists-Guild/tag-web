// Linking businesses to artists and venues (story #486). The API decides who may link or unlink; these helpers shape the lists.

export const ENTITY_TYPES = { artist: 'artists', venue: 'venues' }

export function businessLabel(business) {
  return business?.publicName || business?.legalName || business?.name || `Business ${business?.businessEntityID ?? business?.businessEntityId ?? ''}`.trim()
}

const idOf = (business) => business?.businessEntityID ?? business?.businessEntityId

// The businesses a person can still link: the ones they manage that are not linked yet, and not dissolved.
export function linkableBusinesses(mine, linked) {
  const taken = new Set((linked ?? []).map(idOf))
  return (mine ?? []).filter((business) => !taken.has(idOf(business)) && business.status !== 'Dissolved')
}

export function linkUrl(entityType, businessId, entityId) {
  const segment = ENTITY_TYPES[entityType]
  if (!segment) throw new Error('Unknown entity type.')
  return `/api/Business/${Number(businessId)}/${segment}/${Number(entityId)}`
}

export function listUrl(entityType, entityId) {
  if (!ENTITY_TYPES[entityType]) throw new Error('Unknown entity type.')
  return `/api/Business/for-${entityType}/${Number(entityId)}`
}
