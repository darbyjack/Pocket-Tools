import type { SerializableValue } from "../model.ts";

const DEFAULT_DEBOUNCE_MILLISECONDS = 350;
export const LIVE_NUMERIC_INPUT_DEBOUNCE_MILLISECONDS = 60;

export interface SettingUpdateQueueActions {
  readonly persist: () => Promise<void>;
  readonly render: (isLatest: () => boolean) => Promise<boolean | void>;
}

export interface SettingChangeOptions {
  readonly debounce?: boolean;
  readonly debounceMilliseconds?: number;
}

interface Deferred {
  readonly promise: Promise<void>;
  readonly reject: (cause: unknown) => void;
  readonly resolve: () => void;
}

interface PendingSettingUpdate {
  readonly actions: SettingUpdateQueueActions;
  readonly name: string;
  readonly sequence: number;
  readonly signature: string;
  readonly waiters: Deferred[];
  promise: Promise<void>;
  started: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}

export interface SettingUpdateQueue {
  readonly acknowledgeRendered: () => void;
  readonly flush: () => Promise<boolean>;
  readonly isNoop: (name: string, value: SerializableValue) => boolean;
  readonly schedule: (
    name: string,
    value: SerializableValue,
    actions: SettingUpdateQueueActions,
    debounceMilliseconds?: number,
  ) => Promise<void>;
  readonly seed: (values: Readonly<Record<string, SerializableValue>>) => void;
}

function createDeferred(): Deferred {
  let resolve!: () => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<void>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

export function createSettingUpdateQueue(
  debounceMilliseconds = DEFAULT_DEBOUNCE_MILLISECONDS,
): SettingUpdateQueue {
  let sequence = 0;
  let latestSequence = 0;
  let renderNeeded = false;
  let tail: Promise<void> = Promise.resolve();
  const persisted = new Map<string, string>();
  const pending = new Map<string, PendingSettingUpdate>();

  const seed = (values: Readonly<Record<string, SerializableValue>>) => {
    for (const [name, value] of Object.entries(values)) {
      if (pending.has(name)) continue;
      persisted.set(name, JSON.stringify(value));
    }
  };

  const isNoop: SettingUpdateQueue["isNoop"] = (name, value) => {
    const signature = JSON.stringify(value);
    const current = pending.get(name);
    return current === undefined
      ? persisted.get(name) === signature
      : current.signature === signature;
  };

  const execute = (request: PendingSettingUpdate) => {
    if (request.started) return;
    request.started = true;
    if (request.timer !== null) clearTimeout(request.timer);
    request.timer = null;

    const run = tail.then(async () => {
      if (pending.get(request.name)?.sequence !== request.sequence) {
        for (const waiter of request.waiters) waiter.resolve();
        return;
      }

      const isLatest = () => latestSequence === request.sequence;
      try {
        if (persisted.get(request.name) !== request.signature) {
          await request.actions.persist();
          persisted.set(request.name, request.signature);
          renderNeeded = true;
        }
        if (pending.get(request.name)?.sequence === request.sequence) {
          pending.delete(request.name);
        }
        if (isLatest() && renderNeeded) {
          const rendered = await request.actions.render(isLatest);
          if (rendered !== false && isLatest()) renderNeeded = false;
        }
        for (const waiter of request.waiters) waiter.resolve();
      } catch (cause) {
        if (pending.get(request.name)?.sequence === request.sequence) {
          pending.delete(request.name);
        }
        for (const waiter of request.waiters) waiter.reject(cause);
        throw cause;
      }
    });
    request.promise = run;
    tail = run.then(
      () => undefined,
      () => undefined,
    );
  };

  const schedule: SettingUpdateQueue["schedule"] = (
    name,
    value,
    actions,
    delayMilliseconds = debounceMilliseconds,
  ) => {
    const signature = JSON.stringify(value);
    const current = pending.get(name);
    if (current?.signature === signature) {
      const waiter = createDeferred();
      current.waiters.push(waiter);
      return waiter.promise;
    }
    if (current === undefined && persisted.get(name) === signature) return Promise.resolve();

    const waiter = createDeferred();
    const waiters =
      current !== undefined && !current.started ? [...current.waiters, waiter] : [waiter];
    if (current !== undefined && !current.started && current.timer !== null) {
      clearTimeout(current.timer);
    }

    const request: PendingSettingUpdate = {
      actions,
      name,
      sequence: ++sequence,
      signature,
      waiters,
      promise: Promise.resolve(),
      started: false,
      timer: null,
    };
    latestSequence = request.sequence;
    pending.set(name, request);
    if (delayMilliseconds > 0) {
      request.timer = setTimeout(() => execute(request), delayMilliseconds);
    } else {
      execute(request);
    }
    return waiter.promise;
  };

  const flush = async () => {
    while (true) {
      const requests = [...pending.values()];
      if (requests.length === 0) {
        await tail;
        if (pending.size === 0) return renderNeeded;
        continue;
      }

      for (const request of requests) execute(request);
      await Promise.all(requests.map((request) => request.promise));
      await tail;
    }
  };

  const acknowledgeRendered = () => {
    renderNeeded = false;
  };

  return { acknowledgeRendered, flush, isNoop, schedule, seed };
}
