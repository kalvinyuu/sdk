import type { ShopG41Client } from "../client"
import type { AuthSessionResponse, SignInInput, SignUpInput, SignOutResponse } from "../types"

/**
 * Shopper authentication for a headless storefront.
 *
 * The platform issues a session token in the `set-auth-token` response header
 * (the `bearer` plugin). The client stores it and sends it as
 * `Authorization: Bearer`, so `/api/orders` and the other shopper routes work
 * from any origin without relying on a third-party cookie. The store's own
 * origin must be allowed by `EXTRA_TRUSTED_ORIGINS`.
 */
export class AuthResource {
  constructor(private client: ShopG41Client) {}

  /** Store or clear a token obtained elsewhere (e.g. `set-auth-token`). */
  setToken(token: string | null): void {
    this.client.setToken(token)
  }

  async signIn(input: SignInInput): Promise<AuthSessionResponse> {
    return this.exchange("sign-in/email", input)
  }

  async signUp(input: SignUpInput): Promise<AuthSessionResponse> {
    return this.exchange("sign-up/email", input)
  }

  /** The signed-in shopper, or null. Uses the token, else the cookie. */
  async session(): Promise<AuthSessionResponse | null> {
    const response = await this.client.requestResponse("/api/auth/get-session")
    return (await response.json()) as AuthSessionResponse | null
  }

  async signOut(): Promise<SignOutResponse> {
    const result = await this.client.request<SignOutResponse>("/api/auth/sign-out", {
      method: "POST",
      body: "{}",
    })
    this.client.setToken(null)
    return result
  }

  private async exchange(path: string, input: object): Promise<AuthSessionResponse> {
    const response = await this.client.requestResponse(`/api/auth/${path}`, {
      method: "POST",
      body: JSON.stringify(input),
    })
    const body = (await response.json()) as AuthSessionResponse
    // The header carries the signed token; the body's is unsigned. Prefer the
    // signed one (both work, but this is the value the cookie would hold).
    const token = response.headers.get("set-auth-token") ?? body.token
    if (token) this.client.setToken(token)
    return { ...body, token }
  }
}
