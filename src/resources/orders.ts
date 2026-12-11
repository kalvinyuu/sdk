import type { ShopG41Client } from "../client"
import type { ListOrdersResponse, Order } from "../types"

export class OrdersResource {
  constructor(private client: ShopG41Client) {}

  async list(): Promise<ListOrdersResponse> {
    return this.client.request("/api/orders")
  }

  /**
   * One order by its Stripe Checkout Session id — the guest-friendly lookup a
   * headless success page can use with no login. The id is the bearer.
   */
  async bySession(sessionId: string): Promise<{ order: Order }> {
    return this.client.request(`/api/orders/session/${encodeURIComponent(sessionId)}`)
  }
}
