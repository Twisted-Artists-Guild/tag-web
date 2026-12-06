import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

function loadJsx(path, modules = {}) {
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

function assertLabelTargets(html, expectedCount) {
  const labels = [...html.matchAll(/<label\b[^>]*\bfor="([^"]+)"/g)]
  const controls = [...html.matchAll(/<(?:input|select|button)\b[^>]*\bid="([^"]+)"/g)]
  assert.equal(labels.length, expectedCount)
  for (const [, id] of labels) {
    assert.equal(controls.filter(([, controlId]) => controlId === id).length, 1, `Unique control for label ${id}`)
  }
}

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
