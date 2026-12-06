import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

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

function assertLabelTargets(html, expectedCount) {
  const labels = [...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)]
  const controls = [...html.matchAll(/<(?:input|select|button)\b[^>]*\bid="([^"]+)"/g)]
  assert.equal(labels.length, expectedCount)
  for (const [, id] of labels) {
    assert.equal(controls.filter(([, controlId]) => controlId === id).length, 1, `Unique control for label ${id}`)
  }
}

test('events landing page summarizes its offerings without promotional sections and retains discovery navigation', () => {
  let metadata
  let discoveryProps
  const EventsLanding = loadJsx('../pages/events/index.js', {
    'next/router': { useRouter: () => ({ query: {}, isReady: true }) },
    'next/link': ({ children, ...props }) => React.createElement('a', props, children),
    'next/image': ({ src, alt }) => React.createElement('img', { src, alt }),
    '@/components/TagSEO': ({ metadataProp }) => {
      metadata = metadataProp
      return null
    },
    '@/components/events/EventDiscoveryList': (props) => {
      discoveryProps = props
      return React.createElement('div', { 'data-testid': 'event-discovery' })
    },
    '@/utils/stockPhotos': { getRandomStockPhotoByCategory: () => '' },
    '@/utils/event-discovery': {
      parseDiscoveryQuery: () => ({}),
      buildPageQuery: () => ({}),
    },
  })
  const html = renderToStaticMarkup(React.createElement(EventsLanding))
  const headings = [...html.matchAll(/<h2\b[^>]*>(.*?)<\/h2>/g)].map((match) => match[1])
  for (const heading of ['Our Vision', 'Performance Art', 'Academic Support', 'Ready to Experience the Art?', 'What Attendees Say']) {
    assert.equal(headings.includes(heading), false, `${heading} section removed`)
  }
  assert.ok(headings.includes('Upcoming Events'))
  assert.match(metadata.description, /DJs.*bands.*dance troupes/)
  assert.match(metadata.description, /exhibitions.*classes.*workshops/)
  assert.ok(metadata.description.split(/\s+/).length <= 25, 'Description stays brief')
  assert.equal(metadata.og.description, metadata.description)
  assert.ok(html.includes(metadata.description), 'Visible introduction matches metadata')
  assert.match(html, /id="browse"/)
  assert.match(html, /data-testid="event-discovery"/)
  assert.equal(typeof discoveryProps.onFiltersChange, 'function')
  assert.match(html, /href="#browse"/)
  assert.match(html, /href="\/events\/calendar"/)
})

test('shipping and billing address labels target distinct controls, and cart quantity buttons have names', () => {
  let stateIndex = 0
  const empty = () => null
  const Checkout = loadJsx('../pages/checkout/index.js', {
    react: {
      ...React,
      useState: (initial) => {
        const index = stateIndex++
        return [index === 0 ? true : index === 1 ? false : initial, empty]
      },
    },
    'next-auth/react': { useSession: () => ({ data: { user: { id: '1' } }, status: 'authenticated' }) },
    'next/router': { useRouter: () => ({ push: empty }) },
    'next/link': ({ children, ...props }) => React.createElement('a', props, children),
    'next/image': ({ src, alt, className }) => React.createElement('img', { src, alt, className }),
    '@/components/TagSEO': empty,
    '@/components/cart/CartContext': {
      useCart: () => ({
        cartItems: [{ listingId: 1, quantity: 1, listing: { title: 'Canvas', price: 10 } }],
        cartTotal: 10,
        updateQuantity: empty,
      }),
    },
  })
  const html = renderToStaticMarkup(React.createElement(Checkout))
  assertLabelTargets(html, 14)
  assert.match(html, /aria-label="Decrease quantity of Canvas"/)
  assert.match(html, /aria-label="Increase quantity of Canvas"/)
})

test('service dropdown labels target native buttons with unique IDs across contact forms', () => {
  const UrlLinksForm = loadJsx('./forms/contact/url-links-form.js')
  const html = renderToStaticMarkup(React.createElement(React.Fragment, null,
    React.createElement(UrlLinksForm, { artistID: 1 }),
    React.createElement(UrlLinksForm, { artistID: 2 }),
  ))
  assertLabelTargets(html, 2)
  const serviceButtons = [...html.matchAll(/<button\b[^>]*\bid="([^"]+-service)"[^>]*>/g)]
  assert.equal(serviceButtons.length, 2)
  assert.notEqual(serviceButtons[0][1], serviceButtons[1][1])
  for (const [button, id] of serviceButtons) {
    assert.match(button, /type="button"/)
    assert.ok(button.includes(`aria-describedby="${id}-value"`))
    assert.ok(html.includes(`<span id="${id}-value" class="truncate">Website</span>`))
  }
})

test('the shared portal context switcher has an accessible name', () => {
  const EntityContextNav = loadJsx('./portal/EntityContextNav.js', {
    'next/link': ({ children, ...props }) => React.createElement('a', props, children),
    'next-auth/react': { useSession: () => ({ data: null }) },
    'next/router': { useRouter: () => ({ asPath: '/portal/user/preferences' }) },
  })
  const html = renderToStaticMarkup(React.createElement(EntityContextNav, { showEntitySwitcher: true }))
  assert.match(html, /<select[^>]*aria-label="Portal context"/)
})

test('loaded cost calculator fields, row actions, help text, and expanded sections expose accessible semantics', () => {
  let arrayIndex = 0
  let loadingSeen = false
  const CostCalculator = loadJsx('./listings/CostCalculator.js', {
    react: {
      ...React,
      useState: (initial) => {
        if (Array.isArray(initial)) {
          const row = arrayIndex++ === 3
            ? { workerName: 'Artist', role: 'Painter', hourlyRate: '20', hoursWorked: '1' }
            : { description: 'Supplies', amount: '10' }
          return [[row], () => {}]
        }
        if (initial === true && !loadingSeen) {
          loadingSeen = true
          return [false, () => {}]
        }
        return [initial, () => {}]
      },
    },
  })
  const html = renderToStaticMarkup(React.createElement(CostCalculator))
  assertLabelTargets(html, 6)
  assert.equal([...html.matchAll(/aria-label="Remove [^"]+"/g)].length, 4)
  assert.match(html, /aria-label="Materials item 1 description"/)
  assert.match(html, /aria-label="Labor entry 1 worker name"/)
  assert.equal([...html.matchAll(/aria-expanded="true"/g)].length, 6)
  assert.equal([...html.matchAll(/role="region" aria-label="[^"]+" tabindex="0"/g)].length, 4)
  const descriptions = [...html.matchAll(/aria-describedby="([^"]+)"/g)]
  assert.equal(descriptions.length, 3)
  for (const [, id] of descriptions) assert.ok(html.includes(`<p class="label" id="${id}">`))
})

test('rich text retains authored link names and video titles while still rejecting unsafe attributes and embeds', () => {
  const sanitizeDefaultHtml = loadJsx('./security/sanitize.js', {}, 'sanitizeDefaultHtml')
  const sanitizeCardHtml = loadJsx('./security/sanitize.js', {}, 'sanitizeCardHtml')
  const link = '<a href="https://example.com" target="_blank" aria-label="Artist portfolio" title="Portfolio" onclick="alert(1)">Visit</a>'
  for (const sanitize of [sanitizeDefaultHtml, sanitizeCardHtml]) {
    const html = sanitize(link)
    assert.match(html, /aria-label="Artist portfolio"/)
    assert.match(html, /title="Portfolio"/)
    assert.match(html, /rel="noopener noreferrer"/)
    assert.doesNotMatch(html, /onclick/)
  }
  const html = sanitizeDefaultHtml(
    '<iframe src="https://player.vimeo.com/video/123" title="Making the sculpture"></iframe>' +
    '<iframe src="https://www.youtube.com/embed/abcdefghijk" title=" "></iframe>' +
    '<iframe src="https://untrusted.example/embed" onload="alert(1)"></iframe>',
  )
  assert.match(html, /title="Making the sculpture"/)
  assert.match(html, /title="Embedded video"/)
  assert.doesNotMatch(html, /untrusted\.example|onload/)
})

const PhotoGallery = loadJsx('./cards/card_photoGallery.js', {
  'react-image-gallery/styles/image-gallery.css': {},
  '@/components/cards/sizes/panel-layout': { CARD_SHELL_CLASS: '' },
  '@/components/forms/media-credits': () => null,
  '@/components/social/ContentTags': {
    __esModule: true,
    default: () => null,
    ContentWarningMediaGate: ({ children }) => children,
  },
  '@/components/security/sanitize': { stripHtmlText: loadJsx('./security/sanitize.js', {}, 'stripHtmlText') },
})

test('dynamic gallery images use API descriptions for originals and thumbnails and preserve decorative alternatives', () => {
  const images = [
    { original: 'https://example.com/artist.jpg', thumbnail: 'https://example.com/artist.jpg', altText: 'Artist-built sculpture' },
    { url: 'https://example.com/canvas.jpg', altText: 'Hand-painted canvas', thumbnailAlt: 'Canvas thumbnail' },
    { original: 'https://example.com/decorative.jpg', originalAlt: '', altText: 'Do not override decorative' },
    'https://example.com/legacy.jpg',
    { url: 'https://example.com/portrait.jpg', description: '<p>Studio <em>portrait</em></p>' },
  ]
  const html = renderToStaticMarkup(React.createElement(PhotoGallery, { images, navigationMode: 'manual' }))
  const renderedImages = [...html.matchAll(/<img\b[^>]*>/g)].map(([tag]) => tag)
  const imageTag = (src, className) => renderedImages.find(tag => tag.includes(`src="${src}"`) && tag.includes(`class="${className}"`))
  assert.match(imageTag(images[0].original, 'image-gallery-image'), /alt="Artist-built sculpture"/)
  assert.match(imageTag(images[0].original, 'image-gallery-thumbnail-image'), /alt="Artist-built sculpture"/)
  assert.match(imageTag(images[1].url, 'image-gallery-image'), /alt="Hand-painted canvas"/)
  assert.match(imageTag(images[1].url, 'image-gallery-thumbnail-image'), /alt="Canvas thumbnail"/)
  assert.match(imageTag(images[2].original, 'image-gallery-image'), /alt=""/)
  assert.match(imageTag(images[3], 'image-gallery-image'), /alt="Gallery image 4"/)
  assert.match(imageTag(images[4].url, 'image-gallery-image'), /alt="Studio portrait"/)
})

test('auto-playing dynamic galleries expose a play and pause control', () => {
  const html = renderToStaticMarkup(React.createElement(PhotoGallery, {
    images: ['https://example.com/one.jpg', 'https://example.com/two.jpg'],
    navigationMode: 'auto',
  }))
  assert.match(html, /aria-label="Play or Pause Slideshow"/)
})

test('dynamic gallery video frames use plain-text titles from media metadata', () => {
  const html = renderToStaticMarkup(React.createElement(PhotoGallery, {
    images: [
      { original: 'https://example.com/one.jpg', mediaType: 'video', embedURL: 'https://player.vimeo.com/video/123', description: '<p>Sculpting <em>process</em></p>' },
      { url: 'https://example.com/two.jpg', mediaType: 'video', embedURL: 'https://www.youtube.com/embed/abcdefghijk', title: 'Painting <em>process</em>' },
    ],
  }))
  assert.match(html, /title="Sculpting process"/)
  assert.match(html, /title="Painting process"/)
})

test('dynamic news pages keep the layout as the only main landmark, including the unavailable-story state', () => {
  const empty = () => null
  const modules = {
    'next/image': empty,
    'next/link': ({ children, ...props }) => React.createElement('a', props, children),
    '@/components/TagSEO': empty,
    '@/components/cards/card_news': { __esModule: true, default: empty, NewsCredit: empty },
    '@/components/cards/card_photoGallery': empty,
    '@/components/security/sanitize': {
      stripHtmlText: loadJsx('./security/sanitize.js', {}, 'stripHtmlText'),
      sanitizeDefaultHtml: loadJsx('./security/sanitize.js', {}, 'sanitizeDefaultHtml'),
    },
    '@/libs/serverFetch': () => assert.fail('Rendering must not fetch news'),
    '@/components/page-management-panel': empty,
  }
  const News = loadJsx('../pages/news/index.js', modules)
  const NewsStory = loadJsx('../pages/news/[slug].js', modules)
  const pages = [
    React.createElement(News, { items: [], nextCursor: null }),
    React.createElement(NewsStory, {
      story: { title: 'News story', path: 'news-story', byline: 'Summary', author: { name: 'Writer' }, publishedAt: '2026-01-01T00:00:00Z' },
      body: '<p>Story</p>',
    }),
    React.createElement(NewsStory, { error: 'Story unavailable' }),
  ]
  for (const page of pages) {
    const html = renderToStaticMarkup(React.createElement('main', null, page))
    assert.equal([...html.matchAll(/<main\b/g)].length, 1)
  }
})
