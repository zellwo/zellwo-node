# Zellwo SDK for Node.js

This ESM package targets Node.js 22+ and covers the 18 operations in the Zellwo Basic API v1.1.1. It ships TypeScript declarations and uses Node's built-in fetch.

Install the release in your application.

```sh
npm install https://github.com/zellwo/zellwo-node/releases/download/v0.1.0/zellwo-sdk-0.1.0.tgz
```

To build from source run `npm ci`, `npm run build` and `npm test`.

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

## Operations

| Resource | Methods |
| --- | --- |
| `contacts` | `get(query)`, `upsert(body)`, `delete(query)`, `addToList(listId, body)`, `removeFromList(listId, query)` |
| `companies` | `get(query)`, `upsert(body)` |
| `products` | `get(query)`, `upsert(body)`, `delete(query)` |
| `conversations` | `list(query)`, `get(conversationId)`, `record(body)`, `reply(conversationId, body)`, `setStatus(conversationId, body)` |
| `messages` | `send(body)` |
| `events` | `log(body)`, `logBatch(events)` |

Each method accepts an optional final `{ signal }` argument. Pass `undefined` for an omitted optional query before the request options. A conversation page includes `items` and `count`. Pass `limit` and `offset` explicitly, advance the offset by the received item count and stop on an empty page.

Wire fields use snake_case. JSON writes preserve explicit null, false, zero, empty arrays and event extras. Use strings for precise decimal prices and milliseconds for event timestamps. A batch accepts 1–100 events. Contact and product deletes can permanently remove records. Messages and external conversation replies can send to customers. Events and list mutations can trigger automation.

GET retries up to twice for transport interruptions, 429, 500, 502, 503 and 504. Set `maxRetries: 0` to disable the retries. Backoff honors Retry-After within the configured timeout window. The default `timeoutMs` is 10,000 per attempt. Pass a signal with an absolute deadline to bound the complete call. Writes make one attempt. To deliberately replay a keyed message or conversation record, keep the same body and key. Each new action needs its own key.

`ZellwoHttpError` exposes `status`, `detail` and optional `field`. Inspect the status for 409 conflicts, 422 validation failures and 429 limits. Check `sent` and `reason` on successful message results. `ZellwoTransportError.kind` distinguishes a network failure, timeout and cancellation. `ZellwoConfigError` identifies invalid client settings and `ZellwoResponseError` identifies invalid success bodies.

The mock examples use no live credentials or network. Run `node examples/quickstart.mjs` after building. Run `node --experimental-strip-types examples/workflows.mts` on Node 22 to try company and product sync, a keyed send, an internal note, pagination, and 409 and 422 handling.

See the [Basic API reference](https://www.zellwo.com/docs/api/) for authentication and field definitions. This SDK is available under the [MIT license](LICENSE).
