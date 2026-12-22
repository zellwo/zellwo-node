import { createResources } from "./generated.js";
import { createRequest, requireApiPath } from "./transport.js";
import type { ApiRequestOptions, Request, ZellwoOptions } from "./transport.js";

export type * from "./generated.js";
export type { ApiRequestOptions, RequestOptions, ZellwoOptions } from "./transport.js";
export { ZellwoConfigError, ZellwoHttpError, ZellwoTransportError, ZellwoResponseError } from "./transport.js";

type Resources = ReturnType<typeof createResources>;

/** A server-side client bound to one Zellwo workspace. */
export class Zellwo {
  readonly audiences: Resources["audiences"];
  readonly articles: Resources["articles"];
  readonly tasks: Resources["tasks"];
  readonly campaigns: Resources["campaigns"];
  readonly companies: Resources["companies"];
  readonly contacts: Resources["contacts"];
  readonly conversations: Resources["conversations"];
  readonly events: Resources["events"];
  readonly messages: Resources["messages"];
  readonly products: Resources["products"];

  readonly #send: Request;

  constructor(options: ZellwoOptions) {
    this.#send = createRequest(options);
    const { audiences, campaigns, companies, contacts, conversations, events, articles, messages, products, tasks } = createResources(this.#send);
    this.audiences = audiences;
    this.articles = articles;
    this.tasks = tasks;
    this.campaigns = campaigns;
    this.companies = companies;
    this.contacts = contacts;
    this.conversations = conversations;
    this.events = events;
    this.messages = messages;
    this.products = products;
  }

  /**
   * Call any API path the token may use and return its decoded JSON, or null for an empty answer.
   * Paths and answers are not covered by SDK versioning.
   */
  async request(method: string, path: string, options: ApiRequestOptions = {}): Promise<unknown> {
    const { query, body, timeoutMs, signal } = options;
    if (method === "GET" && body !== undefined) throw new TypeError("A GET request takes no body");
    return this.#send(requireApiPath(path), method, { query, body, timeoutMs, options: { signal } });
  }
}
