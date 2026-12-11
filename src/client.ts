import { buildError } from "./errors"
import { ProductsResource } from "./resources/products"
import { BlogResource } from "./resources/blog"
import { CmsResource } from "./resources/cms"
import { StorefrontResource } from "./resources/storefront"
import { CheckoutResource } from "./resources/checkout"
import { OrdersResource } from "./resources/orders"
import { EndpointsResource } from "./resources/endpoints"
import { BuyingResource } from "./resources/buying"
import { GameResource } from "./resources/game"
import { AuthResource } from "./resources/auth"

export interface ShopG41ClientConfig {
  baseUrl: string
  /** Base URL of the crowio buying service; defaults to baseUrl. */
  buyingBaseUrl?: string
  apiKey?: string
  /**
   * Store subdomain (or tenant id) when calling the platform host instead of
   * the store's own host. Sent as `x-tenant`, like the raw API.
   */
  tenant?: string
  fetch?: typeof fetch
}

export class ShopG41Client {
  readonly products: ProductsResource
  readonly blog: BlogResource
  readonly cms: CmsResource
  readonly storefront: StorefrontResource
  readonly checkout: CheckoutResource
  readonly orders: OrdersResource
  readonly endpoints: EndpointsResource
  readonly buying: BuyingResource
  readonly game: GameResource
  readonly auth: AuthResource

  private baseUrl: string
  private buyingBaseUrl: string
  private apiKey?: string
  private tenant?: string
  private bearerToken?: string
  private fetchFn: typeof fetch

  constructor(config: ShopG41ClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "")
    this.buyingBaseUrl = (config.buyingBaseUrl ?? config.baseUrl).replace(/\/+$/, "")
    this.apiKey = config.apiKey
    this.tenant = config.tenant
    this.fetchFn = config.fetch ?? fetch

    this.products = new ProductsResource(this)
    this.blog = new BlogResource(this)
    this.cms = new CmsResource(this)
    this.storefront = new StorefrontResource(this)
    this.checkout = new CheckoutResource(this)
    this.orders = new OrdersResource(this)
    this.endpoints = new EndpointsResource(this)
    this.buying = new BuyingResource(this)
    this.game = new GameResource(this)
    this.auth = new AuthResource(this)
  }

  /**
   * Attach a plugin-provided resource. Plugins export a factory; consumers
   * compose it in: `const hello = client.use(helloResource)`.
   */
  use<T>(factory: (client: ShopG41Client) => T): T {
    return factory(this)
  }

  /**
   * Store a shopper session token (from `auth.signIn`/`auth.signUp`) and send
   * it as `Authorization: Bearer`. `null` clears it.
   */
  setToken(token: string | null): void {
    this.bearerToken = token || undefined
  }

  async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    return this.send<T>(this.baseUrl, path, options)
  }

  /** Requests against the crowio buying service base URL. */
  async requestBuying<T>(path: string, options: RequestInit = {}): Promise<T> {
    return this.send<T>(this.buyingBaseUrl, path, options)
  }

  /** A successful response with its headers — `auth` reads `set-auth-token`. */
  async requestResponse(path: string, options: RequestInit = {}): Promise<Response> {
    const headers = this.headersFor(!!this.apiKey || !!this.bearerToken, options)
    if (!this.apiKey && !this.bearerToken) {
      ;(options as Record<string, unknown>).credentials = "include"
    }
    const response = await this.fetchFn(`${this.baseUrl}${path}`, { ...options, headers })
    if (!response.ok) {
      let body: unknown
      try {
        body = await response.json()
      } catch {
        body = await response.text()
      }
      throw buildError(response.status, body)
    }
    return response
  }

  private headersFor(withAuth: boolean, options: RequestInit): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(options.headers as Record<string, string> | undefined),
    }
    const token = this.bearerToken ?? this.apiKey
    if (withAuth && token) headers["Authorization"] = `Bearer ${token}`
    if (this.tenant) headers["x-tenant"] = this.tenant
    return headers
  }

  private async send<T>(baseUrl: string, path: string, options: RequestInit = {}): Promise<T> {
    // The shopper token belongs to this store only; never forward it to crowio.
    const headers = this.headersFor(baseUrl === this.baseUrl, options)
    if (!this.apiKey && !this.bearerToken && baseUrl === this.baseUrl) {
      ;(options as Record<string, unknown>).credentials = "include"
    }

    const response = await this.fetchFn(`${baseUrl}${path}`, { ...options, headers })

    if (!response.ok) {
      let body: unknown
      try {
        body = await response.json()
      } catch {
        body = await response.text()
      }
      throw buildError(response.status, body)
    }

    const contentType = response.headers.get("content-type") || ""
    if (contentType.includes("application/json")) {
      return response.json() as Promise<T>
    }

    return response.text() as unknown as T
  }

  async requestMultipart<T>(path: string, formData: FormData): Promise<T> {
    const headers: Record<string, string> = {}
    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`
    }
    if (this.tenant) {
      headers["x-tenant"] = this.tenant
    }

    const url = `${this.baseUrl}${path}`
    const response = await this.fetchFn(url, {
      method: "POST",
      headers,
      body: formData,
    })

    if (!response.ok) {
      let body: unknown
      try {
        body = await response.json()
      } catch {
        body = await response.text()
      }
      throw buildError(response.status, body)
    }

    return response.json() as Promise<T>
  }

  async requestMultipartPut<T>(path: string, formData: FormData): Promise<T> {
    const headers: Record<string, string> = {}
    if (this.apiKey) {
      headers["Authorization"] = `Bearer ${this.apiKey}`
    }
    if (this.tenant) {
      headers["x-tenant"] = this.tenant
    }

    const url = `${this.baseUrl}${path}`
    const response = await this.fetchFn(url, {
      method: "PUT",
      headers,
      body: formData,
    })

    if (!response.ok) {
      let body: unknown
      try {
        body = await response.json()
      } catch {
        body = await response.text()
      }
      throw buildError(response.status, body)
    }

    return response.json() as Promise<T>
  }
}
