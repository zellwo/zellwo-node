<p align="center">
  <a href="https://www.zellwo.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/zellwo-dark.svg">
      <img src=".github/zellwo.svg" width="133" alt="Zellwo">
    </picture>
  </a>
</p>

<h1 align="center">TypeScript SDK for Node.js</h1>

<p align="center">Sync contacts, log events and manage conversations with the Zellwo Basic API.</p>
<p align="center">
  <a href="https://github.com/zellwo/zellwo-node/releases/tag/v0.1.0">v0.1.0</a> · Node.js 22+ · <a href="LICENSE">MIT</a>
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

This ESM package targets Node.js 22+ and covers the 18 operations in the Zellwo Basic API v1.1.1. It ships TypeScript declarations and uses Node's built-in fetch.

Install [`@zellwo/sdk`](https://www.npmjs.com/package/@zellwo/sdk) from npm in your application.

```sh
npm install @zellwo/sdk
```

To build from source run `npm ci`, `npm run build` and `npm test`.

## Quickstart

Replace `acme` with your workspace and set `ZELLWO_TOKEN` on your server. This example creates or updates a contact.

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

## Features

All 18 Basic API operations are available in v0.1.0. Use the [JavaScript widget](https://www.zellwo.com/docs/js/) for browser chat and tracking.

| Basic API methods |
| --- |
| **Find, create, update or delete a contact.**<br>`contacts.get` `contacts.upsert` `contacts.delete` |
| **Add a contact to a list or remove them.**<br>`contacts.addToList` `contacts.removeFromList` |
| **Look up a company or sync its details.**<br>`companies.get` `companies.upsert` |
| **Read, sync or remove catalogue items.**<br>`products.get` `products.upsert` `products.delete` |
| **List conversations, read a thread or record a new conversation.**<br>`conversations.list` `conversations.get` `conversations.record` |
| **Reply to a thread or change its status.**<br>`conversations.reply` `conversations.setStatus` |
| **Send an email or SMS.**<br>`messages.send` |
| **Log one event or a batch of up to 100.**<br>`events.log` `events.logBatch` |

## Working with the client

Use a workspace slug or an HTTPS origin such as `https://acme.zellwo.com`. Keep the token on the server and create a new client when you rotate it. Events require workspace event ingestion to be configured with an active widget key. Pass verification flags explicitly for unproven contact identifiers.

Each method accepts an optional final `{ signal }` argument. Pass `undefined` for an omitted optional query before the request options. A conversation page includes `items` and `count`. Pass `limit` and `offset` explicitly, advance the offset by the received item count and stop on an empty page.

Wire fields use snake_case. JSON writes preserve explicit null, false, zero, empty arrays and event extras. Use strings for precise decimal prices and milliseconds for event timestamps. A batch accepts 1–100 events. Contact and product deletes can permanently remove records. Messages and external conversation replies can send to customers. Events and list mutations can trigger automation.

GET retries up to twice for transport interruptions, 429, 500, 502, 503 and 504. Set `maxRetries: 0` to disable the retries. Backoff honors Retry-After within the configured timeout window. The default `timeoutMs` is 10,000 per attempt. Pass a signal with an absolute deadline to bound the complete call. Writes make one attempt. To deliberately replay a keyed message or conversation record, keep the same body and key. Each new action needs its own key.

`ZellwoHttpError` exposes `status`, `detail` and optional `field`. Inspect the status for 409 conflicts, 422 validation failures and 429 limits. Check `sent` and `reason` on successful message results. `ZellwoTransportError.kind` distinguishes a network failure, timeout and cancellation. `ZellwoConfigError` identifies invalid client settings and `ZellwoResponseError` identifies invalid success bodies.

The mock examples use no live credentials or network. Run `node examples/quickstart.mjs` after building. Run `node --experimental-strip-types examples/workflows.mts` on Node 22 to try company and product sync, a keyed send, an internal note, pagination, and 409 and 422 handling.

## License

[MIT](LICENSE) © Zellwo.

---

<p align="center"><strong>Zellwo SDKs on GitHub</strong></p>
<p align="center">
  <a href="https://github.com/zellwo/zellwo-python"><img alt="" src=".github/sdk/python.svg" width="20" height="20" align="absmiddle">&nbsp;Python</a>
  <a href="https://github.com/zellwo/zellwo-node"><img alt="" src=".github/sdk/typescript.svg" width="20" height="20" align="absmiddle">&nbsp;TypeScript</a>
  <a href="https://github.com/zellwo/zellwo-php"><img alt="" src=".github/sdk/php.svg" width="20" height="20" align="absmiddle">&nbsp;PHP</a>
  <a href="https://github.com/zellwo/zellwo-go"><img alt="" src=".github/sdk/go.svg" width="20" height="20" align="absmiddle">&nbsp;Go</a>
  <a href="https://github.com/zellwo/zellwo-dotnet"><img alt="" src=".github/sdk/csharp.svg" width="20" height="20" align="absmiddle">&nbsp;C#</a>
</p>
