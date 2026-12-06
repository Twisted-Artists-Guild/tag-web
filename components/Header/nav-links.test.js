import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as navLinks from './nav-links.js'
import { NAV_LINKS, getActiveNavHref } from './nav-links.js'

function loadJsx(path, modules = {}, exportName = 'default') {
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
  return output.exports[exportName]
}

function renderAccountMenu({
  user = { id: '7', name: 'Preview User', roles: ['artist'] },
  artists = [],
  applications = [],
  entityPortals = { vendor: [], venue: [], vendorLinked: false, venueLinked: false },
  error = '',
} = {}) {
  const empty = () => {}
  let arrayStateIndex = 0
  let emptyStringStateIndex = 0
  const links = []
  const contextChanges = []
  const menuToggles = []
  const PalettePicker = loadJsx('./PalettePicker.js', {
    '@/components/Header/pageOptions': { usePageOptionsSlot: () => [] },
  })
  const stripHtmlText = loadJsx('../security/sanitize.js', {}, 'stripHtmlText')
  const LoginProfile = loadJsx('./LoginProfile.js', {
    react: {
      ...React,
      useState: (initial) => {
        let value = typeof initial === 'function' ? initial() : initial
        if (Array.isArray(value)) {
          const index = ++arrayStateIndex
          if (index === 2) value = artists
          if (index === 5) value = applications
        }
        if (value && typeof value === 'object' && 'vendorLinked' in value) value = entityPortals
        if (value === '' && ++emptyStringStateIndex === 1) value = error
        if (value === true) value = false
        return [value, empty]
      },
    },
    'next-auth/react': { useSession: () => ({ data: user ? { user } : null }), signIn: empty, signOut: empty },
    'next/link': (props) => {
      links.push(props)
      return React.createElement('a', props)
    },
    'next/image': (props) => React.createElement('img', props),
    '@/components/Header/ContextSwitcher': Object.assign(empty, { RESERVED_ROLE_COLORS: {} }),
    '@/components/Header/PalettePicker': PalettePicker,
    '@/components/security/sanitize': { stripHtmlText },
    '@/utils/onboarding/artistWorkflow': {},
    '@/utils/onboarding/userWorkflow': {},
    '@/utils/onboarding/vendorWorkflow': {},
    '@/utils/onboarding/venueWorkflow': {},
  })
  const html = renderToStaticMarkup(React.createElement(LoginProfile, {
    isOpen: true,
    onToggle: () => menuToggles.push(true),
    onActiveContextChange: (id) => contextChanges.push(id),
  }))
  return { html, links, contextChanges, menuToggles }
}

test('account menu groups user tools, artist workspaces and applications without changing active identity', () => {
  const menu = renderAccountMenu({
    user: { id: '7', name: 'Preview User', roles: [] },
    artists: [
      { artistID: 11, title: 'Live Artist', path: 'live-artist', isPublished: true },
      { ArtistID: 12, Title: '<b>Draft Artist</b>', Path: 'draft artist', IsPublished: false },
      { artistID: 13, title: 'New Artist', path: '', isPublished: false },
      { artistID: 11, title: 'Live Artist', path: 'live-artist', isPublished: true },
    ],
    applications: [
      { id: 'pending-artist-12', type: 'artist', label: 'Draft Artist', href: '/join/artist/draft%20artist?step=8' },
      { id: 'pending-artist-13', type: 'artist', label: 'New Artist', href: '/join/artist' },
    ],
  })
  const userTools = menu.html.match(/<ul aria-label="User dashboard tools">([\s\S]*?)<\/ul>/)?.[1]
  assert.ok(userTools)
  for (const path of ['profile', 'preferences', 'settings']) {
    assert.match(userTools, new RegExp(`href="/portal/user/${path}"`))
  }
  assert.ok(menu.html.indexOf('User Dashboard') < menu.html.indexOf('Artist Dashboard'))
  assert.match(menu.html, /Live Artist&#x27;s Workspace/)
  assert.match(menu.html, /Complete Application - Draft Artist/)
  assert.doesNotMatch(menu.html, /&lt;b&gt;|My Dashboard|Pending onboarding|Open Join/)
  assert.doesNotMatch(menu.html, />Browse<\/button>|>Buy<\/button>/)
  assert.match(menu.html, /Active Identity<\/h2>[\s\S]*?<button[^>]*aria-label="Sign Out"[^>]*>Sign Out<svg[\s\S]*?<\/button>[\s\S]*?Current context/)
  assert.equal([...menu.html.matchAll(/aria-label="Sign Out"/g)].length, 1)
  assert.equal(menu.links.filter((link) => link.href === '/portal/artist/live-artist').length, 1)
  assert.ok(menu.links.some((link) => link.href === '/join/artist/draft%20artist?step=8'))
  assert.ok(menu.links.some((link) => link.href === '/join/artist' && link.children.includes('New Artist')))
  assert.doesNotMatch(menu.html, /Draft Artist&#x27;s Workspace/)
  assert.deepEqual([...menu.html.matchAll(/<h2\b[^>]*>(.*?)<\/h2>/g)].map((match) => match[1]), ['Active Identity', 'Dashboard Navigation', 'Palette'])
  assert.match(menu.html, /aria-label="Switch profile context"/)
  assert.match(menu.html, /class="tag-pal tag-pal--inline"/)
  assert.match(menu.html, /role="radiogroup"/)
  menu.links.find((link) => link.href === '/portal/artist/live-artist').onClick()
  assert.deepEqual(menu.contextChanges, [])
  assert.equal(menu.menuToggles.length, 1)
})

test('account menu includes linked vendor and venue portals, staff access, and named application resume links', () => {
  const menu = renderAccountMenu({
    user: { id: '7', name: 'Preview User', roles: ['admin'] },
    entityPortals: {
      vendorLinked: true,
      venueLinked: true,
      vendor: [{ id: 'vendor-21', label: 'Print Studio', path: 'print-studio' }],
      venue: [{ id: 'venue-31', label: 'Art Hall', path: 'art-hall' }],
    },
    applications: [
      { id: 'pending-user', type: 'user', label: 'Preview User', href: '/join/user/preview-user?step=5' },
      { id: 'pending-vendor-22', type: 'vendor', label: 'Draft Print Studio', href: '/join/vendor/draft-print-studio?step=7&id=22' },
      { id: 'pending-venue-32', type: 'venue', label: 'Draft Art Hall', href: '/join/venue/draft-art-hall?step=8&id=32' },
    ],
  })
  for (const type of ['user', 'artist', 'vendor', 'venue', 'staff']) {
    assert.ok(menu.links.some((link) => link.href === `/portal/${type}`), `${type} dashboard linked`)
  }
  const moderatorLink = menu.links.find((link) => link.href === '/portal/staff/moderation')
  assert.ok(moderatorLink)
  assert.ok(menu.html.indexOf('Moderator Dashboard') < menu.html.indexOf('Staff Dashboard'))
  moderatorLink.onClick()
  assert.deepEqual(menu.contextChanges, [])
  assert.match(menu.html, /Print Studio&#x27;s Workspace/)
  assert.match(menu.html, /Art Hall&#x27;s Workspace/)
  for (const [name, href] of [
    ['Preview User', '/join/user/preview-user?step=5'],
    ['Draft Print Studio', '/join/vendor/draft-print-studio?step=7&id=22'],
    ['Draft Art Hall', '/join/venue/draft-art-hall?step=8&id=32'],
  ]) {
    const link = menu.links.find((item) => item.href === href)
    assert.ok(link, `Correct application destination for ${name}`)
    assert.ok(link.children.includes(name))
    assert.match(menu.html, new RegExp(`Complete Application - ${name}`))
  }
  assert.ok(menu.links.some((link) => link.href === '/portal/vendor/print-studio'))
  assert.ok(menu.links.some((link) => link.href === '/portal/venue/art-hall'))
  assert.doesNotMatch(menu.html, /Pending onboarding|Open Join/)
})

test('account menu shows Moderator Dashboard for moderators but not staff-only users', () => {
  const moderator = renderAccountMenu({ user: { id: '7', name: 'Preview User', roles: ['moderator'] } })
  assert.ok(moderator.links.some((link) => link.href === '/portal/staff/moderation'))
  assert.match(moderator.html, /Moderator Dashboard/)
  assert.doesNotMatch(moderator.html, /Staff Dashboard/)
  const staff = renderAccountMenu({ user: { id: '7', name: 'Preview User', roles: ['staff'] } })
  assert.match(staff.html, /Staff Dashboard/)
  assert.doesNotMatch(staff.html, /Moderator Dashboard/)
  assert.ok(!staff.links.some((link) => link.href === '/portal/staff/moderation'))
})

test('artist application resume logic matches the portal workflow and reaches the review step', () => {
  const getNextArtistJoinStep = loadJsx('../../utils/onboarding/artistWorkflow.js', {}, 'getNextArtistJoinStep')
  const artist = { city: 'City', stateOrProvince: 'Region', postalCode: '12345', country: 'Country' }
  const keys = ['accepted_tc', 'reserved_slug', 'added_bio', 'uploaded_photos', 'private_contacts', 'added_contacts']
  const summary = (count) => ({ steps: keys.slice(0, count).map((stepKey) => ({ stepKey, isCompleted: true })) })
  assert.equal(getNextArtistJoinStep(artist, summary(3)), 5)
  assert.equal(getNextArtistJoinStep(artist, summary(4)), 6)
  assert.equal(getNextArtistJoinStep(artist, summary(5)), 7)
  assert.equal(getNextArtistJoinStep(artist, summary(6)), 8)
  assert.equal(getNextArtistJoinStep({ ...artist, postalCode: '' }, summary(6)), 4)
})

test('account menu hides the palette when signed out and omits artist tools for users without linked artists or roles', () => {
  const guest = renderAccountMenu({ user: null }).html
  assert.match(guest, /Sign In/)
  assert.doesNotMatch(guest, /tag-pal|Account navigation|Artist Dashboard/)
  const user = renderAccountMenu({ user: { id: '7', name: 'Preview User', roles: [] } }).html
  assert.match(user, /User Dashboard/)
  assert.match(user, /tag-pal--inline/)
  assert.doesNotMatch(user, /Artist Dashboard/)
  assert.doesNotMatch(user, /Vendor Dashboard|Venue Dashboard|Moderator Dashboard|Staff Dashboard/)
})

test('account menu reports unavailable artist workspaces rather than an empty account list', () => {
  const html = renderAccountMenu({ error: 'Artist workspaces are unavailable. Please try again later.' }).html
  assert.match(html, /role="alert"[^>]*>Artist workspaces are unavailable/)
  assert.doesNotMatch(html, /No linked artist workspaces yet/)
})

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
    '@/components/Header/PalettePicker': () => React.createElement('span', { 'data-testid': 'standalone-palette' }),
    '@/components/Header/MobileMenu': empty,
    '@/components/Header/notification-items': { buildHeaderNotifications: () => [] },
    '@/utils/event-notifications': {},
  }
  const Header = loadJsx('./Header.js', modules)
  const MobileMenu = loadJsx('./MobileMenu.js', modules)
  const header = renderToStaticMarkup(React.createElement(Header))
  assert.match(header, /<a[^>]*href="\/"[^>]*><img[^>]*alt="Twisted Artists Guild home"/)
  assert.match(header, /<a[^>]*href="\/feed"[^>]*><img[^>]*alt="Bloomscroll, the art feed"/)
  assert.doesNotMatch(header, /standalone-palette/)
  const menu = renderToStaticMarkup(React.createElement(MobileMenu, {
    id: 'mobile-menu', open: true, onClose: empty, isSignedIn: false,
  }))
  assert.match(menu, /<a[^>]*href="\/feed"[^>]*><img[^>]*alt="Bloomscroll, the art feed"/)
  assert.doesNotMatch(menu, /standalone-palette/)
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
