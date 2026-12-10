import type { MiniAppEditorMode } from "../ui/MiniAppEditor.tsx";
import type { SerializableValue } from "../model.ts";

export type AppRoute =
  | { readonly name: "library" }
  | { readonly name: "settings" }
  | { readonly name: "notifications" }
  | { readonly name: "backup" }
  | { readonly name: "hostBackup" }
  | { readonly name: "diagnostics" }
  | {
      readonly name: "run";
      readonly appId: string;
      readonly initialScreen?: string;
      readonly initialInput?: SerializableValue;
      readonly notificationKey?: string;
    }
  | { readonly name: "manage"; readonly appId: string }
  | { readonly name: "toolNotifications"; readonly appId: string }
  | { readonly name: "editor"; readonly mode: MiniAppEditorMode; readonly appId: string | null };

export function routeAfterSystemBack(route: AppRoute): AppRoute | null {
  switch (route.name) {
    case "library":
      return null;
    case "settings":
    case "manage":
      return route.name === "settings" ? { name: "library" } : { name: "run", appId: route.appId };
    case "notifications":
    case "backup":
    case "hostBackup":
    case "diagnostics":
      return { name: "settings" };
    case "run":
      return { name: "library" };
    case "toolNotifications":
      return { name: "manage", appId: route.appId };
    case "editor":
      return route.mode === "create" || route.appId === null
        ? { name: "library" }
        : { name: "manage", appId: route.appId };
  }
}
