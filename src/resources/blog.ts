import type { ShopG41Client } from "../client"
import type {
  ListBlogResponse,
  GetBlogResponse,
  ListCommentsResponse,
  PostComment,
} from "../types"

export class BlogResource {
  constructor(private client: ShopG41Client) {}

  async list(): Promise<ListBlogResponse> {
    return this.client.request("/api/blog/posts")
  }

  async get(slug: string): Promise<GetBlogResponse> {
    return this.client.request(`/api/blog/posts/${slug}`)
  }

  async comments(slug: string): Promise<ListCommentsResponse> {
    return this.client.request(`/api/blog/posts/${slug}/comments`)
  }

  async createComment(slug: string, input: { body: string }): Promise<{ comment: PostComment }> {
    return this.client.request(`/api/blog/posts/${slug}/comments`, {
      method: "POST",
      body: JSON.stringify(input),
    })
  }
}
