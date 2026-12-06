import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { authorizeNewsMediaChange, canReviewNewsApplication, createNewsMediaAdapter, getNewsMediaTarget, newsActions, newsEditorMedia, newsIdentity, newsMediaRequest, newsRequest } from "./news-workflow.js"
const { uploadImageToAzure } = loadJsx("../libs/media-controller.js", {})
const applicationComponents = loadJsx("../components/join/news-application-form.js", {
  "next/link": (props) => React.createElement("a", props),
  "@/utils/news-workflow": { newsRequest },
})

function loadJsx(path, modules) {
  const require = createRequire(import.meta.url)
  const babel = require("next/dist/compiled/babel/core")
  const source = readFileSync(new URL(path, import.meta.url), "utf8")
  const jsx = babel.transformSync(source, { filename: "component.js", babelrc: false, configFile: false, presets: [require.resolve("next/babel")] })
  const compiled = babel.transformSync(jsx.code, {
    babelrc: false, configFile: false, plugins: [require("next/dist/compiled/babel/plugin-transform-modules-commonjs")],
  })
  const output = { exports: {} }
  new Function("require", "module", "exports", compiled.code)(
    (name) => modules[name] || require(name), output, output.exports,
  )
  return output.exports
}

function findElement(node, predicate) {
  if (!node || typeof node !== "object") return null
  if (predicate(node)) return node
  for (const child of React.Children.toArray(node.props?.children)) {
    const found = findElement(child, predicate)
    if (found) return found
  }
  return null
}

test("article sharing is a separate form with Post Body and a bottom Post to Feed action", () => {
  const { default: Announcement } = loadJsx("../components/feed/article-announcement.js", {})
  const html = renderToStaticMarkup(React.createElement(Announcement, {
    entityType: "News", entityId: 5,
  }, React.createElement("p", null, "Article card preview")))
  assert.match(html, /<form[^>]*aria-label="Share article to feed"/)
  assert.match(html, /Would you like to post about this revision on the social feed\?/)
  assert.match(html, /<textarea[^>]*required=""[^>]*maxLength="5000"/)
  assert.match(html, />Post Body<\/label>/)
  assert.ok(html.indexOf("Post Body") < html.indexOf("Article card preview"))
  assert.ok(html.indexOf("Article card preview") < html.indexOf("Post to Feed"))
  assert.doesNotMatch(html, /type="checkbox"|No TAG system account|original author|Your message above/)
})

test("article share posts are independent, report failures and allow repeated submissions", async () => {
  const previousFetch = globalThis.fetch
  const previousError = console.error
  const states = []
  let stateIndex
  const requests = []
  const { default: Form } = loadJsx("../components/feed/article-announcement.js", {
    react: { ...React, useId: () => "post-body", useState: (initial) => {
      const index = stateIndex++
      if (!(index in states)) states[index] = initial
      return [states[index], (value) => { states[index] = value }]
    } },
  })
  const render = () => { stateIndex = 0; return Form({ entityType: "News", entityId: 5 }) }
  const write = (value) => findElement(render(), (node) => node.type === "textarea").props.onChange({ target: { value } })
  try {
    globalThis.fetch = async (path, options) => {
      requests.push({ path, payload: JSON.parse(options.body) })
      return Response.json({}, { status: 201 })
    }
    for (const body of ["I wrote this.", "An update from me."]) {
      write(body)
      await render().props.onSubmit({ preventDefault() {} })
      assert.equal(findElement(render(), (node) => node.type === "textarea").props.value, "")
      assert.equal(findElement(render(), (node) => node.type === "fieldset").props.disabled, false)
      assert.match(renderToStaticMarkup(render()), /Posted to your feed\./)
    }
    assert.deepEqual(requests.map((request) => request.payload), [
      { entityType: "News", entityID: 5, body: "I wrote this." },
      { entityType: "News", entityID: 5, body: "An update from me." },
    ])
    assert.ok(requests.every((request) => request.path === "/api/Feed/articles"))
    write("Keep my post when it fails.")
    console.error = () => {}
    globalThis.fetch = async () => Response.json({ title: "Unable to post now." }, { status: 503 })
    await render().props.onSubmit({ preventDefault() {} })
    assert.equal(findElement(render(), (node) => node.type === "textarea").props.value, "Keep my post when it fails.")
    assert.match(renderToStaticMarkup(render()), /role="alert"[^>]*>Unable to post now\./)
  } finally { globalThis.fetch = previousFetch; console.error = previousError }
})

test("blog saves do not post and the separate share form uses only the saved public article", () => {
  for (const [originalStatus, nextStatus] of [[0, 2], [2, 2], [2, 3], [0, 0]]) {
      let formProps
      const shares = []
      const cards = []
      const { default: Form } = loadJsx("../components/blog/blog-publication-form.js", {
        react: { ...React, useState: () => [nextStatus, () => {}] },
        "@/components/widgets/DynaFormDB": (props) => { formProps = props; return null },
        "@/components/cards/card_blog": (props) => { cards.push(props.blog); return null },
        "@/components/feed/article-announcement": (props) => { shares.push(props); return props.children },
      })
      const original = { blogID: 12, statusID: originalStatus, modified: "2026-01-01T00:00:00Z" }
      renderToStaticMarkup(React.createElement(Form, { request: "update", formData: original }))
      const payload = formProps.prepareSubmission({ title: "Article", body: "<p>Body</p>" })
      assert.equal(payload.blogID, 12)
      assert.equal(payload.statusID, nextStatus)
      assert.equal(payload.modified, original.modified)
      assert.equal(payload.announcement, undefined)
      assert.equal(shares.length, originalStatus === 2 ? 1 : 0)
      if (originalStatus === 2) {
        assert.equal(shares[0].entityType, "Blog")
        assert.equal(shares[0].entityId, 12)
        assert.equal(cards[0], original)
      }
  }
})

test("dynamic forms send prepared article payloads without changing ordinary submissions", async () => {
  const previousWindow = globalThis.window
  const previousFetch = globalThis.fetch
  try {
    for (const prepare of [false, true]) {
      let payload
      const initialValues = { title: "An article" }
      const { default: Form } = loadJsx("../components/widgets/DynaFormDB.js", {
        react: { ...React,
          useState: (initial) => [initial && typeof initial === "object" ? initialValues : initial, () => {}],
          useMemo: (factory) => factory(), useEffect: () => {},
        },
        "next/router": { useRouter: () => ({ push: () => {} }) },
        "next-auth/react": { useSession: () => ({ data: null }) },
        "./DynaDateInput": () => null,
        "@/components/tiptap/TT_Article": () => null,
        "@/components/tiptap/TT_ArticleGallery": () => null,
        "@/components/tiptap/TT_SingleLine": () => null,
        "@/components/tiptap/TT_TitleLine": () => null,
        "@/components/tiptap/TT_Portfolio": () => null,
      })
      delete globalThis.window
      const element = Form({
        request: "update",
        metadataProp: { APIURL: "/api/blog/12", redirectURL: "/blogs", forms_Fields: [] },
        ...(prepare ? { prepareSubmission: (values) => ({ ...values, statusID: 2 }) } : {}),
      })
      globalThis.window = { navigator: { userAgent: "test" } }
      globalThis.fetch = async (path, options) => {
        assert.equal(path, "/api/blog/12")
        payload = JSON.parse(options.body)
        return new Response(null, { status: 204 })
      }
      await findElement(element, (node) => node.type === "form").props.onSubmit({ preventDefault() {} })
      assert.equal(payload.title, "An article")
      assert.equal(payload.statusID, prepare ? 2 : undefined)
    }
  } finally {
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
    globalThis.fetch = previousFetch
  }
})

test("news saves and workflow changes never post and sharing uses the saved card despite unsaved edits", async () => {
  for (const [status, kind, nextStatus, suffix] of [
    ["in-review", "status", "published", "/status"],
    ["published", "content", null, "/revision"],
    ["published", "status", "removed", "/status"],
  ]) {
      const requests = []
      const Card = () => null
      const Share = () => null
      const record = {
        story: { newsStoryID: 5, title: "Story", byline: "Summary", status, revision: 3, createdByUserID: 7,
          publishedAt: status === "published" ? "2026-01-01" : null },
        body: "<p>Body</p>", galleryItems: [],
      }
      let stateIndex = 0
      const { default: Editor } = loadJsx("../pages/portal/news/[id].js", {
        react: { ...React,
          useState: (initial) => {
            const index = stateIndex++
            return [index === 0 ? record : index === 1 ? { title: kind === "content" ? "Corrected" : record.story.title, byline: "Summary", body: record.body }
              : index === 3 ? "user:8" : initial, () => {}]
          },
          useMemo: (factory) => factory(), useCallback: (callback) => callback,
          useEffect: () => {}, useRef: (initial) => ({ current: initial }),
        },
        "next/dynamic": () => () => null,
        "next/link": (props) => React.createElement("a", props),
        "next/router": { useRouter: () => ({ query: { id: "5" }, isReady: true }) },
        "next-auth/react": { useSession: () => ({ data: { user: { id: "8" } } }) },
        "@/components/TagSEO": () => null,
        "@/components/page-management-panel": () => null,
        "@/components/cards/card_news": { __esModule: true, default: Card, NewsCredit: () => null },
        "@/components/feed/article-announcement": Share,
        "@/components/security/sanitize": { stripHtmlText: (value) => value, sanitizeDefaultHtml: (value) => value },
        "@/hooks/use-news-access": () => ({ access: { userID: 8, canEdit: true, canPublish: true, identities: [] } }),
        "@/utils/news-workflow": {
          createNewsMediaAdapter, newsActions, newsEditorMedia, newsIdentity,
          newsRequest: async (path, options) => { requests.push({ path, payload: JSON.parse(options.body) }); return record },
        },
      })
      const element = Editor()
      const share = findElement(element, (node) => node.type === Share)
      if (status === "published") {
        assert.equal(share.props.entityId, 5)
        assert.equal(findElement(share, (node) => node.type === Card).props.news, record.story)
        assert.equal(share.props.disabled, false)
      } else assert.equal(share, null)
      if (kind === "content") {
        findElement(element, (node) => node.type === "form").props.onSubmit({ preventDefault() {} })
        await new Promise(setImmediate)
      } else {
        const label = nextStatus === "published" ? "Publish" : "Remove from news"
        await findElement(element, (node) => node.type === "button" && node.props.children === label).props.onClick()
      }
      assert.equal(requests.length, 1)
      assert.equal(requests[0].path, `/5${suffix}`)
      assert.equal(requests[0].payload.announcement, undefined)
      assert.equal(requests[0].payload.revision, 3)
  }
  assert.equal(newsActions({ status: "published", createdByUserID: 7 }, { userID: 7, canCreate: true, canEdit: false }).canEdit, false)
})

test("feed article previews reuse existing cards, show gallery pictures and hide withdrawn articles", () => {
  const cards = []
  const { default: Preview } = loadJsx("../components/feed/SharedPreview.js", {
    "next/link": (props) => React.createElement("a", props),
    "next/image": ({ src, alt }) => React.createElement("img", { src, alt }),
    "@/utils/longdateoptions": {},
    "@/components/cards/useEntityLogo": () => null,
    "@/components/cards/card_news": (props) => { cards.push(props.news); return React.createElement("p", null, props.news.title) },
    "@/components/cards/card_blog": (props) => { cards.push(props.blog); return React.createElement("p", null, props.blog.title) },
  })
  for (const type of ["News", "Blog"]) {
    const article = { title: "My published article" }
    const html = renderToStaticMarkup(React.createElement(Preview, { preview: {
      type, [type.toLowerCase()]: article, images: [{ url: "https://example.test/photo.jpg", alt: "Gallery photograph" }],
    } }))
    assert.equal(cards.at(-1), article)
    assert.match(html, /My published article/)
    assert.match(html, /alt="Gallery photograph"/)
    const hidden = renderToStaticMarkup(React.createElement(Preview, { preview: { type, unavailable: true, title: "Article withdrawn" } }))
    assert.match(hidden, /Article withdrawn/)
    assert.doesNotMatch(hidden, /<a\b|<img\b|My published article/)
  }
})

test("draft ownership and editorial permissions determine the available actions", () => {
  const author = { userID: 7, canCreate: true, canEdit: false, canPublish: false }
  const draft = { status: "draft", createdByUserID: 7 }
  assert.equal(newsActions(draft, author).canEdit, true)
  assert.equal(newsActions(draft, { ...author, userID: 8 }).canEdit, false)
  assert.equal(newsActions({ ...draft, status: "in-review" }, author).canEdit, false)
  const publisher = { ...author, canEdit: true, canPublish: true }
  assert.equal(newsActions({ ...draft, status: "in-review" }, publisher).canPublish, true)
  assert.equal(newsActions(draft, publisher).canPublish, false)
  assert.equal(newsActions({ ...draft, status: "published" }, publisher).canArchive, true)
  assert.equal(newsActions({ ...draft, status: "removed" }, publisher).canRemove, false)
})

test("identity and media requests preserve attribution, ordering and concurrency", () => {
  assert.deepEqual(newsIdentity("artist:41"), { type: "artist", id: 41 })
  assert.throws(() => newsIdentity("user:-1"))
  assert.throws(() => newsIdentity("venue:2"))
  assert.throws(() => newsIdentity("user:7:spoofed"))
  const media = newsMediaRequest({ coverPicID: "3", profilePicID: "", galleryItems: [
    { pictureID: 4, caption: "Photo" }, { videoID: 5, caption: "Video" },
  ] }, 2, { type: "user", id: 8 })
  assert.equal(media.coverPicID, 3)
  assert.equal(media.profilePicID, null)
  assert.equal(media.revision, 2)
  assert.equal(media.galleryItems[1].videoID, 5)
  assert.equal(media.editor.id, 8)
  assert.throws(() => newsMediaRequest({ galleryItems: [{ pictureID: 3, videoID: 4 }] }, 1))
})

test("administrators can review their own applications without allowing ordinary editor self-review", () => {
  const own = { userID: 7 }
  const editor = { userID: 7, canReviewApplications: true, canReviewOwnApplication: false }
  assert.equal(canReviewNewsApplication(own, editor), false)
  assert.equal(canReviewNewsApplication({ userID: 8 }, editor), true)
  assert.equal(canReviewNewsApplication(own, { ...editor, canReviewOwnApplication: true }), true)
  assert.equal(canReviewNewsApplication(own, { ...editor, canReviewApplications: false, canReviewOwnApplication: true }), false)
})

test("public news pages reuse the management panel with capability-gated portal links", () => {
  let session = null
  let access = null
  let error = ""
  const { default: Panel } = loadJsx("../components/page-management-panel.js", {
    "@headlessui/react": { Dialog: () => null },
    "next/dynamic": () => () => null,
    "next/link": (props) => React.createElement("a", props),
    "next/router": { useRouter: () => ({ asPath: "/news/community-news" }) },
    "next-auth/react": { useSession: () => ({ data: session }) },
    "lucide-react": { ChevronDown: () => null, Settings2: () => null },
    "@/utils/authHelpers": createRequire(import.meta.url)("./authHelpers.js"),
    "@/utils/page-management": createRequire(import.meta.url)("./page-management.js"),
    "@/hooks/use-news-access": () => ({ access, error }),
  })
  const mocks = {
    "next/image": () => null,
    "next/link": (props) => React.createElement("a", props),
    "@/components/TagSEO": () => null,
    "@/components/cards/card_news": { default: () => null, NewsCredit: () => null },
    "@/components/cards/card_photoGallery": () => null,
    "@/components/security/sanitize": { stripHtmlText: (value) => value || "", sanitizeDefaultHtml: (value) => value },
    "@/libs/serverFetch": () => assert.fail("Rendering must not fetch public news"),
    "@/components/page-management-panel": Panel,
  }
  const { default: Index } = loadJsx("../pages/news/index.js", mocks)
  const { default: Story } = loadJsx("../pages/news/[slug].js", mocks)
  const index = () => renderToStaticMarkup(React.createElement(Index, { items: [], nextCursor: null }))
  const story = () => renderToStaticMarkup(React.createElement(Story, {
    story: { newsStoryID: 12, path: "community-news", title: "News", byline: "Summary", createdByUserID: 7,
      author: { name: "Writer" }, status: "published", publishedAt: "2026-01-01T00:00:00Z" },
    body: "<p>Public story</p>",
  }))
  assert.doesNotMatch(index(), /aria-label="Page management"/)
  session = { user: { id: "7", name: "Writer", roles: [], permissions: [] } }
  access = { canCreate: true }
  assert.match(index(), /Create story draft/)
  assert.match(story(), /href="\/portal\/news\/12"/)
  session = { user: { ...session.user, id: "8" } }
  assert.doesNotMatch(story(), /Manage story/)
  access = { canEdit: true }
  const editorHtml = story()
  assert.match(editorHtml, /News Editor/)
  assert.match(editorHtml, /href="\/portal\/news\/12"/)
  assert.doesNotMatch(editorHtml, /Create story draft|Change cover|Manage gallery|Open moderation/)
  access = {}
  assert.doesNotMatch(index(), /aria-label="Page management"/)
  error = "Unable to verify news access."
  assert.match(index(), /role="alert"[^>]*>Unable to verify news access\./)
})

test("the news listing matches the blog layout without a newsletter callout and retains listing states", () => {
  const mocks = {
    "next/link": (props) => React.createElement("a", props),
    "@/components/TagSEO": () => null,
    "@/components/page-management-panel": () => null,
    "@/components/cards/card_news": ({ news }) => React.createElement("span", null, news.title),
    "@/components/cards/card_blog": () => null,
    "@/libs/serverFetch": () => assert.fail("Rendering must not fetch listings"),
  }
  const { default: News } = loadJsx("../pages/news/index.js", mocks)
  const { default: Blog } = loadJsx("../pages/blogs/index.js", mocks)
  const render = (props) => renderToStaticMarkup(React.createElement(News, props))
  const html = render({ items: [{ newsStoryID: 5, title: "Community update" }], nextCursor: 5 })
  const blogHtml = renderToStaticMarkup(React.createElement(Blog, { blogs: [] }))
  for (const pattern of [/<section class="([^"]+)"/, /<main class="([^"]+)"/, /<div class="(grid [^"]+)"/]) {
    assert.equal(html.match(pattern)?.[1], blogHtml.match(pattern)?.[1])
  }
  assert.match(html, /Community update/)
  assert.match(html, /href="\/news\?cursor=5"/)
  assert.doesNotMatch(html, /href="\/newsletter"|Subscribe to Newsletter/)
  assert.match(render({ items: [], nextCursor: null }), /No published news stories are available yet/)
  assert.match(render({ items: [], nextCursor: null, error: "News unavailable" }), /role="alert"[^>]*>News unavailable/)
})

test("the news landing page keeps static content available when its API is unavailable", async (t) => {
  const errors = []
  t.mock.method(console, "error", (...args) => errors.push(args))
  let fetchNews
  const { default: News } = loadJsx("../pages/news/index.js", {
    "next/link": (props) => React.createElement("a", props),
    "@/components/TagSEO": () => null,
    "@/components/page-management-panel": () => null,
    "@/components/cards/card_news": () => null,
    "@/libs/serverFetch": () => fetchNews(),
  })

  for (const request of [
    async () => new Response(null, { status: 404 }),
    async () => new Response(null, { status: 503 }),
    async () => { throw new Error("Connection refused") },
  ]) {
    fetchNews = request
    const res = {}
    const props = await News.getInitialProps({ query: {}, res })
    assert.equal(res.statusCode, 200)
    assert.deepEqual(props.items, [])
    assert.equal(props.nextCursor, null)
    const html = renderToStaticMarkup(React.createElement(News, props))
    assert.match(html, /The Arts Record/)
    assert.match(html, /The public record of creative communities\./)
    assert.match(html, /href="\/news\/about"/)
    assert.match(html, /role="alert"[^>]*>News is temporarily unavailable/)
    assert.doesNotMatch(html, /No published news stories|Older stories/)
  }
  assert.equal(errors.length, 3)

  const items = [{ newsStoryID: 5, title: "Community update" }]
  fetchNews = async () => Response.json({ items, nextCursor: 5 })
  const props = await News.getInitialProps({ query: {}, res: {} })
  assert.deepEqual(props, { items, nextCursor: 5, error: null })

  fetchNews = () => assert.fail("An invalid cursor must not fetch news")
  const res = {}
  const invalid = await News.getInitialProps({ query: { cursor: "invalid" }, res })
  assert.equal(res.statusCode, 400)
  assert.equal(invalid.error, "Invalid news page cursor.")
})

test("news uses the blog loading pattern during browser navigation and preserves pagination", async (t) => {
  t.mock.method(console, "error", () => {})
  const items = [{ newsStoryID: 1, title: "Published news", status: "published" }]
  let requestedPath
  let response = Response.json({ items, nextCursor: null })
  const modules = {
    "next/link": (props) => React.createElement("a", props),
    "@/components/TagSEO": () => null,
    "@/components/page-management-panel": () => null,
    "@/components/cards/card_news": ({ news }) => React.createElement("span", null, news.title),
    "@/components/cards/card_blog": () => null,
    "@/libs/serverFetch": async (path) => { requestedPath = path; return response },
  }
  const { default: News } = loadJsx("../pages/news/index.js", modules)
  const { default: Blog } = loadJsx("../pages/blogs/index.js", modules)
  assert.equal(typeof Blog.getInitialProps, "function")
  assert.equal(typeof News.getInitialProps, "function")

  const props = await News.getInitialProps({ query: { cursor: "5" } })
  assert.equal(requestedPath, "/news?pageSize=20&cursor=5")
  assert.deepEqual(props, { items, nextCursor: null, error: null })
  assert.match(renderToStaticMarkup(React.createElement(News, props)), /Published news/)

  response = new Response(null, { status: 503 })
  const unavailable = await News.getInitialProps({ query: {} })
  assert.match(unavailable.error, /News is temporarily unavailable/)

  requestedPath = null
  const invalid = await News.getInitialProps({ query: { cursor: ["1", "2"] } })
  assert.equal(invalid.error, "Invalid news page cursor.")
  assert.equal(requestedPath, null)
})

test("publication landing pages link to static About pages with distinct editorial scopes", () => {
  let seo
  const mocks = {
    "next/link": (props) => React.createElement("a", props),
    "@/components/TagSEO": (props) => { seo = props; return null },
    "@/components/page-management-panel": () => null,
    "@/components/cards/card_news": () => null,
    "@/components/cards/card_blog": () => null,
    "@/libs/serverFetch": () => assert.fail("Publication content must render without fetching"),
  }
  const publications = [
    {
      route: "blogs", name: "The Guild Journal", tagline: "Building the future of artist-owned culture.",
      props: { blogs: [] },
      sections: ["Our Purpose", "What We Publish", "Editorial Standards", "Who Writes For The Journal"],
      scope: /The Guild Journal is not an independent news publication\./,
    },
    {
      route: "news", name: "The Arts Record", tagline: "The public record of creative communities.",
      props: { items: [], nextCursor: null },
      sections: ["Our Mission", "What We Are Today", "What Makes Us Different", "What We Cover", "Community-Powered Journalism", "Editorial Principles", "Our Vision"],
      scope: /The Arts Record currently operates as a publishing platform and editorial experiment within Twisted Artists Guild\./,
    },
  ]
  for (const { route, name, tagline, props, sections, scope } of publications) {
    const { default: Landing } = loadJsx(`../pages/${route}/index.js`, mocks)
    const { default: About } = loadJsx(`../pages/${route}/about.js`, mocks)
    const landing = renderToStaticMarkup(React.createElement(Landing, props))
    assert.ok(landing.includes(name))
    assert.ok(landing.includes(tagline))
    assert.ok(landing.includes(`href="/${route}/about"`))
    assert.equal(seo.metadataProp.title, name)
    assert.equal(seo.canonicalSlug, route)
    const about = renderToStaticMarkup(React.createElement(About))
    assert.equal(seo.metadataProp.title, `About ${name}`)
    assert.equal(seo.canonicalSlug, `${route}/about`)
    assert.equal((about.match(/<h1\b/g) || []).length, 1)
    for (const section of sections) assert.ok(about.includes(`>${section}</h2>`))
    assert.match(about, scope)
    assert.ok(about.includes(`href="/${route}"`))
    assert.equal((about.match(/<figure\b/g) || []).length, 2)
    assert.equal((about.match(/<figcaption\b/g) || []).length, 2)
    assert.doesNotMatch(about, /<img\b|href="\/blog(?:\/|")/)
    if (route === "news") {
      assert.doesNotMatch(landing + about + JSON.stringify(seo), /Guild Dispatch|creative frontier/)
      assert.match(landing, /Through reporting, interviews, event coverage, analysis, and contributor-led storytelling/)
      assert.match(about, /<strong>Report accurately\. Document faithfully\. Preserve what matters\.<\/strong>/)
      assert.match(about, /<h3[^>]*>Preservation<\/h3>/)
      assert.match(about, /<strong>To serve as the public record of creative communities\.<\/strong>/)
    }
  }
})

test("API errors surface the server's problem details", async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => Response.json({ title: "This story has changed." }, { status: 409 })
    await assert.rejects(newsRequest("/1", { method: "PUT", body: "{}" }), /This story has changed/)
  } finally { globalThis.fetch = original }
})

test("API validation errors expose the failing fields instead of a generic title", async () => {
  const original = globalThis.fetch
  try {
    globalThis.fetch = async () => Response.json({
      title: "One or more validation errors occurred.",
      errors: {
        SampleUrl: ["The SampleUrl field is not a valid fully-qualified http, https, or ftp URL."],
        Byline: ["The Byline field is required."],
      },
    }, { status: 400 })
    await assert.rejects(newsRequest("/applications", { method: "POST", body: "{}" }), (error) => {
      assert.match(error.message, /SampleUrl.*not a valid/)
      assert.match(error.message, /Byline.*required/)
      return true
    })
  } finally { globalThis.fetch = original }
})

test("shared news media saves preserve current revisions, other media, captions and editor credit", async () => {
  const original = globalThis.fetch
  let record = {
    story: { newsStoryID: 5, status: "in-review", revision: 10, coverPic: { pictureID: 1 }, profilePic: { pictureID: 2 } },
    galleryItems: [
      { pictureID: 3, videoID: null, caption: "Photo caption", url: "https://example.com/photo.jpg" },
      { pictureID: null, videoID: 4, caption: "Video caption", url: "https://vimeo.com/4", embedUrl: "https://player.vimeo.com/video/4" },
    ],
  }
  const requests = []
  try {
    globalThis.fetch = async (path, options = {}) => {
      if (!options.body) return Response.json(record)
      const payload = JSON.parse(options.body)
      requests.push({ path, payload })
      const updated = {
        ...record,
        story: { ...record.story, revision: record.story.revision + 1,
          coverPic: { pictureID: payload.coverPicID ?? record.story.coverPic.pictureID } },
        galleryItems: path.endsWith("/video")
          ? [...record.galleryItems, { videoID: 7, embedUrl: payload.embedURL, url: payload.url }]
          : payload.galleryItems,
      }
      return Response.json(updated)
    }
    const adapter = createNewsMediaAdapter({
      id: 5, getRecord: () => record, getEditor: () => "artist:41", onUpdated: (updated) => { record = updated },
    })
    const loaded = await adapter.loadGallery()
    assert.equal(loaded.gallery.galleryItems[1].video.embedURL, "https://player.vimeo.com/video/4")
    await adapter.saveGallery({ items: [{ videoID: 4 }, { pictureID: 3 }] })
    await adapter.setImage(9, "cover")
    const video = await adapter.addVideo({ url: "https://vimeo.com/7", embedURL: "https://player.vimeo.com/video/7", provider: "vimeo" })
    assert.deepEqual(requests.map((request) => request.payload.revision), [10, 11, 12])
    assert.equal(requests[0].payload.profilePicID, 2)
    assert.deepEqual(requests[0].payload.galleryItems.map((item) => item.caption), ["Video caption", "Photo caption"])
    assert.equal(requests[1].payload.coverPicID, 9)
    assert.deepEqual(requests[1].payload.galleryItems, requests[0].payload.galleryItems)
    assert.ok(requests.every((request) => request.payload.editor.type === "artist" && request.payload.editor.id === 41))
    assert.equal(video.videoID, 7)
    assert.equal(record.story.revision, 13)
  } finally { globalThis.fetch = original }
})

test("news blob operations require current story access and protect both sides of moves", async () => {
  const requests = []
  const fetchApi = async (path, options) => {
    requests.push({ path, options })
    return path.includes("/6/") ? Response.json({}, { status: 403 }) : Response.json({ userID: 7, canManage: true })
  }
  const req = { headers: { authorization: "Bearer local-test-session" } }
  const allowed = await authorizeNewsMediaChange({ req, blobNames: ["platformpics/news/5/cover/a.jpg"], fetchApi })
  assert.deepEqual(allowed, { ok: true, userID: 7 })
  assert.equal(requests[0].options.headers.Authorization, req.headers.authorization)
  const move = await authorizeNewsMediaChange({
    req, blobNames: ["platformpics/news/5/cover/a.jpg", "platformpics/news/6/cover/a.jpg"], fetchApi,
  })
  assert.equal(move.status, 403)
  const before = requests.length
  assert.equal((await authorizeNewsMediaChange({ req: {}, blobNames: ["platformpics/news/5/gallery/a.jpg"], fetchApi })).status, 401)
  assert.equal((await authorizeNewsMediaChange({ req, blobNames: ["platformpics/news/5/../6/cover/a.jpg"], fetchApi })).status, 400)
  assert.equal((await authorizeNewsMediaChange({ req, blobNames: ["platformpics/news/0/cover/a.jpg"], fetchApi })).status, 400)
  assert.equal((await authorizeNewsMediaChange({
    req, blobNames: ["platformpics/user/8/profile/a.jpg", "platformpics/news/5/profile/a.jpg"], fetchApi,
  })).status, 403)
  assert.deepEqual(await authorizeNewsMediaChange({ req: {}, blobNames: ["platformpics/blog/5/gallery/a.jpg"], fetchApi }), { ok: true })
  assert.equal(requests.length, before)
  assert.equal(getNewsMediaTarget("news/5/profile/a.jpg", "platformpics").storyId, 5)
})

test("news uploads use authenticated picture metadata and reject unauthorized blob changes", async () => {
  const previousConnection = process.env.AZURE_STORAGE_CONNECTION_STRING
  process.env.AZURE_STORAGE_CONNECTION_STRING = "local-storage-test-only"
  const operations = []
  let allow = true
  const apiRequests = []
  try {
    const { default: upload } = loadJsx("../pages/api/image/upload.js", {
      "@azure/storage-blob": { BlobServiceClient: { fromConnectionString: () => ({
        getContainerClient: () => ({ getBlockBlobClient: () => ({
          url: "https://storage.example/tagpictures/platformpics/news/5/cover/a.png",
          uploadStream: async () => { operations.push("upload") },
        }) }),
      }) } },
      formidable: () => ({ parse: async () => [{
        userID: ["999"], category: ["news"], entityID: ["5"], container: ["tagpictures"],
        startPrefix: ["platformpics/news/5/cover/"], targetPrefix: ["platformpics/news/5/cover/"],
      }, { file: [{ originalFilename: "a.png", mimetype: "image/png", size: 100, filepath: "local-upload-test" }] }] }),
      fs: {
        createReadStream: () => null,
        promises: {
          unlink: async () => {},
          open: async () => ({
            read: async (buffer) => { buffer.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); return { bytesRead: 8 } },
            close: async () => {},
          }),
        },
      },
      "@/libs/serverFetch": async (path, options) => {
        apiRequests.push({ path, options })
        return path === "/picture" ? Response.json({ pictureID: 9 })
          : allow ? Response.json({ userID: 7, canManage: true }) : Response.json({}, { status: 403 })
      },
      "@/utils/venue-media": createRequire(import.meta.url)("./venue-media.js"),
      "@/utils/news-workflow": { authorizeNewsMediaChange, getNewsMediaTarget },
    })
    const response = { status(code) { this.code = code; return this }, json(body) { this.body = body; return this } }
    await upload({ method: "POST", headers: { authorization: "Bearer local-test-session" } }, response)
    assert.equal(response.code, 200)
    assert.equal(response.body.persistedPictureId, 9)
    assert.deepEqual(operations, ["upload"])
    const metadata = apiRequests.find((request) => request.path === "/picture")
    assert.equal(JSON.parse(metadata.options.body).UserID, 7)
    assert.equal(metadata.options.headers.Authorization, "Bearer local-test-session")
    allow = false
    await upload({ method: "POST", headers: { authorization: "Bearer local-test-session" } }, response)
    assert.equal(response.code, 403)
    assert.equal(operations.length, 1)
  } finally {
    if (previousConnection === undefined) delete process.env.AZURE_STORAGE_CONNECTION_STRING
    else process.env.AZURE_STORAGE_CONNECTION_STRING = previousConnection
  }
})

test("the news editor uses shared media managers and the full inline-media editor", async () => {
  const managers = []
  const editors = []
  const panels = []
  const record = {
    story: { newsStoryID: 5, title: "A story", byline: "Summary", revision: 1, status: "draft", createdByUserID: 7 },
    body: "<p>Body</p>", galleryItems: [
      { pictureID: 3, url: "https://example.com/photo.jpg", caption: "Gallery photo" },
      { videoID: 4, url: "https://vimeo.com/4", embedUrl: "https://player.vimeo.com/video/4" },
    ],
  }
  const currentUser = { id: "7", name: "Writer" }
  const page = loadJsx("../pages/portal/news/[id].js", {
    react: { ...React,
      useState: (initial) => [initial === null ? record
        : initial?.body === "" ? { title: record.story.title, byline: record.story.byline, body: record.body } : initial, () => {}],
      useMemo: (factory) => factory(),
      useCallback: (callback) => callback,
      useRef: (initial) => ({ current: initial === null ? record : initial }),
      useEffect: () => {},
    },
    "next/dynamic": (loader) => loader.toString().includes("GalleryManager")
      ? (props) => { managers.push(props); return React.createElement("div", null, props.title) }
      : (props) => { editors.push(props); return null },
    "next/router": { useRouter: () => ({ query: { id: "5" }, isReady: true, asPath: "/portal/news/5" }) },
    "next-auth/react": { useSession: () => ({ data: { user: currentUser } }) },
    "next/link": (props) => React.createElement("a", props),
    "@/components/TagSEO": () => null,
    "@/components/page-management-panel": (props) => { panels.push(props); return null },
    "@/components/feed/article-announcement": () => null,
    "@/components/cards/card_news": { NewsCredit: () => null },
    "@/components/security/sanitize": { stripHtmlText: (value) => value },
    "@/hooks/use-news-access": () => ({ status: "authenticated", access: { userID: 7, canCreate: true } }),
    "@/utils/news-workflow": { createNewsMediaAdapter, newsActions, newsEditorMedia, newsIdentity, newsRequest },
  })
  const html = renderToStaticMarkup(React.createElement(page.default))
  assert.equal(panels.length, 1)
  assert.equal(panels[0].entityType, "news")
  assert.equal(panels[0].entity, record.story)
  assert.deepEqual(managers.map((manager) => manager.folderKind), ["cover", "profile", "gallery"])
  for (const manager of managers) {
    assert.equal(manager.entityType, "news")
    assert.equal(manager.entityId, 5)
    assert.equal(manager.currentUser, currentUser)
    assert.equal(manager.basePrefix, `platformpics/news/5/${manager.folderKind}/`)
    assert.equal(manager.lockedRootPrefix, manager.basePrefix)
    assert.equal(manager.singleImageMode, manager.folderKind !== "gallery")
    assert.equal(manager.allowVideo, manager.folderKind === "gallery")
    assert.equal(manager.mediaAdapter, managers[0].mediaAdapter)
    assert.equal(manager.onDirtyChange, managers[0].onDirtyChange)
    assert.equal(manager.onBusyChange, managers[0].onBusyChange)
  }
  assert.equal(typeof managers[2].onDirtyChange, "function")
  assert.equal(typeof managers[2].onBusyChange, "function")
  assert.doesNotMatch(html, /Gallery media type|Choose media|Save media/)
  assert.equal(editors.length, 1)
  const editor = editors[0]
  assert.equal(editor.preset, "full")
  assert.equal(editor.showImageUpload, true)
  assert.equal(editor.enableYoutube, true)
  assert.equal(editor.deleteImagesOnRemove, false)
  assert.equal(editor.uploadContext.startPrefix, "platformpics/news/5/inline/")
  assert.equal(editor.uploadContext.targetPrefix, editor.uploadContext.startPrefix)
  assert.deepEqual(editor.mediaLibrary.map((item) => item.type), ["image", "video"])
  const original = globalThis.fetch
  try {
    globalThis.fetch = async (path) => {
      assert.equal(path, "/api/news/workspace/5")
      return Response.json(record)
    }
    assert.deepEqual(await editor.onRefreshMediaLibrary(), editor.mediaLibrary)
  } finally { globalThis.fetch = original }
})

test("inline image uploads preserve the story folder and do not add gallery items", async () => {
  const original = globalThis.fetch
  const requests = []
  try {
    globalThis.fetch = async (path, options) => {
      requests.push({ path, body: options.body })
      return Response.json({ url: "https://storage.example/inline/photo.png" })
    }
    const url = await uploadImageToAzure(new File(["image"], "photo.png", { type: "image/png" }), {
      userID: 7, category: "news", entityID: 5, container: "tagpictures",
      startPrefix: "platformpics/news/5/inline/", targetPrefix: "platformpics/news/5/inline/",
    })
    assert.equal(url, "https://storage.example/inline/photo.png")
    assert.equal(requests.length, 1)
    assert.equal(requests[0].path, "/api/image/upload")
    assert.equal(requests[0].body.get("container"), "tagpictures")
    assert.equal(requests[0].body.get("startPrefix"), "platformpics/news/5/inline/")
    assert.equal(requests[0].body.get("targetPrefix"), "platformpics/news/5/inline/")
    assert.equal(requests[0].body.get("category"), "news")
  } finally { globalThis.fetch = original }
})

test("gallery images and supported videos are inserted as native Tiptap media nodes", () => {
  const require = createRequire(import.meta.url)
  const { insertTiptapMedia } = loadJsx("../components/tiptap/tiptap-editor.js", {
    "@/components/tiptap/tiptap-presets": { getFontOptions: () => [], getTiptapExtensions: () => [] },
    "@/components/tiptap/tiptap-vimeo": require("../components/tiptap/tiptap-vimeo.js"),
    "@/libs/media-controller": { uploadImageToAzure },
  })
  const inserted = []
  const chain = { focus() { return this }, run() { return true } }
  for (const command of ["setImage", "setVimeoVideo", "setYoutubeVideo"]) {
    chain[command] = (attributes) => { inserted.push({ command, attributes }); return chain }
  }
  const editor = { chain: () => chain }
  const media = newsEditorMedia([
    { pictureID: 3, url: "https://example.com/photo.jpg", caption: "Gallery photo" },
    { videoID: 4, url: "https://vimeo.com/123", embedUrl: "https://player.vimeo.com/video/123" },
    { videoID: 5, url: "https://www.youtube.com/watch?v=abcdefghijk", embedUrl: "https://www.youtube.com/embed/abcdefghijk" },
  ])
  for (const item of media) insertTiptapMedia(editor, item)
  assert.deepEqual(inserted.map((item) => item.command), ["setImage", "setVimeoVideo", "setYoutubeVideo"])
  assert.equal(inserted[0].attributes.alt, "Gallery photo")
  assert.equal(inserted[1].attributes.src, "https://player.vimeo.com/video/123")
  assert.equal(inserted[2].attributes.src, "https://www.youtube.com/embed/abcdefghijk")
  assert.throws(() => insertTiptapMedia(editor, { type: "image", src: "javascript:alert(1)" }), /HTTPS/)
  assert.throws(() => insertTiptapMedia(editor, { type: "video", src: "https://untrusted.example/embed" }), /Vimeo or YouTube/)
  assert.equal(inserted.length, 3)
})

test("an upload without its image URL is reported as a failure", async () => {
  const original = globalThis.fetch
  const originalError = console.error
  try {
    globalThis.fetch = async () => Response.json({})
    console.error = () => {}
    await assert.rejects(() => uploadImageToAzure(new File(["image"], "photo.png")), /did not return an image URL/)
  } finally {
    globalThis.fetch = original
    console.error = originalError
  }
})

test("existing Tiptap consumers render without a library and disabled editors block media uploads", () => {
  let options
  let uploads = 0
  const { default: Editor } = loadJsx("../components/tiptap/tiptap-editor.js", {
    "@tiptap/react": {
      useEditor: (configuration) => {
        options = configuration
        return { getAttributes: () => ({}), isActive: () => false }
      },
      EditorContent: () => React.createElement("div", null, "Existing editor content"),
    },
    "@/components/tiptap/tiptap-presets": { getFontOptions: () => [], getTiptapExtensions: () => [] },
    "@/components/tiptap/tiptap-vimeo": createRequire(import.meta.url)("../components/tiptap/tiptap-vimeo.js"),
    "@/libs/media-controller": { uploadImageToAzure: async () => { uploads++; return "https://example.com/photo.png" } },
  })
  assert.match(renderToStaticMarkup(React.createElement(Editor, { value: "<p>Body</p>" })), /Existing editor content/)
  const file = new File(["image"], "photo.png", { type: "image/png" })
  for (const props of [{ readOnly: true }, { allowImageUploads: false }]) {
    renderToStaticMarkup(React.createElement(Editor, { preset: "full", ...props }))
    const handled = !props.readOnly
    assert.equal(options.editorProps.handleDrop({}, { dataTransfer: { files: [file] } }, null, false), handled)
    assert.equal(options.editorProps.handlePaste({}, { clipboardData: { items: [{ type: "image/png", getAsFile: () => file }] } }), handled)
  }
  assert.equal(uploads, 0)
})

test("the first hub tab creates a story with its body and preserves the form across workspace tabs", async () => {
  const states = []
  let stateIndex = 0
  const requests = []
  const navigation = []
  let access = { userID: 7, canCreate: true, identities: [{ type: "user", id: 7, name: "Author" }] }
  const BodyEditor = () => React.createElement("div", null, "Story body editor")
  const page = loadJsx("../pages/portal/news/index.js", {
    react: { ...React, useState: (initial) => {
      const index = stateIndex++
      if (!(index in states)) states[index] = initial
      return [states[index], (value) => { states[index] = typeof value === "function" ? value(states[index]) : value }]
    }, useEffect: (effect) => effect() },
    "next/dynamic": (loader) => loader.toString().includes("news-application-form") ? () => null : BodyEditor,
    "next/router": { useRouter: () => ({ push: async (path) => { navigation.push(path) } }) },
    "next/link": (props) => React.createElement("a", props),
    "@/components/TagSEO": () => null,
    "@/components/cards/card_news": { NewsCredit: () => null },
    "@/components/security/sanitize": { stripHtmlText: (value) => value },
    "@/hooks/use-news-access": () => ({ status: "authenticated", access }),
    "@/utils/news-workflow": { newsIdentity, canReviewNewsApplication, newsRequest: async (path, options) => {
      requests.push({ path, options })
      return options?.method === "POST" ? { story: { newsStoryID: 71 } } : { items: [], nextCursor: null }
    } },
  })
  const render = () => { stateIndex = 0; return page.default() }
  const find = (root, predicate) => {
    const elements = [root]
    while (elements.length) {
      const element = elements.shift()
      if (!React.isValidElement(element)) continue
      if (predicate(element)) return element
      elements.push(...React.Children.toArray(element.props.children))
    }
  }
  const button = (tree, label) => find(tree, (element) => element.type === "button" && element.props.children === label)
  let tree = render()
  const menu = (tree, label) => find(tree, (element) => element.type === "nav" && element.props["aria-label"] === label)
  const menuLabels = (nav) => React.Children.toArray(nav.props.children[1].props.children).map((element) => element.props.children)
  assert.deepEqual(menuLabels(menu(tree, "Authors")), ["Create Story Draft", "My drafts", "My submissions", "Edit author application"])
  assert.equal(menu(tree, "Editors"), undefined)
  assert.equal(button(tree, "Create Story Draft").props["aria-pressed"], true)
  assert.equal(requests.length, 0)
  const html = renderToStaticMarkup(tree)
  assert.match(html, /A slug is the URL-friendly name/)
  assert.match(html, /slug reservation workflow once we decide the public URL format/)
  assert.doesNotMatch(html, /href="\/news"|href="\/join\/news"/)
  assert.ok(button(tree, "Edit author application"))
  assert.doesNotMatch(html, /Loading workspace|No entries in this view/)
  for (const [label, value] of [["Title", "Community arts"], ["Byline", "Local news"]]) {
    const field = find(tree, (element) => element.type === "label" && React.Children.toArray(element.props.children).includes(label))
    React.Children.toArray(field.props.children).find((child) => child.type === "input").props.onChange({ target: { value } })
    tree = render()
  }
  const slug = find(tree, (element) => element.props.id === "news-draft-path")
  assert.equal(slug.props["aria-describedby"], "news-draft-slug-help news-draft-slug-reservation")
  slug.props.onChange({ target: { value: "community-arts" } })
  tree = render()
  const body = "<h3>Community arts</h3><p>The actual story body.</p>"
  const editor = find(tree, (element) => element.type === BodyEditor)
  assert.equal(editor.props.allowImageUploads, false)
  editor.props.onChange(body)
  tree = render()
  button(tree, "My drafts").props.onClick()
  tree = render()
  assert.equal(find(tree, (element) => element.type === "form"), undefined)
  assert.equal(requests.at(-1).path, "/workspace?pageSize=20&status=draft&mine=true")
  await Promise.resolve()
  button(tree, "Create Story Draft").props.onClick()
  tree = render()
  assert.equal(find(tree, (element) => element.type === BodyEditor).props.value, body)
  const form = find(tree, (element) => element.type === "form")
  await form.props.onSubmit({ preventDefault() {} })
  assert.deepEqual(JSON.parse(requests.at(-1).options.body), {
    path: "community-arts", title: "Community arts", byline: "Local news", author: { type: "user", id: 7 }, body,
  })
  assert.deepEqual(navigation, ["/portal/news/71"])
  access = { ...access, canEdit: true, canPublish: true, canReviewApplications: true }
  tree = render()
  assert.deepEqual(menuLabels(menu(tree, "Authors")), ["Create Story Draft", "My drafts", "My submissions", "Edit author application"])
  assert.deepEqual(menuLabels(menu(tree, "Editors")), ["Review queue", "Published / archived", "Author applications"])
  button(tree, "Review queue").props.onClick()
  tree = render()
  assert.equal(requests.at(-1).path, "/workspace?pageSize=20&status=in-review")
  button(tree, "Create Story Draft").props.onClick()
  tree = render()
  assert.equal(find(tree, (element) => element.type === BodyEditor).props.value, body)
  access = { ...access, canCreate: false, canEdit: true }
  tree = render()
  assert.equal(find(tree, (element) => element.type === "form"), undefined)
  assert.equal(button(tree, "Create Story Draft"), undefined)
  assert.equal(button(tree, "Review queue").props["aria-pressed"], true)
  assert.equal(menu(tree, "Authors"), undefined)
  access = { ...access, canEdit: false, canPublish: true, canReviewApplications: false }
  tree = render()
  assert.deepEqual(menuLabels(menu(tree, "Editors")), ["Published / archived"])
  access = { ...access, canPublish: false, canReviewApplications: true }
  tree = render()
  assert.deepEqual(menuLabels(menu(tree, "Editors")), ["Author applications"])
  access = { ...access, canEdit: false, canPublish: false, canReviewApplications: false }
  const count = requests.length
  tree = render()
  assert.equal(button(tree, "Edit author application"), undefined)
  assert.equal(menu(tree, "Authors"), undefined)
  assert.equal(menu(tree, "Editors"), undefined)
  assert.equal(requests.length, count)
})

test("own application edits load on demand and resubmit with the current revision while showing approved values", async () => {
  const states = []
  let index = 0
  const requests = []
  const approved = {
    userID: 7, status: "approved", revision: 3, byline: "Arts correspondent", proposedScope: "Local arts",
    interests: "Community", writingSample: "An original sample.", sampleUrl: null,
    approvedByline: "Arts correspondent", approvedProposedScope: "Local arts", approvedAt: "2026-01-01T00:00:00Z",
  }
  const component = loadJsx("../components/join/news-application-form.js", {
    react: { ...React, useState: (initial) => {
      const slot = index++
      if (!(slot in states)) states[slot] = initial
      return [states[slot], (value) => { states[slot] = typeof value === "function" ? value(states[slot]) : value }]
    }, useEffect: (effect) => effect() },
    "next/link": (props) => React.createElement("a", props),
    "@/utils/news-workflow": { newsRequest: async (path, options) => {
      requests.push({ path, options })
      return options ? { ...approved, ...JSON.parse(options.body).application, status: "pending", revision: 4 } : { application: approved }
    } },
  })
  const render = (active) => { index = 0; return component.NewsApplicationEditor({ userID: 7, active }) }
  const getForm = (tree) => {
    const elements = [tree]
    while (elements.length) {
      const element = elements.shift()
      if (!React.isValidElement(element)) continue
      if (element.type === component.default) return element
      elements.push(...React.Children.toArray(element.props.children))
    }
  }
  render(false)
  assert.equal(requests.length, 0)
  render(true)
  await Promise.resolve()
  let tree = render(true)
  assert.equal(requests.length, 1)
  assert.equal(requests[0].path, "/applications/me")
  let form = getForm(tree)
  assert.equal(form.props.form.byline, approved.byline)
  assert.equal(form.props.form.termsAccepted, false)
  assert.equal(form.props.unchanged, true)
  form.props.onChange({ ...form.props.form, byline: "Arts and events correspondent", proposedScope: "Local arts and community events", termsAccepted: true })
  render(false)
  tree = render(true)
  assert.equal(requests.length, 1)
  form = getForm(tree)
  assert.equal(form.props.form.byline, "Arts and events correspondent")
  const html = renderToStaticMarkup(tree)
  assert.match(html, /Current approved byline:.*Arts correspondent/)
  assert.match(html, /Current approved scope:.*Local arts/)
  await form.props.onSubmit({ preventDefault() {} })
  const request = requests.at(-1)
  assert.equal(request.path, "/applications/me")
  assert.equal(request.options.method, "PUT")
  assert.deepEqual(JSON.parse(request.options.body), {
    revision: 3, application: {
      byline: "Arts and events correspondent", proposedScope: "Local arts and community events",
      interests: approved.interests, writingSample: approved.writingSample, sampleUrl: null, termsAccepted: true,
    },
  })
  tree = render(true)
  assert.equal(getForm(tree).props.form.termsAccepted, false)
  assert.match(renderToStaticMarkup(tree), /Updates submitted for review.*approved byline, scope and author access remain live/)
})

test("application submissions send null for an unused sample link and preserve link-only samples", async () => {
  const original = globalThis.fetch
  const requests = []
  try {
    globalThis.fetch = async (path, options) => {
      requests.push({ path, options, body: JSON.parse(options.body) })
      return Response.json({ status: "pending" }, { status: 201 })
    }
    for (const sample of [
      { writingSample: "An original writing sample.", sampleUrl: "" },
      { writingSample: "", sampleUrl: "https://example.com/sample" },
    ]) {
      const form = { byline: "Arts correspondent", proposedScope: "Local arts", interests: "Guild news",
        termsAccepted: true, ...sample }
      const page = loadJsx("../pages/join/news/index.js", {
        react: { ...React, useState: (initial) => [
          initial?.sampleUrl === "" ? form : initial, () => {},
        ] },
        "next-auth/react": { useSession: () => ({ status: "authenticated", data: { user: { id: "7" } } }) },
        "next/link": (props) => React.createElement("a", props),
        "@/components/join/common/join-page-shell": ({ children }) => children,
        "@/utils/news-workflow": { newsRequest },
        "@/components/join/news-application-form": applicationComponents,
      })
      const elements = [page.default()]
      let applicationForm
      while (elements.length) {
        const element = elements.pop()
        if (!React.isValidElement(element)) continue
        if (element.type === applicationComponents.default) { applicationForm = element; break }
        elements.push(...React.Children.toArray(element.props.children))
      }
      assert.ok(applicationForm)
      await applicationForm.props.onSubmit({ preventDefault() {} })
      const request = requests.at(-1)
      assert.equal(request.path, "/api/news/applications")
      assert.equal(request.options.headers["Content-Type"], "application/json")
      assert.deepEqual(request.body, { ...form, sampleUrl: sample.sampleUrl || null })
    }
    assert.equal(requests.length, 2)
  } finally { globalThis.fetch = original }
})

test("signed-in applicants see the initial form without loading news access or an application", () => {
  const requests = []
  const modules = {
    react: { ...React, useEffect: (effect) => effect() },
    "next-auth/react": { useSession: () => ({ status: "authenticated", data: { user: { id: "7" } } }) },
    "next/link": (props) => React.createElement("a", props),
    "@/components/join/common/join-page-shell": ({ children }) => React.createElement("section", null, children),
    "@/hooks/use-news-access": () => ({ status: "authenticated", access: null, loading: true }),
    "@/utils/news-workflow": { newsRequest: (path) => {
      requests.push(path)
      return Promise.resolve({ application: null })
    } },
    "@/components/join/news-application-form": applicationComponents,
  }
  const page = loadJsx("../pages/join/news/index.js", modules)
  const html = renderToStaticMarkup(React.createElement(page.default))
  assert.match(html, /<form/)
  assert.match(html, /Writing interests/)
  assert.match(html, /News author byline/)
  assert.match(html, /Proposed writing scope/)
  assert.match(html, /Submit application/)
  assert.doesNotMatch(html, /Loading your application/)
  assert.deepEqual(requests, [])
})

test("news user credits show their byline below the name without changing artist credits", () => {
  const { NewsCredit } = loadJsx("../components/cards/card_news.js", {
    "@/components/cards/UnifiedCard": ({ title, summary, footer }) => React.createElement("article", null,
      React.createElement("h3", null, title), React.createElement("p", null, summary), footer),
    "@/components/security/sanitize": { stripHtmlText: (value) => value },
    "@/hooks/useEntityProfileImage": { useEntityProfileImage: () => "" },
  })
  const credit = { type: "user", id: 7, name: "Writer", href: "/user/writer", byline: "Community arts correspondent" }
  const render = (value) => renderToStaticMarkup(React.createElement(NewsCredit, { credit: value, label: "Written by" }))
  const user = render(credit)
  assert.match(user, /<h3>Writer<\/h3><p>Community arts correspondent<\/p>/)
  assert.match(user, /Written by/)
  const artist = render({ ...credit, type: "artist" })
  assert.doesNotMatch(artist, /Community arts correspondent/)
  assert.match(artist, /Written by/)
  assert.match(render({ ...credit, byline: null }), /Written by/)
})
