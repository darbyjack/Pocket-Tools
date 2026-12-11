import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import type { MiniAppInspection, PageNode, RuntimeSnapshot, SerializableValue } from "./model";
import { completeRuntimeAction } from "./runtime/feedback";
import { triggerHaptic } from "./runtime/haptics";
import { performHostOutput } from "./runtime/host-output";
import {
  formatMiniAppError,
  inspectMiniApp,
  invokeMiniAppAction,
  renderMiniApp,
} from "./runtime/quickjs";
import { validateSdkPageNode } from "./runtime/sdk12-multiline-ui";
import {
  inputPerformanceNow,
  startInputPerformanceTrace,
  type InputPerformanceTrace,
} from "./runtime/input-performance";
import {
  createSettingUpdateQueue,
  type SettingChangeOptions,
  type SettingUpdateQueue,
} from "./runtime/setting-update-queue.ts";
import {
  appendScreenHistory,
  popScreenHistory,
  type ScreenLocation,
} from "./navigation/screen-history.ts";
import {
  applyRuntimeOperations,
  ensureSettingDefaults,
  loadRuntimeSnapshot,
  setSetting,
} from "./storage/database";

export interface MiniAppState {
  readonly error: string | null;
  readonly feedback: string | null;
  readonly canGoBack: boolean;
  readonly flushPendingSettingUpdates: () => Promise<void>;
  readonly inspection: MiniAppInspection | null;
  readonly loading: boolean;
  readonly page: PageNode | null;
  readonly screen: string;
  readonly snapshot: RuntimeSnapshot | null;
  readonly dismissFeedback: () => void;
  readonly invokeAction: (action: string, input?: SerializableValue) => Promise<void>;
  readonly goBack: () => Promise<void>;
  readonly navigate: (screen: string, input?: SerializableValue) => Promise<void>;
  readonly updateSetting: (
    name: string,
    value: SerializableValue,
    options?: SettingChangeOptions,
  ) => Promise<void>;
}

interface RenderedMiniApp {
  readonly page: PageNode;
  readonly snapshot: RuntimeSnapshot;
}

export function useMiniApp(
  source: string | null,
  requestedStorageId: string | null = null,
  initialScreen = "home",
  initialScreenInput?: SerializableValue,
): MiniAppState {
  const [inspection, setInspection] = useState<MiniAppInspection | null>(null);
  const [page, setPage] = useState<PageNode | null>(null);
  const [screen, setScreen] = useState(initialScreen);
  const [screenInput, setScreenInput] = useState<SerializableValue | undefined>(initialScreenInput);
  const [canGoBack, setCanGoBack] = useState(false);
  const [snapshot, setSnapshot] = useState<RuntimeSnapshot | null>(null);
  const [loading, setLoading] = useState(source !== null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pendingFeedback, setPendingFeedback] = useState<string | null>(null);
  const interactionRevision = useRef(0);
  const screenHistory = useRef<readonly ScreenLocation[]>([]);
  const settingUpdateQueueRef = useRef<SettingUpdateQueue | null>(null);
  const pendingInputPerformanceCommit = useRef<InputPerformanceTrace | null>(null);
  if (settingUpdateQueueRef.current === null) {
    settingUpdateQueueRef.current = createSettingUpdateQueue();
  }
  const settingUpdateQueue = settingUpdateQueueRef.current;

  useLayoutEffect(() => {
    interactionRevision.current += 1;
  }, [initialScreen, initialScreenInput, requestedStorageId, source]);

  const storageIdFor = useCallback(
    (currentInspection: MiniAppInspection) => requestedStorageId ?? currentInspection.manifest.id,
    [requestedStorageId],
  );

  const render = useCallback(
    async (
      currentInspection: MiniAppInspection,
      targetScreen: string,
      targetInput?: SerializableValue,
      performanceTrace?: InputPerformanceTrace,
    ): Promise<RenderedMiniApp> => {
      if (source === null) throw new Error("No mini-app script is selected.");
      if (!currentInspection.screens.includes(targetScreen)) {
        throw new Error(`UNKNOWN_SCREEN: ${targetScreen}`);
      }

      const snapshotStartedAt = inputPerformanceNow();
      const baseSnapshot = await loadRuntimeSnapshot(
        currentInspection,
        storageIdFor(currentInspection),
        "render",
        { screen: targetScreen },
      );
      performanceTrace?.setSqliteMs(inputPerformanceNow() - snapshotStartedAt);
      const nextSnapshot: RuntimeSnapshot =
        targetInput === undefined ? baseSnapshot : { ...baseSnapshot, screenInput: targetInput };
      const quickJsStartedAt = inputPerformanceNow();
      const response = await renderMiniApp(source, nextSnapshot);
      performanceTrace?.setQuickJsMs(inputPerformanceNow() - quickJsStartedAt);
      if (response.value.page === undefined) {
        throw new Error("QuickJS did not return a page.");
      }
      validateSdkPageNode(response.value.page, currentInspection);

      return {
        page: response.value.page,
        snapshot: nextSnapshot,
      };
    },
    [source, storageIdFor],
  );

  useLayoutEffect(() => {
    if (snapshot === null) return;
    settingUpdateQueue.seed(snapshot.settings);
  }, [settingUpdateQueue, snapshot]);

  useLayoutEffect(() => {
    const trace = pendingInputPerformanceCommit.current;
    if (trace === null) return;
    pendingInputPerformanceCommit.current = null;
    trace.commit();
    // Metric (b), measured separately from the commit above: schedule a
    // frame now that React has committed and record when its rAF callback
    // fires. This observes frame scheduling only — never pixel presentation.
    trace.scheduleFrame();
  }, [page, snapshot]);

  useEffect(() => {
    if (pendingFeedback === null) return;
    setFeedback(pendingFeedback);
    setPendingFeedback(null);
  }, [page, pendingFeedback, snapshot]);

  useEffect(() => {
    let cancelled = false;

    setInspection(null);
    setPage(null);
    setScreen(initialScreen);
    setScreenInput(initialScreenInput);
    screenHistory.current = [];
    setCanGoBack(false);
    setSnapshot(null);
    setError(null);
    setFeedback(null);
    setPendingFeedback(null);

    if (source === null) {
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    void (async () => {
      try {
        await settingUpdateQueue.flush();
        if (cancelled) return;
        const nextInspection = await inspectMiniApp(source);
        if (!nextInspection.screens.includes("home")) {
          throw new Error("INVALID_SCRIPT: A home screen is required.");
        }
        await ensureSettingDefaults(nextInspection, storageIdFor(nextInspection));
        const targetScreen = nextInspection.screens.includes(initialScreen)
          ? initialScreen
          : "home";
        const targetInput = targetScreen === initialScreen ? initialScreenInput : undefined;
        const rendered = await render(nextInspection, targetScreen, targetInput);

        if (cancelled) return;
        setInspection(nextInspection);
        setScreen(targetScreen);
        setScreenInput(targetInput);
        setSnapshot(rendered.snapshot);
        setPage(rendered.page);
        settingUpdateQueue.acknowledgeRendered();
      } catch (caught) {
        if (!cancelled) setError(formatMiniAppError(caught));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialScreen, initialScreenInput, render, settingUpdateQueue, source, storageIdFor]);

  const dismissFeedback = useCallback(() => {
    setFeedback(null);
    setPendingFeedback(null);
  }, []);

  const invokeAction = useCallback(
    async (action: string, input?: SerializableValue) => {
      if (inspection === null || source === null) return;
      const actionSource = source;
      const revision = interactionRevision.current + 1;
      interactionRevision.current = revision;
      const isCurrent = () => interactionRevision.current === revision;

      setError(null);
      setFeedback(null);
      setPendingFeedback(null);
      let needsRenderAfterFlush = false;

      try {
        if (!inspection.actions.includes(action)) {
          throw new Error(`UNKNOWN_ACTION: ${action}`);
        }
        needsRenderAfterFlush = await settingUpdateQueue.flush();
        if (!isCurrent()) return;
        const storageId = storageIdFor(inspection);
        const baseSnapshot = await loadRuntimeSnapshot(inspection, storageId, "action", { action });
        const actionSnapshot: RuntimeSnapshot =
          input === undefined ? baseSnapshot : { ...baseSnapshot, actionInput: input };
        const response = await invokeMiniAppAction(actionSource, actionSnapshot);
        const message = await completeRuntimeAction(
          response.value,
          async (operations) => {
            await applyRuntimeOperations(inspection, storageId, operations);
            // Timer haptics fire only after the serialized transaction has
            // committed successfully — never inside it.
            for (const operation of operations) {
              if (operation.type === "timer-start") triggerHaptic("timerStart");
              else if (operation.type === "timer-stop") triggerHaptic("timerCancel");
            }
          },
          async () => {
            const rendered = await render(inspection, screen, screenInput);
            if (!isCurrent()) return;
            setSnapshot(rendered.snapshot);
            setPage(rendered.page);
            settingUpdateQueue.acknowledgeRendered();
          },
          async (effect) => {
            if (!isCurrent()) return;
            await performHostOutput(effect);
          },
        );
        if (!isCurrent()) return;
        if (message !== null) setPendingFeedback(message);
      } catch (caught) {
        if (!isCurrent()) return;
        setPendingFeedback(null);
        if (needsRenderAfterFlush) {
          try {
            const rendered = await render(inspection, screen, screenInput);
            if (!isCurrent()) return;
            setSnapshot(rendered.snapshot);
            setPage(rendered.page);
            settingUpdateQueue.acknowledgeRendered();
          } catch (renderError) {
            if (!isCurrent()) return;
            setError(formatMiniAppError(renderError));
            return;
          }
        }
        setError(formatMiniAppError(caught));
      }
    },
    [inspection, render, screen, screenInput, settingUpdateQueue, source, storageIdFor],
  );

  const flushPendingSettingUpdates = useCallback(async () => {
    await settingUpdateQueue.flush();
  }, [settingUpdateQueue]);

  const navigate = useCallback(
    async (targetScreen: string, input?: SerializableValue) => {
      if (inspection === null) return;
      const revision = interactionRevision.current + 1;
      interactionRevision.current = revision;
      const isCurrent = () => interactionRevision.current === revision;
      setError(null);
      setFeedback(null);
      setPendingFeedback(null);

      try {
        await flushPendingSettingUpdates();
        if (!isCurrent()) return;
        const rendered = await render(inspection, targetScreen, input);
        if (!isCurrent()) return;
        screenHistory.current = appendScreenHistory(screenHistory.current, {
          screen,
          input: screenInput,
        });
        setCanGoBack(true);
        setScreen(targetScreen);
        setScreenInput(input);
        setSnapshot(rendered.snapshot);
        setPage(rendered.page);
        settingUpdateQueue.acknowledgeRendered();
      } catch (caught) {
        if (isCurrent()) setError(formatMiniAppError(caught));
      }
    },
    [flushPendingSettingUpdates, inspection, render, screen, screenInput, settingUpdateQueue],
  );

  const goBack = useCallback(async () => {
    if (inspection === null) return;
    const step = popScreenHistory(screenHistory.current);
    if (step === null) {
      // Keep the shell label in sync if a stale Back callback runs after a source reset.
      setCanGoBack(false);
      return;
    }
    const revision = interactionRevision.current + 1;
    interactionRevision.current = revision;
    const isCurrent = () => interactionRevision.current === revision;
    setError(null);
    setFeedback(null);
    setPendingFeedback(null);

    try {
      await flushPendingSettingUpdates();
      if (!isCurrent()) return;
      const rendered = await render(inspection, step.location.screen, step.location.input);
      if (!isCurrent()) return;
      screenHistory.current = step.history;
      setCanGoBack(step.history.length > 0);
      setScreen(step.location.screen);
      setScreenInput(step.location.input);
      setSnapshot(rendered.snapshot);
      setPage(rendered.page);
      settingUpdateQueue.acknowledgeRendered();
    } catch (caught) {
      if (isCurrent()) setError(formatMiniAppError(caught));
    }
  }, [flushPendingSettingUpdates, inspection, render, settingUpdateQueue]);

  const updateSetting = useCallback(
    async (name: string, value: SerializableValue, options?: SettingChangeOptions) => {
      if (inspection === null) return;
      if (settingUpdateQueue.isNoop(name, value)) return;
      interactionRevision.current += 1;
      const revision = interactionRevision.current;
      const isCurrent = () => interactionRevision.current === revision;
      setError(null);
      setFeedback(null);
      setPendingFeedback(null);

      try {
        const performanceTrace = startInputPerformanceTrace();
        await settingUpdateQueue.schedule(
          name,
          value,
          {
            persist: async () => {
              performanceTrace.markDebounce();
              const startedAt = inputPerformanceNow();
              try {
                await setSetting(inspection, storageIdFor(inspection), name, value);
              } finally {
                performanceTrace.setSqliteMs(inputPerformanceNow() - startedAt);
              }
            },
            render: async (isLatest) => {
              if (!isCurrent() || !isLatest()) return false;
              const rendered = await render(inspection, screen, screenInput, performanceTrace);
              if (!isCurrent() || !isLatest()) return false;
              performanceTrace.markRenderComplete();
              pendingInputPerformanceCommit.current = performanceTrace;
              setSnapshot(rendered.snapshot);
              setPage(rendered.page);
              return true;
            },
          },
          options?.debounce === true ? options.debounceMilliseconds : 0,
        );
      } catch (caught) {
        if (!isCurrent()) throw caught;
        setError(formatMiniAppError(caught));
        throw caught;
      }
    },
    [inspection, render, screen, screenInput, settingUpdateQueue, storageIdFor],
  );

  return {
    error,
    feedback,
    flushPendingSettingUpdates,
    inspection,
    loading,
    page,
    screen,
    canGoBack,
    snapshot,
    dismissFeedback,
    invokeAction,
    navigate,
    goBack,
    updateSetting,
  };
}
