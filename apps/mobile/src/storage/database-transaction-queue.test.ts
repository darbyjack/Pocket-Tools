import assert from "node:assert/strict";
import test from "node:test";

import {
  withSerializedTransaction,
  type DatabaseTransactionClient,
} from "./database-transaction-queue.ts";

test("serializes overlapping SQLite transaction requests", async () => {
  let activeTransactions = 0;
  let maximumActiveTransactions = 0;
  const database: DatabaseTransactionClient = {
    async withTransactionAsync(task) {
      if (activeTransactions > 0) {
        throw new Error("cannot start a transaction within a transaction");
      }
      activeTransactions += 1;
      maximumActiveTransactions = Math.max(maximumActiveTransactions, activeTransactions);
      try {
        await task();
      } finally {
        activeTransactions -= 1;
      }
    },
  };

  await Promise.all([
    withSerializedTransaction(database, () => new Promise((resolve) => setTimeout(resolve, 5))),
    withSerializedTransaction(database, () => new Promise((resolve) => setTimeout(resolve, 5))),
  ]);

  assert.equal(maximumActiveTransactions, 1);
});

test("a failed transaction does not block later transactions", async () => {
  let fail = true;
  const database: DatabaseTransactionClient = {
    async withTransactionAsync(task) {
      if (fail) {
        fail = false;
        throw new Error("transaction failed");
      }
      await task();
    },
  };

  await assert.rejects(
    withSerializedTransaction(database, async () => {}),
    /transaction failed/,
  );
  await withSerializedTransaction(database, async () => {});
});
