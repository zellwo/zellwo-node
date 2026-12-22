import assert from "node:assert/strict";
import test from "node:test";
import { Zellwo, ZellwoConfigError, ZellwoResponseError } from "@zellwo/sdk";

test("uses a display number directly without a lookup and refuses unsafe numbers", async () => {
  const requests = [];
  const client = new Zellwo({ workspace: "acme", token: "token", fetch: async (url, init) => {
    requests.push([init.method, url.pathname, init.body && JSON.parse(init.body).conversation_id]);
    return Response.json({});
  } });
  await client.conversations.get(3363);
  await client.conversations.update({ conversation_id: 3363, status: "Open" });
  await client.messages.send({ conversation_id: 3363, internal: true, body: "Checked" });
  for (const id of [-1, 0, 0.1, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(client.conversations.get(id), RangeError);
    await assert.rejects(client.messages.send({ conversation_id: id, body: "Hello" }), RangeError);
  }
  assert.deepEqual(requests, [
    ["GET", "/api/v1/conversations/3363", undefined],
    ["PUT", "/api/v1/conversations", 3363],
    ["POST", "/api/v1/messages", 3363],
  ]);
});

test("isolates concurrent clients and encodes a literal plus", async () => {
  const requests = [];
  const fetch = async (url, init) => {
    requests.push(new Request(url, init));
    return Response.json({ external_id: "shop-42", extra: true });
  };
  const clients = [
    new Zellwo({ workspace: "Acme", token: "one", fetch }),
    new Zellwo({ workspace: "https://other.example.com:8443/", token: "two", fetch }),
  ];
  const contacts = await Promise.all(clients.map((client) => client.contacts.get({ email: "alex+shop@example.com" })));
  assert.deepEqual(requests.map((request) => new URL(request.url).origin), ["https://acme.zellwo.com", "https://other.example.com:8443"]);
  assert.deepEqual(requests.map((request) => request.headers.get("authorization")), ["Bearer one", "Bearer two"]);
  assert.ok(requests.every((request) => request.url.includes("alex%2Bshop")));
  assert.ok(contacts.every((contact) => contact.extra));
  for (const workspace of ["http://acme.example.com", "https://u@acme.example.com", "https://acme.example.com/path", "https://acme.example.com?", "https://acme.example.com#"]) {
    assert.throws(() => new Zellwo({ workspace, token: "one", fetch }), ZellwoConfigError);
  }
});

test("retries reads up to the configured budget and preserves non-JSON status", async () => {
  for (const maxRetries of [0, 2]) {
    let calls = 0;
    const client = new Zellwo({ workspace: "acme", token: "token", maxRetries, fetch: async () => {
      calls++;
      return new Response("intermediary text", { status: 503, headers: { "Retry-After": "0" } });
    } });
    await assert.rejects(client.products.get({ sku: "example" }), {
      name: "ZellwoHttpError", status: 503, detail: "Zellwo returned HTTP 503",
    });
    assert.equal(calls, 1 + maxRetries);
  }
});

test("honors Retry-After and caller cancellation during backoff", async () => {
  let calls = 0;
  const controller = new AbortController();
  const client = new Zellwo({ workspace: "acme", token: "token", fetch: async () => {
    calls++;
    setImmediate(() => controller.abort());
    return new Response(null, { status: 429, headers: { "Retry-After": "1" } });
  } });
  await assert.rejects(client.conversations.list(undefined, { signal: controller.signal }), {
    name: "ZellwoTransportError", kind: "cancelled",
  });
  assert.equal(calls, 1);
});

test("an ambiguous message timeout makes one attempt", async () => {
  let calls = 0;
  const client = new Zellwo({ workspace: "acme", token: "token", timeoutMs: 5, fetch: async (_url, { signal }) => {
    calls++;
    return new Promise((_, reject) => {
      const timer = setTimeout(() => reject(new Error("mock timeout")), 1000);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(signal.reason);
      }, { once: true });
    });
  } });
  await assert.rejects(client.messages.send({ contact: { external_id: "shop-42" }, body: "Hello" }), {
    name: "ZellwoTransportError", kind: "timeout",
  });
  assert.equal(calls, 1);
});

test("invalid success payloads fail and oversized batches stay local", async () => {
  let calls = 0;
  const client = new Zellwo({ workspace: "acme", token: "token", fetch: async () => {
    calls++;
    return new Response("broken json", { status: 200 });
  } });
  await assert.rejects(client.conversations.list(), ZellwoResponseError);
  await assert.rejects(client.events.logBatch([]), RangeError);
  await assert.rejects(client.events.logBatch(Array.from({ length: 101 }, () => ({ event: "pageview" }))), RangeError);
  assert.equal(calls, 1);
});

test("request accepts any success and any JSON", async () => {
  const requests = [];
  let reply;
  const client = new Zellwo({ workspace: "acme", token: "token", fetch: async (url, init) => {
    requests.push([init.method, url.href, init.headers.get("authorization"), init.body]);
    return reply;
  } });
  for (const [response, expected] of [
    [Response.json({ id: 1 }), { id: 1 }],
    [Response.json([{ id: 1 }], { status: 202 }), [{ id: 1 }]],
    [new Response(null, { status: 204 }), null],
    [new Response("", { status: 200 }), null],
  ]) {
    reply = response;
    const query = { q: "a+b", tag: ["x", "y"], open: true, skip: null };
    assert.deepEqual(await client.request("GET", "/api/v1/contacts", { query }), expected);
    assert.deepEqual(requests.pop(), ["GET", "https://acme.zellwo.com/api/v1/contacts?q=a%2Bb&tag=x&tag=y&open=true", "Bearer token", undefined]);
  }
  reply = new Response("oops");
  await assert.rejects(client.request("GET", "/api/v1/contacts"), ZellwoResponseError);
});

test("request sends a write once, keeps the refusal and applies its own timeout", async () => {
  const sent = [];
  const refusing = new Zellwo({ workspace: "acme", token: "token", fetch: async (_url, init) => {
    sent.push(init.body);
    return Response.json({ detail: "Refused", field: "email" }, { status: 503 });
  } });
  await assert.rejects(refusing.request("POST", "/api/v1/contacts", { body: { id: 1 } }), { name: "ZellwoHttpError", status: 503, detail: "Refused", field: "email" });
  assert.deepEqual(sent, ['{"id":1}']);
  // The client allows 5 ms; the reply takes 40 ms, so only the longer per-call timeout lets it through.
  const slow = new Zellwo({ workspace: "acme", token: "token", timeoutMs: 5, maxRetries: 0, fetch: (_url, { signal }) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(Response.json([])), 40);
    signal.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
  }) });
  await assert.rejects(slow.request("GET", "/api/v1/contacts"), { name: "ZellwoTransportError", kind: "timeout" });
  assert.deepEqual(await slow.request("GET", "/api/v1/contacts", { timeoutMs: 5000 }), []);
});

test("request refuses a path outside the workspace API before sending", async () => {
  const client = new Zellwo({ workspace: "acme", token: "token", fetch: async () => assert.fail("unexpected request") });
  for (const path of ["https://other.example.com/api/x", "//other.example.com/api/x", "/other", "/api", "/api/../admin", "/api/v1/..", "/api/%2e%2E/admin", "/api/v1/.%2e%2fadmin", "/api/x%5c..%5cadmin", "/api/x\\..\\admin", "/api/x?a=1", "/api/x#a", "/api/x y", "/api/x%2", "/api/x\n"]) {
    await assert.rejects(client.request("GET", path), TypeError, path);
  }
  await assert.rejects(client.request("GET", "/api/v1/contacts", { body: {} }), TypeError);
});
