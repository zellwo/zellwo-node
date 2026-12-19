import { Zellwo, ZellwoHttpError } from "@zellwo/sdk";
import type { CompanyIn, ProductUpsertIn, RequestOptions } from "@zellwo/sdk";

const conversation = { id: "3924d3ab-1111-4000-ab12-000000000001" };
const mockFetch: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  const body = init?.body == null ? null : JSON.parse(String(init.body));
  if (url.pathname.endsWith("/companies") || url.pathname.endsWith("/products")) return Response.json(body);
  if (url.pathname.endsWith("/messages")) {
    if (body.idempotency_key === "order-93:conflict") return Response.json({ detail: "Key already used" }, { status: 409 });
    if (body.idempotency_key === "order-93:invalid") return Response.json({ detail: "Invalid email", field: "contact.email" }, { status: 422 });
    return Response.json({ conversation_id: conversation.id, sent: true, reason: null }, { status: 201 });
  }
  if (init?.method === "POST") return Response.json({ conversation, created: true });
  return Response.json({ items: [conversation], count: 1 });
};

const client = new Zellwo({ workspace: "acme", token: "fixture-token", fetch: mockFetch });
const company: CompanyIn = { external_id: "company-42", name: "Example Shop" };
const product: ProductUpsertIn = { sku: "SKU-42", title: "Canvas bag", price: "19.95", currency: "USD" };
await client.companies.upsert(company);
await client.products.upsert(product);

const contact = { external_id: "shop-42" };
// A live send can deliver a message. Reuse a key only for replay of the same action and body.
const sent = await client.messages.send({
  contact, subject: "Pickup", body: "Order 93 is ready.", channel: "email", idempotency_key: "order-93:ready",
});
console.log("Sent:", sent.sent);

await client.conversations.record({
  contact,
  idempotency_key: "order-93:note",
  message: { body: "Customer requested a pickup reminder.", internal: true },
});

const options: RequestOptions = { signal: AbortSignal.timeout(2_000) };
const page = await client.conversations.list({ external_id: "shop-42", limit: 10, offset: 0 }, options);
console.log("Conversations:", page.items.length, "of", page.count);

for (const idempotency_key of ["order-93:conflict", "order-93:invalid"]) {
  try {
    await client.messages.send({ contact, subject: "Pickup", body: "Order 93 is ready.", idempotency_key });
  } catch (error) {
    if (error instanceof ZellwoHttpError && error.status === 409) {
      console.log("The idempotency key is already associated with a different request.");
    } else if (error instanceof ZellwoHttpError && error.status === 422) {
      console.log("Invalid field:", error.field);
    } else {
      throw error;
    }
  }
}
