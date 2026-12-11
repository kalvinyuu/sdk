import { describe, expect, test } from "bun:test"
import { ShopG41Client, ShopG41ValidationError, cartDetailsFromItems, type Product } from "./index"

type Call = { url: string; init: RequestInit }

const product: Product = {
  id: 1,
  name: "Mug",
  slug: "mug",
  image: "https://cdn.test/mug.jpg",
  hoverImage: null,
  video: null,
  metaTitle: null,
  metaDescription: null,
  price: 25,
  shopBy: "each",
  price_id: "price_mug",
  inUse: true,
  typeId: null,
  cardTemplateId: null,
}

function stub(routes: (call: Call) => Response | undefined) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit = {}) => {
    const call = { url, init }
    calls.push(call)
    return routes(call) ?? new Response("{}", { headers: { "content-type": "application/json" } })
  }
  return { calls, fetch: fetch as unknown as typeof globalThis.fetch }
}

describe("client", () => {
  test("the server's error text becomes the message", async () => {
    const { fetch } = stub(() =>
      Response.json({ error: "You cannot have more than 20 items" }, { status: 400 }),
    )
    const client = new ShopG41Client({ baseUrl: "https://store.test", fetch })

    const err = await client.products.get(1).catch((e) => e)
    expect(err).toBeInstanceOf(ShopG41ValidationError)
    expect(err.message).toBe("You cannot have more than 20 items")
    expect(err.status).toBe(400)
  })

  test("sends the key and tenant, and includes cookies only without a key", async () => {
    const keyed = stub(() => Response.json({ products: [] }))
    await new ShopG41Client({
      baseUrl: "https://store.test",
      apiKey: "sk_test",
      tenant: "acme",
      fetch: keyed.fetch,
    }).products.list()
    expect(keyed.calls[0]!.init.headers).toMatchObject({
      Authorization: "Bearer sk_test",
      "x-tenant": "acme",
    })
    expect(keyed.calls[0]!.init.credentials).toBeUndefined()

    const anon = stub(() => Response.json({ products: [] }))
    await new ShopG41Client({ baseUrl: "https://store.test", fetch: anon.fetch }).products.list()
    expect(anon.calls[0]!.init.credentials).toBe("include")
  })

  test("slugs are encoded", async () => {
    const { calls, fetch } = stub(() => Response.json({ post: {} }))
    await new ShopG41Client({ baseUrl: "https://store.test", fetch }).blog.get("a/b c")
    expect(calls[0]!.url).toBe("https://store.test/api/blog/posts/a%2Fb%20c")
  })
})

describe("shopper auth", () => {
  test("keeps the token from sign-in and sends it as a bearer", async () => {
    const { calls, fetch } = stub(({ url }) => {
      if (url.endsWith("/api/auth/sign-in/email")) {
        return Response.json(
          {
            session: { expiresAt: "2027-01-01" },
            user: { id: "u1", email: "a@b.test", name: "A" },
          },
          { headers: { "set-auth-token": "tok_123", "content-type": "application/json" } },
        )
      }
      if (url.endsWith("/api/orders")) return Response.json({ orders: [] })
      if (url.endsWith("/api/auth/sign-out"))
        return Response.json({ success: true }, { status: 200 })
      return undefined
    })
    const client = new ShopG41Client({ baseUrl: "https://store.test", fetch })

    await client.auth.signIn({ email: "a@b.test", password: "pw" })
    await client.orders.list()
    expect(calls[1]!.init.headers).toMatchObject({ Authorization: "Bearer tok_123" })
    expect(calls[1]!.init.credentials).toBeUndefined()

    await client.auth.signOut()
    await client.orders.list()
    expect(calls[3]!.init.headers).not.toHaveProperty("Authorization")
  })

  test("guest order lookup encodes the session id", async () => {
    const { calls, fetch } = stub(() => Response.json({ order: { id: 1 } }))
    await new ShopG41Client({ baseUrl: "https://store.test", fetch }).orders.bySession("cs/1")
    expect(calls[0]!.url).toBe("https://store.test/api/orders/session/cs%2F1")
  })
})
describe("checkout items", () => {
  test("keeps two lines of the same product and passes the control keys", async () => {
    const { calls, fetch } = stub(({ url }) => {
      if (url.endsWith("/api/products")) return Response.json({ products: [product] })
      if (url.endsWith("/api/site/settings"))
        return Response.json({ settings: { commerce: { currency: "gbp" } } })
      if (url.endsWith("/api/products/1/options"))
        return Response.json({
          options: [
            {
              id: 1,
              name: "Size",
              values: [
                { id: 11, optionId: 1, value: "S", priceAdjustment: 0, displayOrder: 0 },
                { id: 12, optionId: 1, value: "XL", priceAdjustment: 3, displayOrder: 1 },
              ],
            },
          ],
          customFields: [],
          variants: [],
        })
      if (url.endsWith("/api/checkout/session")) return Response.json({ url: "https://pay.test" })
      return undefined
    })

    const client = new ShopG41Client({ baseUrl: "https://store.test", fetch })
    await client.checkout.createSession({
      items: [
        { productId: 1, quantity: 1, options: [{ optionName: "Size", optionValue: "S" }] },
        {
          productId: 1,
          quantity: 2,
          options: [{ optionName: "Size", optionValue: "XL" }],
          scheduledFor: "2027-01-02T10:00:00Z",
          deliveryMethod: "pickup",
        },
      ],
      discountCode: "SAVE10",
      paymentMethod: "bacs",
      currency: "gbp",
      source: { utm_source: "newsletter" },
    })

    const body = JSON.parse(String(calls.at(-1)!.init.body))
    expect(Object.keys(body).sort()).toEqual([
      "1",
      "1:2",
      "currency",
      "discountCode",
      "paymentMethod",
      "source",
    ])
    expect(body["1"].product_data.data[0].options[0].priceAdjustment).toBe(0)
    expect(body["1:2"].product_data.data[0].options[0].priceAdjustment).toBe(3)
    expect(body["1:2"].product_data.data[0].scheduledFor).toBe("2027-01-02T10:00:00Z")
    expect(body["1:2"].product_data.data[0].deliveryMethod).toBe("pickup")
    expect(body.discountCode).toBe("SAVE10")
    expect(body.paymentMethod).toBe("bacs")
  })

  test("the cart helper gives repeat lines their own key", () => {
    const cart = cartDetailsFromItems(
      [
        { productId: 1, quantity: 1 },
        { productId: 1, quantity: 1 },
      ],
      [product],
      { currency: "gbp" },
    )
    expect(Object.keys(cart)).toEqual(["1", "1:2"])
  })
})
