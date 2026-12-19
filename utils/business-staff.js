// The staff list of all businesses (story #494). The API pages by cursor and never returns tax identifiers.

export const STAFF_PAGE_SIZE = 25

export function staffListUrl({ search = '', after = null, pageSize = STAFF_PAGE_SIZE } = {}) {
  const params = new URLSearchParams()
  const term = String(search ?? '').trim()
  if (term) params.set('search', term)
  if (Number.isInteger(after) && after > 0) params.set('after', String(after))
  params.set('pageSize', String(pageSize))
  return `/api/Business/all?${params.toString()}`
}

// Adds the next page to the rows already shown, ignoring any row that is already there.
export function appendPage(current, page) {
  const seen = new Set((current ?? []).map((item) => item.businessEntityId))
  return [...(current ?? []), ...(page?.items ?? []).filter((item) => !seen.has(item.businessEntityId))]
}
