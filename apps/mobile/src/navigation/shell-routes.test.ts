import assert from "node:assert/strict";
import test from "node:test";

import { routeAfterSystemBack } from "./shell-routes.ts";

test("system Back returns shell subroutes to their documented parent", () => {
  assert.deepEqual(routeAfterSystemBack({ name: "settings" }), { name: "library" });
  assert.deepEqual(routeAfterSystemBack({ name: "notifications" }), { name: "settings" });
  assert.deepEqual(routeAfterSystemBack({ name: "toolNotifications", appId: "tip" }), {
    name: "manage",
    appId: "tip",
  });
});

test("system Back returns an editor to its owning screen", () => {
  assert.deepEqual(routeAfterSystemBack({ name: "editor", mode: "create", appId: null }), {
    name: "library",
  });
  assert.deepEqual(routeAfterSystemBack({ name: "editor", mode: "edit", appId: "tip" }), {
    name: "manage",
    appId: "tip",
  });
});

test("root Back exits the app rather than creating a shell route", () => {
  assert.equal(routeAfterSystemBack({ name: "library" }), null);
});
