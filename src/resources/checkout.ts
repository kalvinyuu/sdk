import type { ShopG41Client } from "../client"
import type { CreateCheckoutRequest, CreateCheckoutResponse } from "../types"

export class CheckoutResource {
  constructor(private client: ShopG41Client) {}

  async createSession(data: CreateCheckoutRequest): Promise<CreateCheckoutResponse> {
    return this.client.request("/api/checkout/session", {
      method: "POST",
      body: JSON.stringify(data),
    })
  }
}
