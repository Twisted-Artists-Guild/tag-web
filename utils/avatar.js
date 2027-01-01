// Which picture to show for a member (issue #296): the picture they uploaded on TAG always wins over the sign-in provider's (Google) picture.

const isUsableSource = (value) => {
  if (typeof value !== 'string') return false
  const text = value.trim()
  return (text.startsWith('/') && !text.startsWith('//')) || /^https?:\/\//i.test(text)
}

// The first usable address among the candidates (uploaded picture first, then the provider picture, then a default), or ''.
export function pickAvatar(...candidates) {
  const found = candidates.find(isUsableSource)
  return found ? found.trim() : ''
}
