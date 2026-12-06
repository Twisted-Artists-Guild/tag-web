import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as navLinks from './nav-links.js'
import { NAV_LINKS, getActiveNavHref } from './nav-links.js'

function loadJsx(path, modules) {
  const require = createRequire(import.meta.url)
  const babel = require('next/dist/compiled/babel/core')
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
  const jsx = babel.transformSync(source, {
    filename: 'component.js', babelrc: false, configFile: false, presets: [require.resolve('next/babel')],
  })
  const compiled = babel.transformSync(jsx.code, {
    babelrc: false, configFile: false, plugins: [require('next/dist/compiled/babel/plugin-transform-modules-commonjs')],
  })
  const output = { exports: {} }
  new Function('require', 'module', 'exports', compiled.code)(
    (name) => modules[name] || require(name), output, output.exports,
  )
  return output.exports.default
}

test('header and mobile logo links describe their destinations through image alternatives', () => {
  const empty = () => null
  const modules = {
    'next/link': (props) => React.createElement('a', props),
    'next/image': (props) => React.createElement('img', props),
    'next/router': { useRouter: () => ({ asPath: '/', events: {} }) },
    'next-auth/react': { useSession: () => ({ data: null }) },
    '@/components/LayoutProvider': { useLayout: () => ({ isHeaderVisible: true }) },
    '@/components/cart/CartContext': { useCart: () => ({ cartCount: 0 }) },
    '@/components/Header/nav-links': navLinks,
    '@/components/Header/LoginProfile': empty,
    '@/components/Header/NotificationsDropdown': empty,
    '@/components/Header/MessagesApplet': empty,
    '@/components/forms/bug-report': empty,
    '@/components/Header/PalettePicker': empty,
    '@/components/Header/MobileMenu': empty,
    '@/components/Header/notification-items': { buildHeaderNotifications: () => [] },
    '@/utils/event-notifications': {},
  }
  const Header = loadJsx('./Header.js', modules)
  const MobileMenu = loadJsx('./MobileMenu.js', modules)
  const header = renderToStaticMarkup(React.createElement(Header))
  assert.match(header, /<a[^>]*href="\/"[^>]*><img[^>]*alt="Twisted Artists Guild home"/)
  assert.match(header, /<a[^>]*href="\/feed"[^>]*><img[^>]*alt="Bloomscroll, the art feed"/)
  const menu = renderToStaticMarkup(React.createElement(MobileMenu, {
    id: 'mobile-menu', open: true, onClose: empty, isSignedIn: false,
  }))
  assert.match(menu, /<a[^>]*href="\/feed"[^>]*><img[^>]*alt="Bloomscroll, the art feed"/)
})

test('Venues is in the shared navigation, next to Events', () => {
  const labels = NAV_LINKS.map((link) => link.label)
  assert.ok(labels.includes('Venues'))
  assert.equal(labels.indexOf('Venues'), labels.indexOf('Events') + 1)
  assert.equal(NAV_LINKS.find((link) => link.label === 'Venues').href, '/venues')
})

test('notifications have a named close button', () => {
  const NotificationsDropdown = loadJsx('./NotificationsDropdown.js', {
    'next/link': ({ children, ...props }) => React.createElement('a', props, children),
    'next/image': (props) => React.createElement('img', props),
  })
  const html = renderToStaticMarkup(React.createElement(NotificationsDropdown))
  assert.match(html, /<button[^>]*type="button"[^>]*aria-label="Close notifications"/)
  assert.match(html, /<svg[^>]*aria-hidden="true"/)
})

test('the Venues link is active on the list page and on venue pages', () => {
  for (const path of ['/venues', '/venues/', '/venues?q=hall&category=bars', '/venues#results', '/VENUES', '/venue/sample-queen-city-studio', '/venue/some-hall/', '/venue/some-hall?tab=events']) {
    assert.equal(getActiveNavHref(path), '/venues', path)
  }
})

test('look-alike paths do not light up Venues', () => {
  for (const path of ['/venueless', '/venues-archive', '/venue-owners/new', '/portal/staff/venues']) {
    assert.notEqual(getActiveNavHref(path), '/venues', path)
  }
})

test('the other links keep their active state', () => {
  assert.equal(getActiveNavHref('/artists'), '/artists')
  assert.equal(getActiveNavHref('/artists/jane'), '/artists')
  assert.equal(getActiveNavHref('/events/123'), '/events')
  assert.equal(getActiveNavHref('/art'), '/art/')
  assert.equal(getActiveNavHref('/contests/spring?x=1'), '/contests/')
  assert.equal(getActiveNavHref('/blogs/my-post'), '/blogs')
})

test('no link is active on pages outside the navigation', () => {
  assert.equal(getActiveNavHref('/'), undefined)
  assert.equal(getActiveNavHref('/portal'), undefined)
  assert.equal(getActiveNavHref(''), undefined)
  assert.equal(getActiveNavHref(undefined), undefined)
})
