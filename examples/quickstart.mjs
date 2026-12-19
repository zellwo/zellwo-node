import assert from "node:assert/strict";
import { Zellwo } from "@zellwo/sdk";

const client = new Zellwo({
  workspace: "acme",
  token: "fixture-token",
  fetch: async (url, init) => {
    const body = JSON.parse(init.body);
    if (url.pathname === "/api/v1/contacts" && init.method === "PUT") {
      assert.deepEqual(body, { external_id: "shop-42", email: "alex@example.com", email_verified: false });
      return Response.json({ external_id: "shop-42" }, { status: 201 });
    }
    assert.equal(url.pathname, "/api/v1/events");
    assert.equal(body.external_id, "shop-42");
    return new Response(null, { status: 204 });
  },
});

const contact = await client.contacts.upsert({
  external_id: "shop-42",
  email: "alex@example.com",
  email_verified: false,
});
// A live event can trigger automation.
await client.events.log({ event: "pageview", external_id: contact.external_id, timestamp: Date.now() });
// Report a purchase only after the backend confirms payment.
await client.events.log({ event: "purchase", external_id: contact.external_id, order_id: "order-93", amount: 49.95, currency: "EUR" });
console.log(contact.external_id);
