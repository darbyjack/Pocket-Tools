import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  BackHandler,
  Linking,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";

import { DIAGNOSTIC_APP_ID_PREFIX } from "./src/diagnostics/fixtures";
import { cleanupAbandonedLifecycleDiagnostics } from "./src/diagnostics/startup";
import bundledMiniApps from "./src/generated/bundled-mini-apps.json";
import { routeAfterSystemBack, type AppRoute } from "./src/navigation/shell-routes";
import {
  ensureHostNotificationInfrastructure,
  reconcileHostNotifications,
  resolveNotificationUrl,
} from "./src/notifications/host-notifications";
import { inspectMiniApp } from "./src/runtime/quickjs";
import { stringifyMiniAppBackup } from "./src/storage/backup";
import { createMiniAppBackup } from "./src/storage/backup-storage";
import {
  initializeDatabase,
  listInstalledMiniApps,
  rollbackInstalledMiniApp,
  seedBundledMiniAppsOnce,
  setMiniAppPinned,
  type InstalledMiniApp,
} from "./src/storage/database";
import { stringifyHostBackup } from "./src/storage/host-backup";
import { createHostBackup } from "./src/storage/host-backup-storage";
import { deleteInstalledMiniAppWithNotifications } from "./src/storage/notification-removal";
import { listActiveTimerAppIds } from "./src/storage/active-timers";
import { ErrorNotice } from "./src/ui/ErrorNotice";
import { ConfirmationDialog } from "./src/ui/ConfirmationDialog";
import {
  removeToolConfirmation,
  rollbackToolConfirmation,
  type ConfirmationDialogConfig,
} from "./src/ui/confirmation-dialog-actions";
import { HostBackupEditor } from "./src/ui/HostBackupEditor";
import { HostSettings } from "./src/ui/HostSettings";
import { InstalledMiniAppRunner } from "./src/ui/InstalledMiniAppRunner";
import { LifecycleDiagnostics } from "./src/ui/LifecycleDiagnostics";
import { MiniAppBackupEditor } from "./src/ui/MiniAppBackupEditor";
import { MiniAppEditor } from "./src/ui/MiniAppEditor";
import { MiniAppLibrary } from "./src/ui/MiniAppLibrary";
import { MiniAppManagement } from "./src/ui/MiniAppManagement";
import { NotificationSettings } from "./src/ui/NotificationSettings";
import { responsiveLoadingTitleStyle } from "./src/ui/responsive-loading-title";
import { ToolNotificationSettings } from "./src/ui/ToolNotificationSettings";
import { useTheme, useThemeStyles } from "./src/ui/ThemeProvider";
import { radii, type ThemeColors } from "./src/ui/theme";

export default function App() {
  const { colorScheme, colors } = useTheme();
  const styles = useThemeStyles(createStyles);
  const [apps, setApps] = useState<readonly InstalledMiniApp[]>([]);
  const [route, setRoute] = useState<AppRoute>({ name: "library" });
  const [activeTimerAppIds, setActiveTimerAppIds] = useState<ReadonlySet<string>>(() => new Set());
  const previousRouteName = useRef<AppRoute["name"]>("library");
  const [loading, setLoading] = useState(true);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [pendingNotificationUrl, setPendingNotificationUrl] = useState<string | null>(null);
  const [confirmationDialog, setConfirmationDialog] = useState<ConfirmationDialogConfig | null>(
    null,
  );

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      // The runtime handles Back first so an SDK screen can return to its prior screen.
      if (route.name === "run") return false;
      const parentRoute = routeAfterSystemBack(route);
      if (parentRoute === null) return false;
      setRoute(parentRoute);
      return true;
    });
    return () => subscription.remove();
  }, [route]);

  const refreshApps = useCallback(async () => {
    const installed = visibleInstalledApps(await listInstalledMiniApps());
    setApps(installed);
    setActiveTimerAppIds(await loadActiveTimerAppIds(installed));
    return installed;
  }, []);

  useEffect(() => {
    const returnedToLibrary = route.name === "library" && previousRouteName.current !== "library";
    previousRouteName.current = route.name;
    if (!loading && returnedToLibrary) {
      void refreshApps().catch((caught: unknown) => {
        console.warn("Installed tools could not be refreshed after returning Home.", caught);
      });
    }
  }, [loading, refreshApps, route.name]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        await initializeDatabase();
        await cleanupAbandonedLifecycleDiagnostics();
        const seeds = await Promise.all(
          bundledMiniApps.map(async (entry) => ({
            inspection: await inspectMiniApp(entry.source),
            source: entry.source,
          })),
        );
        await seedBundledMiniAppsOnce(seeds);
        const installed = visibleInstalledApps(await listInstalledMiniApps());
        const activeTimerIds = await loadActiveTimerAppIds(installed);
        await ensureHostNotificationInfrastructure();
        try {
          await reconcileHostNotifications();
        } catch (caught) {
          console.warn("Notification reconciliation failed during startup.", caught);
        }
        if (!cancelled) {
          setApps(installed);
          setActiveTimerAppIds(activeTimerIds);
        }
      } catch (caught) {
        if (!cancelled) {
          setStartupError(caught instanceof Error ? caught.message : String(caught));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void Linking.getInitialURL().then((url) => {
      if (url != null) setPendingNotificationUrl(url);
    });
    const subscription = Linking.addEventListener("url", ({ url }) => {
      setPendingNotificationUrl(url ?? null);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    // Startup already reconciles notifications after database initialization. Registering the
    // resume handler earlier lets the first active event race the startup transactions.
    if (loading) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      void reconcileHostNotifications().catch((caught: unknown) => {
        console.warn("Notification reconciliation failed after resume.", caught);
      });
    });
    return () => subscription.remove();
  }, [loading]);

  useEffect(() => {
    if (loading || pendingNotificationUrl === null) return;
    const url = pendingNotificationUrl;
    setPendingNotificationUrl(null);
    void (async () => {
      try {
        const target = resolveNotificationUrl(url);
        if (target === null) return;
        const installed = await refreshApps();
        if (!installed.some((app) => app.id === target.storageId)) {
          setRoute({ name: "library" });
          Alert.alert("Tool unavailable", "The tool for this reminder is no longer installed.");
          return;
        }
        setRoute({
          name: "run",
          appId: target.storageId,
          initialScreen: target.screen,
          ...(target.input === undefined ? {} : { initialInput: target.input }),
          notificationKey: target.hostId,
        });
      } catch (caught) {
        setRoute({ name: "library" });
        Alert.alert(
          "Reminder could not open",
          caught instanceof Error ? caught.message : String(caught),
        );
      }
    })();
  }, [loading, pendingNotificationUrl, refreshApps]);

  const exportSource = useCallback(async (app: InstalledMiniApp) => {
    try {
      await Share.share({
        title: `${app.name}.miniapp.js`,
        message: app.activeSource,
      });
    } catch (caught) {
      Alert.alert("Export failed", caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  const exportBackup = useCallback(async (app: InstalledMiniApp) => {
    try {
      const backup = await createMiniAppBackup(app.id);
      await Share.share({
        title: `${app.name}.pocket-tools-backup.json`,
        message: stringifyMiniAppBackup(backup),
      });
    } catch (caught) {
      Alert.alert("Backup failed", caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  const exportAllBackup = useCallback(async () => {
    try {
      const backup = await createHostBackup();
      await Share.share({
        title: "Pocket Tools.pocket-tools-host-backup.json",
        message: stringifyHostBackup(backup),
      });
    } catch (caught) {
      Alert.alert("Backup failed", caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  const removeApp = useCallback(
    (app: InstalledMiniApp) => {
      const remove = async (deleteData: boolean) => {
        try {
          await deleteInstalledMiniAppWithNotifications(app.id, deleteData);
          await reconcileHostNotifications();
          await refreshApps();
          setRoute({ name: "library" });
        } catch (caught) {
          Alert.alert("Remove failed", caught instanceof Error ? caught.message : String(caught));
        }
      };

      setConfirmationDialog(
        removeToolConfirmation(
          app.name,
          () => void remove(false),
          () => void remove(true),
        ),
      );
    },
    [refreshApps],
  );

  const rollback = useCallback(
    (app: InstalledMiniApp) => {
      const performRollback = () => {
        void (async () => {
          try {
            const inspection = await inspectMiniApp(app.lastKnownGoodSource);
            await rollbackInstalledMiniApp(app.id, inspection);
            await refreshApps();
            setRoute({ name: "run", appId: app.id });
          } catch (caught) {
            Alert.alert(
              "Rollback failed",
              caught instanceof Error ? caught.message : String(caught),
            );
          }
        })();
      };

      setConfirmationDialog(rollbackToolConfirmation(app.name, performRollback));
    },
    [refreshApps],
  );

  const handleSaved = useCallback(
    async (saved: InstalledMiniApp) => {
      await reconcileHostNotifications();
      await refreshApps();
      setRoute({ name: "run", appId: saved.id });
    },
    [refreshApps],
  );

  const handleHostRestored = useCallback(async () => {
    await reconcileHostNotifications();
    await refreshApps();
    setRoute({ name: "library" });
  }, [refreshApps]);

  const routeAppId =
    route.name === "run" ||
    route.name === "manage" ||
    route.name === "toolNotifications" ||
    route.name === "editor"
      ? route.appId
      : null;
  const selectedApp =
    routeAppId === null ? null : (apps.find((app) => app.id === routeAppId) ?? null);
  const routeRequiresMissingApp =
    route.name === "run" ||
    route.name === "manage" ||
    route.name === "toolNotifications" ||
    (route.name === "editor" && route.mode !== "create");

  let content: ReactNode;
  if (loading) {
    content = (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.brand} size="large" />
        <Text style={styles.loadingText}>Opening Pocket Tools…</Text>
      </View>
    );
  } else if (startupError !== null) {
    content = (
      <View style={styles.errorContainer}>
        <ErrorNotice
          detail={startupError}
          message="Close the app and try again."
          title="Pocket Tools couldn’t start"
        />
      </View>
    );
  } else if (route.name === "library") {
    content = (
      <MiniAppLibrary
        activeTimerAppIds={activeTimerAppIds}
        apps={apps}
        onCreate={() => setRoute({ name: "editor", mode: "create", appId: null })}
        onOpen={(app) => setRoute({ name: "run", appId: app.id })}
        onSettings={() => setRoute({ name: "settings" })}
        onTogglePinned={(app, isPinned) => {
          void setMiniAppPinned(app.id, isPinned)
            .then(() => {
              setApps((current) =>
                current.map((installed) =>
                  installed.id === app.id ? { ...installed, isPinned } : installed,
                ),
              );
            })
            .catch((caught: unknown) => {
              Alert.alert(
                "Pin update failed",
                caught instanceof Error ? caught.message : String(caught),
              );
            });
        }}
      />
    );
  } else if (route.name === "settings") {
    content = (
      <HostSettings
        onBack={() => setRoute({ name: "library" })}
        onBackupAll={() => void exportAllBackup()}
        onDiagnostics={() => setRoute({ name: "diagnostics" })}
        onNotifications={() => setRoute({ name: "notifications" })}
        onRestoreAll={() => setRoute({ name: "hostBackup" })}
        onRestoreOne={() => setRoute({ name: "backup" })}
      />
    );
  } else if (route.name === "notifications") {
    content = <NotificationSettings onBack={() => setRoute({ name: "settings" })} />;
  } else if (route.name === "backup") {
    content = (
      <MiniAppBackupEditor
        onCancel={() => setRoute({ name: "settings" })}
        onRestored={(restored) => void handleSaved(restored)}
      />
    );
  } else if (route.name === "hostBackup") {
    content = (
      <HostBackupEditor
        onCancel={() => setRoute({ name: "settings" })}
        onRestored={() => void handleHostRestored()}
      />
    );
  } else if (route.name === "diagnostics") {
    content = (
      <LifecycleDiagnostics
        onBack={() => {
          void refreshApps();
          setRoute({ name: "settings" });
        }}
      />
    );
  } else if (routeRequiresMissingApp && selectedApp === null) {
    content = (
      <View style={styles.missingCard}>
        <Text style={styles.missingTitle}>Tool not found</Text>
        <Text style={styles.missingText}>It may have been removed.</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setRoute({ name: "library" })}
          style={styles.returnButton}
        >
          <Text style={styles.returnButtonText}>Back to Pocket Tools</Text>
        </Pressable>
      </View>
    );
  } else if (route.name === "editor") {
    content = (
      <MiniAppEditor
        installed={selectedApp}
        key={`${route.mode}:${route.appId ?? "new"}`}
        mode={route.mode}
        onCancel={() =>
          setRoute(
            route.mode === "create" || selectedApp === null
              ? { name: "library" }
              : { name: "manage", appId: selectedApp.id },
          )
        }
        onSaved={(saved) => void handleSaved(saved)}
      />
    );
  } else if (route.name === "manage" && selectedApp !== null) {
    content = (
      <MiniAppManagement
        app={selectedApp}
        onBack={() => setRoute({ name: "run", appId: selectedApp.id })}
        onBackup={() => void exportBackup(selectedApp)}
        onDelete={() => removeApp(selectedApp)}
        onDuplicate={() => setRoute({ name: "editor", mode: "duplicate", appId: selectedApp.id })}
        onEdit={() => setRoute({ name: "editor", mode: "edit", appId: selectedApp.id })}
        onExport={() => void exportSource(selectedApp)}
        onNotifications={() => setRoute({ name: "toolNotifications", appId: selectedApp.id })}
        onRollback={() => rollback(selectedApp)}
      />
    );
  } else if (route.name === "toolNotifications" && selectedApp !== null) {
    content = (
      <ToolNotificationSettings
        app={selectedApp}
        onBack={() => setRoute({ name: "manage", appId: selectedApp.id })}
      />
    );
  } else if (route.name === "run" && selectedApp !== null) {
    content = (
      <InstalledMiniAppRunner
        app={selectedApp}
        initialScreen={route.initialScreen}
        initialScreenInput={route.initialInput}
        key={`${selectedApp.id}:${route.notificationKey ?? "ordinary"}`}
        onBack={() => setRoute({ name: "library" })}
        onManage={() => setRoute({ name: "manage", appId: selectedApp.id })}
      />
    );
  } else {
    content = null;
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
      <SafeAreaView
        edges={["top", "right", "bottom", "left"]}
        mode="padding"
        style={styles.safeArea}
      >
        {content}
        <ConfirmationDialog
          confirmation={confirmationDialog}
          onDismiss={() => setConfirmationDialog(null)}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function visibleInstalledApps(installed: readonly InstalledMiniApp[]): readonly InstalledMiniApp[] {
  return installed.filter((app) => !app.id.startsWith(DIAGNOSTIC_APP_ID_PREFIX));
}

async function loadActiveTimerAppIds(
  installed: readonly InstalledMiniApp[],
): Promise<ReadonlySet<string>> {
  try {
    return await listActiveTimerAppIds(installed.map((app) => app.id));
  } catch (caught) {
    console.warn("Active timer indicators are unavailable.", caught);
    return new Set();
  }
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    safeArea: {
      backgroundColor: colors.background,
      flex: 1,
    },
    centered: {
      alignItems: "center",
      flex: 1,
      gap: 12,
      justifyContent: "center",
      padding: 24,
    },
    loadingText: {
      color: colors.textMuted,
      fontSize: 15,
      ...responsiveLoadingTitleStyle,
    },
    errorContainer: {
      padding: 18,
    },
    missingCard: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderRadius: radii.card,
      borderWidth: 1,
      gap: 10,
      margin: 18,
      padding: 18,
    },
    missingTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: "800",
    },
    missingText: {
      color: colors.textMuted,
      fontSize: 14,
    },
    returnButton: {
      alignSelf: "flex-start",
      backgroundColor: colors.brand,
      borderRadius: radii.button,
      paddingHorizontal: 14,
      paddingVertical: 10,
    },
    returnButtonText: {
      color: colors.onBrand,
      fontSize: 14,
      fontWeight: "700",
    },
  });
}
