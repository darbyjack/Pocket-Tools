import assert from "node:assert/strict";
import test from "node:test";

import {
  createSettingUpdateQueue,
  LIVE_NUMERIC_INPUT_DEBOUNCE_MILLISECONDS,
} from "./setting-update-queue.ts";

test("coalesces rapid changes to one setting before persistence starts", async () => {
  const queue = createSettingUpdateQueue();
  queue.seed({ amount: 1 });
  const writes: number[] = [];
  const renders: number[] = [];

  const first = queue.schedule("amount", 2, {
    persist: async () => void writes.push(2),
    render: async () => void renders.push(2),
  });
  const latest = queue.schedule("amount", 3, {
    persist: async () => void writes.push(3),
    render: async () => void renders.push(3),
  });

  await Promise.all([first, latest, queue.flush()]);
  assert.deepEqual(writes, [3]);
  assert.deepEqual(renders, [3]);
});

test("a newer value prevents stale rendering while preserving serialized writes", async () => {
  const queue = createSettingUpdateQueue();
  queue.seed({ amount: 1 });
  const writes: number[] = [];
  const renders: number[] = [];
  let markPersistStarted: (() => void) | undefined;
  let finishPersist: (() => void) | undefined;
  const started = new Promise<void>((resolve) => {
    markPersistStarted = resolve;
  });
  const blocked = new Promise<void>((resolve) => {
    finishPersist = resolve;
  });

  const first = queue.schedule("amount", 2, {
    persist: async () => {
      writes.push(2);
      markPersistStarted?.();
      await blocked;
    },
    render: async () => void renders.push(2),
  });
  const flushing = queue.flush();
  await started;
  const latest = queue.schedule("amount", 3, {
    persist: async () => void writes.push(3),
    render: async () => void renders.push(3),
  });
  finishPersist?.();

  await Promise.all([first, latest, flushing]);
  assert.deepEqual(writes, [2, 3]);
  assert.deepEqual(renders, [3]);
});

test("does not persist a value already stored and refreshes only changed values", async () => {
  const queue = createSettingUpdateQueue();
  queue.seed({ name: "Pocket Tools", amount: 5 });
  const writes: Array<[string, unknown]> = [];
  const renders: string[] = [];

  await queue.schedule("amount", 5, {
    persist: async () => void writes.push(["amount", 5]),
    render: async () => void renders.push("same"),
  });
  const nameUpdate = queue.schedule("name", "New name", {
    persist: async () => void writes.push(["name", "New name"]),
    render: async () => void renders.push("name"),
  });
  await Promise.all([nameUpdate, queue.flush()]);
  const amountUpdate = queue.schedule("amount", 6, {
    persist: async () => void writes.push(["amount", 6]),
    render: async () => void renders.push("amount"),
  });
  await Promise.all([amountUpdate, queue.flush()]);

  assert.deepEqual(writes, [
    ["name", "New name"],
    ["amount", 6],
  ]);
  assert.deepEqual(renders, ["name", "amount"]);
});

test("debounces spaced input events across the configured delay", async () => {
  const queue = createSettingUpdateQueue(40);
  queue.seed({ text: "" });
  const writes: string[] = [];
  const renders: string[] = [];
  const pause = (milliseconds: number) =>
    new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

  const first = queue.schedule("text", "a", {
    persist: async () => void writes.push("a"),
    render: async () => void renders.push("a"),
  });
  await pause(20);
  const second = queue.schedule("text", "ab", {
    persist: async () => void writes.push("ab"),
    render: async () => void renders.push("ab"),
  });
  await pause(20);
  const latest = queue.schedule("text", "abc", {
    persist: async () => void writes.push("abc"),
    render: async () => void renders.push("abc"),
  });

  await Promise.all([first, second, latest]);
  assert.deepEqual(writes, ["abc"]);
  assert.deepEqual(renders, ["abc"]);
});

test("coalesces rapid numeric keystrokes within the live-input debounce window", async () => {
  const queue = createSettingUpdateQueue();
  queue.seed({ amount: 0 });
  const writes: number[] = [];
  const renders: number[] = [];
  const pending: Promise<void>[] = [];

  for (let value = 1; value <= 8; value += 1) {
    pending.push(
      queue.schedule(
        "amount",
        value,
        {
          persist: async () => void writes.push(value),
          render: async () => void renders.push(value),
        },
        LIVE_NUMERIC_INPUT_DEBOUNCE_MILLISECONDS,
      ),
    );
    await new Promise<void>((resolve) => setTimeout(resolve, 12));
  }

  await Promise.all(pending);
  assert.deepEqual(writes, [8]);
  assert.deepEqual(renders, [8]);
});

test("cancels a pending value when input returns to the persisted value", async () => {
  const queue = createSettingUpdateQueue();
  queue.seed({ amount: 5 });
  const writes: number[] = [];
  const renders: number[] = [];

  const pending = queue.schedule("amount", 6, {
    persist: async () => void writes.push(6),
    render: async () => void renders.push(6),
  });
  const reverted = queue.schedule("amount", 5, {
    persist: async () => void writes.push(5),
    render: async () => void renders.push(5),
  });
  await Promise.all([pending, reverted, queue.flush()]);

  assert.deepEqual(writes, []);
  assert.deepEqual(renders, []);
});

test("a failed write does not poison later setting updates", async () => {
  const queue = createSettingUpdateQueue();
  queue.seed({ amount: 1 });
  const renders: number[] = [];

  const rejectedUpdate = queue.schedule("amount", 2, {
    persist: async () => {
      throw new Error("storage unavailable");
    },
    render: async () => void renders.push(2),
  });
  const rejectedUpdateCheck = assert.rejects(rejectedUpdate, /storage unavailable/u);
  await assert.rejects(queue.flush(), /storage unavailable/u);
  await rejectedUpdateCheck;
  const latestUpdate = queue.schedule("amount", 3, {
    persist: async () => undefined,
    render: async () => void renders.push(3),
  });
  await Promise.all([latestUpdate, queue.flush()]);

  assert.deepEqual(renders, [3]);
});

test("a runtime render failure preserves the persisted value and requests recovery", async () => {
  const queue = createSettingUpdateQueue();
  queue.seed({ amount: 1 });
  let persistedAmount = 1;
  const failedUpdate = queue.schedule("amount", 2, {
    persist: async () => {
      persistedAmount = 2;
    },
    render: async () => {
      throw new Error("runtime unavailable");
    },
  });
  const observedFailure = assert.rejects(failedUpdate, /runtime unavailable/u);

  await assert.rejects(queue.flush(), /runtime unavailable/u);
  await observedFailure;
  assert.equal(persistedAmount, 2);
  assert.equal(await queue.flush(), true);

  queue.acknowledgeRendered();
  assert.equal(await queue.flush(), false);
});

test("flush commits a pending input before an action reads the runtime snapshot", async () => {
  const queue = createSettingUpdateQueue();
  queue.seed({ amount: 1 });
  let persistedAmount = 1;
  const events: string[] = [];

  const update = queue.schedule("amount", 12.5, {
    persist: async () => {
      persistedAmount = 12.5;
      events.push("persist");
    },
    render: async () => {
      events.push("render");
    },
  });
  await queue.flush();
  await update;
  const actionSnapshot = persistedAmount;
  events.push(`action:${actionSnapshot}`);

  assert.equal(actionSnapshot, 12.5);
  assert.deepEqual(events, ["persist", "render", "action:12.5"]);
});

test("keeps recalculation pending when an action supersedes the input render", async () => {
  const queue = createSettingUpdateQueue();
  queue.seed({ amount: 1 });
  let persistedAmount = 1;
  let displayedAmount = 1;

  const update = queue.schedule("amount", 2, {
    persist: async () => {
      persistedAmount = 2;
    },
    render: async () => false,
  });
  const needsRefreshAfterActionFailure = await queue.flush();
  await update;
  assert.equal(needsRefreshAfterActionFailure, true);

  const actionFailed = true;
  if (actionFailed && needsRefreshAfterActionFailure) {
    displayedAmount = persistedAmount;
    queue.acknowledgeRendered();
  }

  assert.equal(displayedAmount, 2);
  assert.equal(await queue.flush(), false);
});
