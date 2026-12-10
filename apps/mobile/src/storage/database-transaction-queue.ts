export interface DatabaseTransactionClient {
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

let transactionTail: Promise<void> = Promise.resolve();

export function withSerializedTransaction(
  database: DatabaseTransactionClient,
  task: () => Promise<void>,
): Promise<void> {
  const transaction = transactionTail
    .catch(() => undefined)
    .then(() => {
      return database.withTransactionAsync(task);
    });
  transactionTail = transaction.then(
    () => undefined,
    () => undefined,
  );
  return transaction;
}
