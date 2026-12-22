<p align="center">
  <a href="https://www.zellwo.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/zellwo-dark.svg">
      <img src=".github/zellwo.svg" width="133" alt="Zellwo">
    </picture>
  </a>
</p>

<h1 align="center">TypeScript SDK for Node.js</h1>

<p align="center">Manage contacts, conversations, articles and newsletters with the Zellwo Basic API.</p>
<p align="center">
  <a href="https://github.com/zellwo/zellwo-node/releases/tag/v0.3.0">v0.3.0</a> · Node.js 22+ · <a href="LICENSE">MIT</a>
</p>
<p align="center">
  <a href="https://www.zellwo.com/docs/sdk/">SDK guide</a> ·
  <a href="https://www.zellwo.com/docs/api/">API reference</a> ·
  <a href="examples/">Examples</a> ·
  <a href="https://github.com/zellwo/zellwo-node/releases">Changelog</a>
</p>

## What is Zellwo?

**TL;DR:** Zellwo runs support, sales and marketing for online shops in one place, on one customer profile.

- **Support:** an AI agent answers on chat, email and SMS from your catalogue, orders and help articles, and hands over to your team when it should.
- **Marketing:** segments, campaigns and newsletters to the right contacts, with ad audiences kept in sync.
- **CRM and analytics:** every conversation, order and visit lands on one contact, with traffic, conversions and revenue on top.
- **Connected:** shop apps, this SDK for your own backend, and MCP for assistants such as Claude and ChatGPT.

[See Zellwo](https://www.zellwo.com/)

## Installation

SDK 0.3.0 supports Zellwo Basic API 1.3.0 with 40 methods across 10 resources. Use a single request to save a signup, record a support form with a private note, publish an article or schedule a newsletter.

The typed methods call the Basic API. Each method sends one workspace request. Zellwo applies the same permissions, consent and delivery rules as the workspace UI. For a call without a typed method see [Any other API path](#any-other-api-path).

This ESM package targets Node.js 22+. It ships TypeScript declarations and uses Node's built-in fetch.

Install [`@zellwo/sdk`](https://www.npmjs.com/package/@zellwo/sdk) from npm in your application.

```sh
npm install @zellwo/sdk
```

To build from source run `npm ci`, `npm run build` and `npm test`.

## Quickstart

```ts
import { Zellwo } from "@zellwo/sdk";

const token = process.env.ZELLWO_TOKEN;
if (!token) throw new Error("Set ZELLWO_TOKEN");
const client = new Zellwo({ workspace: "acme", token });
const contact = await client.contacts.upsert({
  external_id: "shop-42",
  email: "alex@example.com",
  email_verified: false,
});
```

Use a workspace slug or an HTTPS origin such as `https://acme.zellwo.com`. Keep the token on the server and create a new client when you rotate it. Events require workspace event ingestion to be configured with an active widget key. Pass verification flags explicitly for unproven contact identifiers.

## Features

| Resource | Methods |
| --- | --- |
| `contacts` | `get`, `search`, `upsert`, `delete`, `addToList`, `removeFromList` |
| `companies` | `get`, `search`, `upsert`, `delete` |
| `conversations` | `list`, `get`, `record`, `update`, `reply`, `setStatus` |
| `messages` | `send` |
| `products` | `get`, `search`, `upsert`, `delete` |
| `events` | `list`, `log`, `logBatch` |
| `tasks` | `get`, `list`, `upsert`, `delete` |
| `articles` | `get`, `search`, `upsert`, `delete` |
| `campaigns` | `get`, `list`, `upsert`, `send` |
| `audiences` | `get`, `list`, `upsert`, `delete` |

## One-call workflows

Record a customer message and a private note together. Only the incoming customer message can trigger automatic replies.

```ts
const form = await client.conversations.record({
  contact: { external_id: "shop-42" },
  external_reference: "order-93",
  idempotency_key: "form-981",
  internal_note: "Customer chose Friday in My Orders.",
  message: { body: "Please collect on Friday.", channel: "chat" },
});
```

For a later reply or private note, use the display number (`3363` or `"3363"`) or the UUID. Send long identifiers as strings to preserve precision.

```ts
await client.messages.send({
  conversation_id: form.conversation.number,
  body: "Address checked with the warehouse.",
  internal: true,
});
```

Save one language at a time. To add a translation, send the same external ID with a different language and the translated title and content. Publishing makes all saved languages public.

```ts
const article = await client.articles.upsert({
  external_id: "collection",
  title: "Change a collection",
  content: "Choose a new date in My Orders.",
  language: "en",
  published: false,
});
```

Default integration tokens lack Tasks, Marketing and Knowledge grants. Use a token with the required permissions. In Marketing, `campaigns.upsert` saves a draft or pauses a newsletter with `paused: true`. Use `campaigns.send` with its name to send now or include a future `send_at` to schedule delivery. Check campaign status by name after a timeout. Never retry a launch automatically.

## Requests and errors

Each method accepts an optional final `{ signal }` argument. Pass `undefined` for an omitted optional query before the request options. A paged response includes `items` and `count`. Pass `limit` and `offset` explicitly, advance the offset by the received item count and stop on an empty page.

Wire fields use snake_case. JSON writes preserve explicit null, false, zero, empty arrays and event extras. Use strings for precise decimal prices and milliseconds for event timestamps. A batch accepts 1–100 events. Contact and product deletes can permanently remove records. Messages and external conversation replies can send to customers. Events and list mutations can trigger automation.

GET retries up to twice for transport interruptions, 429, 500, 502, 503 and 504. Set `maxRetries: 0` to disable the retries. Backoff honors Retry-After within the configured timeout window. The default `timeoutMs` is 10,000 per attempt. Pass a signal with an absolute deadline to bound the complete call. Writes make one attempt. To replay a keyed contact send or conversation record, keep the same body and key. Use a fresh key for a new action. Replies and notes sent by conversation ID lack replay keys. Check the thread before repeating them.

`ZellwoHttpError` exposes `status`, `detail` and optional `field`. Inspect the status for 409 conflicts, 422 validation failures and 429 limits. Check `sent` and `reason` on successful message results. `ZellwoTransportError.kind` distinguishes a network failure, timeout and cancellation. `ZellwoConfigError` identifies invalid client settings and `ZellwoResponseError` identifies invalid success bodies.

The mock examples use no live credentials or network. Run `node examples/quickstart.mjs` after building. Run `node --experimental-strip-types examples/workflows.mts` on Node 22 to try company and product sync, a keyed send, a form with a private note, an article draft, pagination and HTTP error handling.

## Any other API path

`client.request` calls any API path the token may use, over the same connection, token and error types as the typed methods.

```ts
const page = await client.request("GET", "/api/v1/contacts", { query: { q: "alex", limit: 20 }, timeoutMs: 30_000 });
```

Paths and answers called this way are not covered by SDK versioning. See the [API reference](https://www.zellwo.com/docs/api/). The path starts with `/api/` and carries no host, query, fragment or `..` segment. Percent-encode its values. The answer is `unknown`: decoded JSON of any type, or null when it is empty. `timeoutMs` replaces the client's for this call. Only GET is ever retried.

See the [Basic API reference](https://www.zellwo.com/docs/api/) for authentication and field definitions. This SDK is available under the [MIT license](LICENSE).

---

<p align="center"><strong>Zellwo SDKs on GitHub</strong></p>
<p align="center">
  <a href="https://github.com/zellwo/zellwo-python"><img alt="" src=".github/sdk/python.svg" width="20" height="20" align="absmiddle">&nbsp;Python</a>
  <a href="https://github.com/zellwo/zellwo-node"><img alt="" src=".github/sdk/typescript.svg" width="20" height="20" align="absmiddle">&nbsp;TypeScript</a>
  <a href="https://github.com/zellwo/zellwo-php"><img alt="" src=".github/sdk/php.svg" width="20" height="20" align="absmiddle">&nbsp;PHP</a>
  <a href="https://github.com/zellwo/zellwo-go"><img alt="" src=".github/sdk/go.svg" width="20" height="20" align="absmiddle">&nbsp;Go</a>
  <a href="https://github.com/zellwo/zellwo-dotnet"><img alt="" src=".github/sdk/csharp.svg" width="20" height="20" align="absmiddle">&nbsp;C#</a>
</p>
