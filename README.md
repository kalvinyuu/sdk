# @shopg41/sdk

Typed JavaScript/TypeScript SDK for the shopG41 store platform. Works in browsers, Node.js, Bun, Cloudflare Workers — anywhere with `fetch`.

## Install

```bash
bun add @shopg41/sdk
# or
npm install @shopg41/sdk
```

## Quick start

```ts
import { ShopG41Client } from "@shopg41/sdk"

const client = new ShopG41Client({
  baseUrl: "https://mystore.shopg41.com",
})

// Calling the platform host instead of the store's own host? Name the store:
const headless = new ShopG41Client({ baseUrl: "https://shopg41.com", tenant: "mystore" })
```

## Public API

All methods are fully typed. Authentication is automatic — cookie-based for the
routes that need a shopper session (orders, comments, reviews).

### Products

```ts
const { products } = await client.products.list()
const { product } = await client.products.get(1)
const { images } = await client.products.gallery(1)
const { options, customFields, variants } = await client.products.options(1)
```

Every product carries `kind` (`physical` | `digital` | `service` | `food` |
`subscription` | `booking`) and the matching `fulfilment` settings, so a headless
storefront can render the right buy button and the right questions.

### Blog

```ts
const { posts } = await client.blog.list()
const { post } = await client.blog.get("my-post-slug")
```

### CMS

```ts
const { entries } = await client.cms.list("testimonials")
const { entry } = await client.cms.get("testimonials", 1)
```

### Storefront

```ts
const { settings } = await client.storefront.settings()
const { analytics } = await client.storefront.analytics()
const { banners } = await client.storefront.banners()
```

### Orders (requires auth)

```ts
const { orders } = await client.orders.list()

// Guest order lookup after Stripe checkout — no login, the session id is the bearer:
const { order } = await client.orders.bySession(sessionId)
```

### Shopper auth

Headless storefronts sign the shopper in with a bearer token instead of the
platform's cookie. Prefer a **server-to-server BFF** (the token in your own
httpOnly cookie, as `starters/nextjs-store` does); if you must sign in from the
browser, add your exact origin to the store's `EXTRA_TRUSTED_ORIGINS`.

```ts
const result = await client.auth.signIn({ email, password })
result.token // also in the `set-auth-token` header; the client stores it
const me = await client.auth.session()
const { orders } = await client.orders.list() // Authorization: Bearer …
await client.auth.signOut()

// Already have a token (e.g. read from your BFF cookie)?
client.auth.setToken(token)
```

### Cart and checkout

There is no server-side cart: a basket lives in your app, and the endpoint
validates it when you check out. **No API key is needed** — checkout is a public
route, and a guest is a normal customer.

```ts
const { url } = await client.checkout.createSession({
  items: [{ productId: 1, quantity: 2 }],
})
// redirect to `url` for Stripe checkout
```

Control fields sit next to `items` — they are forwarded to the endpoint:

```ts
await client.checkout.createSession({
  items: [
    {
      productId: 1,
      quantity: 1,
      options: [{ optionName: "Size", optionValue: "XL" }],
      scheduledFor: "2027-01-02T10:00:00Z", // food/booking lines
      deliveryMethod: "pickup",
    },
  ],
  discountCode: "SAVE10", // priced server-side
  currency: "gbp",
  paymentMethod: "bacs", // bank transfer instead of card
  source: { utm_source: "newsletter" },
})
```

`createSession` accepts either that ergonomic form or the wire form the endpoint
actually takes (`CartDetails`, the map keyed by product id declared in
`src/types.ts`). The items form is resolved first: the store's
public catalogue supplies each line's Stripe `price_id` (which is what the
server matches its inventory on), and a line that chose options has their price
adjustments read from `GET /api/products/:id/options` — never from your request
body. That costs up to three public requests before checkout: products,
settings, and the options of any product whose options were chosen.

The server enforces the basket on its side regardless: stock, a £0.30 minimum,
20 items maximum, one subscription per session, and the store's tax and delivery
settings. Orders are created by the Stripe webhook, not by this call.

### Custom endpoints

```ts
// Tenants can define custom endpoints at /api/e/*
const data = await client.endpoints.call<MyType>("/featured-products")
const result = await client.endpoints.call("/submit", {
  method: "POST",
  body: { name: "value" },
})
```

## Error handling

```ts
import {
  ShopG41Client,
  ShopG41Error,
  ShopG41AuthError,
  ShopG41NotFoundError,
  ShopG41ValidationError,
} from "@shopg41/sdk"

try {
  await client.products.get(99999)
} catch (e) {
  if (e instanceof ShopG41NotFoundError) {
    console.log("Product not found")
  } else if (e instanceof ShopG41AuthError) {
    console.log("Authentication required")
  } else if (e instanceof ShopG41Error) {
    console.log(`API error ${e.status}: ${e.message}`, e.body)
  }
}
```

## Configuring fetch

For environments without global `fetch` (or to add logging, retries, etc.):

```ts
const client = new ShopG41Client({
  baseUrl: "https://mystore.shopg41.com",
  fetch: myCustomFetch, // must match the native fetch API
})
```
