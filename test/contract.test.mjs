import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { Zellwo, ZellwoHttpError } from "@zellwo/sdk";

const directory = new URL("../contract/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, directory), "utf8"));
const names = read("operations.json");
const spec = read("openapi.json");
const operations = new Map(Object.values(spec.paths).flatMap(Object.values).map((operation) => [operation.operationId, operation]));
const cases = readdirSync(new URL("cases/", directory)).filter((file) => file.endsWith(".json"));
const camelCase = (name) => name.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());

function argumentsFor(fixture, operation) {
  const parameters = operation.parameters ?? [];
  const args = parameters.filter(({ in: location }) => location === "path").map(({ name }) => fixture.pathParams[name]);
  const query = parameters.filter(({ in: location }) => location === "query");
  if (query.length) {
    args.push(Object.fromEntries(query.filter(({ name }) => name in fixture.request.query).map(({ name, schema }) => {
      const value = fixture.request.query[name];
      return [name, schema.type === "integer" ? Number(value) : value];
    })));
  }
  if (operation.requestBody) args.push(fixture.request.body);
  return args;
}

const covered = new Set();
for (const file of cases) {
  const fixture = read(`cases/${file}`);
  const binding = fixture.binding ?? fixture.operationId;
  covered.add(binding);
  test(file, async () => {
    const [resource, method] = names[binding].split(".");
    const requests = [];
    const client = new Zellwo({ workspace: "acme", token: "fixture-token", fetch: async (url, init) => {
      requests.push(new Request(url, init));
      const response = fixture.responses[requests.length - 1];
      if (!response) throw new Error("Too many HTTP attempts");
      return new Response(response.body === undefined ? null : JSON.stringify(response.body), {
        status: response.status, headers: response.headers,
      });
    } });
    const result = client[resource][camelCase(method)](...argumentsFor(fixture, operations.get(fixture.operationId)));
    const expected = fixture.responses.at(-1);
    if (expected.status >= 400) {
      await assert.rejects(result, (error) => {
        assert.ok(error instanceof ZellwoHttpError);
        assert.equal(error.status, expected.status);
        if (typeof expected.body === "object") {
          assert.equal(error.detail, expected.body.detail);
          assert.equal(error.field, expected.body.field);
        }
        return true;
      });
    } else {
      assert.deepEqual(await result, expected.body);
    }
    assert.equal(requests.length, fixture.expect.attempts);
    for (const request of requests) {
      const url = new URL(request.url);
      assert.equal(url.origin, "https://acme.zellwo.com");
      assert.equal(url.pathname, fixture.request.path);
      assert.deepEqual(Object.fromEntries(url.searchParams), fixture.request.query);
      assert.equal(request.method, fixture.request.method);
      assert.equal(request.redirect, "manual");
      assert.equal(request.headers.get("authorization"), "Bearer fixture-token");
      assert.match(request.headers.get("user-agent"), /^zellwo-node\//);
      assert.equal(request.headers.get("accept"), "application/json");
      if ("body" in fixture.request) {
        assert.equal(request.headers.get("content-type"), "application/json");
        assert.deepEqual(await request.json(), fixture.request.body);
      } else {
        assert.equal(request.body, null);
      }
    }
  });
}

test("all Basic operations have fixtures", () => assert.deepEqual(covered, new Set(Object.keys(names))));
