import assert from "node:assert/strict";
import test from "node:test";

import {
  removeToolConfirmation,
  rollbackToolConfirmation,
} from "../ui/confirmation-dialog-actions.ts";

test("remove confirmation keeps cancellation and both saved-data choices", () => {
  const selected: string[] = [];
  const confirmation = removeToolConfirmation(
    "Generic Inputs",
    () => selected.push("keep-data"),
    () => selected.push("remove-data"),
  );

  assert.equal(confirmation.title, "Remove Generic Inputs?");
  assert.equal(confirmation.message, "Keep its saved data for a later reinstall?");
  assert.deepEqual(
    confirmation.actions.map(({ label, intent }) => [label, intent]),
    [
      ["Cancel", "cancel"],
      ["Keep data", "primary"],
      ["Remove data too", "destructive"],
    ],
  );

  confirmation.actions[0]!.onPress();
  assert.deepEqual(selected, []);
  confirmation.actions[1]!.onPress();
  confirmation.actions[2]!.onPress();
  assert.deepEqual(selected, ["keep-data", "remove-data"]);
});

test("rollback confirmation retains a neutral cancel path and invokes rollback only on choice", () => {
  let rollbackCount = 0;
  const confirmation = rollbackToolConfirmation("Generic Inputs", () => rollbackCount++);

  assert.equal(confirmation.title, "Roll back Generic Inputs?");
  assert.equal(confirmation.message, "This restores the previous script version.");
  assert.deepEqual(
    confirmation.actions.map(({ label, intent }) => [label, intent]),
    [
      ["Cancel", "cancel"],
      ["Roll back", "primary"],
    ],
  );

  confirmation.actions[0]!.onPress();
  assert.equal(rollbackCount, 0);
  confirmation.actions[1]!.onPress();
  assert.equal(rollbackCount, 1);
});
