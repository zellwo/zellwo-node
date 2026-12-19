import { createResources } from "./generated.js";
import { createRequest } from "./transport.js";
import type { ZellwoOptions } from "./transport.js";

export type * from "./generated.js";
export type { RequestOptions, ZellwoOptions } from "./transport.js";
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

  constructor(options: ZellwoOptions) {
    const { audiences, campaigns, companies, contacts, conversations, events, articles, messages, products, tasks } = createResources(createRequest(options));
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
}
