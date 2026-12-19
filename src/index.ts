import { createResources } from "./generated.js";
import { createRequest } from "./transport.js";
import type { ZellwoOptions } from "./transport.js";

export type * from "./generated.js";
export type { RequestOptions, ZellwoOptions } from "./transport.js";
export { ZellwoConfigError, ZellwoHttpError, ZellwoTransportError, ZellwoResponseError } from "./transport.js";

type Resources = ReturnType<typeof createResources>;

/** A server-side client bound to one Zellwo workspace. */
export class Zellwo {
  readonly companies: Resources["companies"];
  readonly contacts: Resources["contacts"];
  readonly conversations: Resources["conversations"];
  readonly events: Resources["events"];
  readonly messages: Resources["messages"];
  readonly products: Resources["products"];

  constructor(options: ZellwoOptions) {
    const { companies, contacts, conversations, events, messages, products } = createResources(createRequest(options));
    this.companies = companies;
    this.contacts = contacts;
    this.conversations = conversations;
    this.events = events;
    this.messages = messages;
    this.products = products;
  }
}
