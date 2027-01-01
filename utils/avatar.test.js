import assert from 'node:assert/strict'
import test from 'node:test'
import { pickAvatar } from './avatar.js'

test('the uploaded picture wins over the provider picture and the default', () => {
  assert.equal(pickAvatar('https://cdn.example/mine.png', 'https://google.example/me.jpg', '/images/default-avatar.png'), 'https://cdn.example/mine.png')
})

test('falls back to the provider picture, then the default, when nothing was uploaded', () => {
  assert.equal(pickAvatar('', 'https://google.example/me.jpg', '/images/default-avatar.png'), 'https://google.example/me.jpg')
  assert.equal(pickAvatar(undefined, null, '/images/default-avatar.png'), '/images/default-avatar.png')
  assert.equal(pickAvatar('', ''), '')
})

test('only web addresses and site paths are used', () => {
  assert.equal(pickAvatar('javascript:alert(1)', '//evil.example/x.png', 'data:image/png;base64,AAAA', '/safe.png'), '/safe.png')
  assert.equal(pickAvatar('  https://cdn.example/a.png  '), 'https://cdn.example/a.png')
  assert.equal(pickAvatar(42, {}, ['/x.png']), '')
})
