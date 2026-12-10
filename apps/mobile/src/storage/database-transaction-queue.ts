export interface DatabaseTransactionClient {
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}

let transactionTail: Promise<void> = Promise.resolve();

export function runSerializedWrite<T>(operation: () => Promise<T>): Promise<T> {
  const write = transactionTail.catch(() => undefined).then(operation);
  transactionTail = write.then(
    () => undefined,
    () => undefined,
  );
  return write;
}

export function withSerializedTransaction(
  database: DatabaseTransactionClient,
  task: () => Promise<void>,
): Promise<void> {
  return runSerializedWrite(() => database.withTransactionAsync(task));
}
