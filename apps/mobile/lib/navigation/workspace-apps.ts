import type { WorkspaceAppId } from "@rakazo/contracts";
import { workspaceAppLabel } from "@rakazo/i18n/workspace-apps";
import type { ComponentProps } from "react";
import type { NativeSymbol } from "../../components/native/native-symbol";

type WorkspaceAppMeta = {
  readonly label: () => string;
  readonly ios: "envelope" | "calendar" | "rectangle.split.3x1" | "tablecells" | "person.2";
  readonly android: ComponentProps<typeof NativeSymbol>["android"];
};

/** Display labels and platform icons for workspace lab apps on mobile. */
export const WORKSPACE_APP_META: Record<WorkspaceAppId, WorkspaceAppMeta> = {
  mail: { label: () => workspaceAppLabel("mail"), ios: "envelope", android: "mail-outline" },
  calendar: {
    label: () => workspaceAppLabel("calendar"),
    ios: "calendar",
    android: "calendar-outline",
  },
  board: {
    label: () => workspaceAppLabel("board"),
    ios: "rectangle.split.3x1",
    android: "albums-outline",
  },
  collections: {
    label: () => workspaceAppLabel("collections"),
    ios: "tablecells",
    android: "grid-outline",
  },
  crm: {
    label: () => workspaceAppLabel("crm"),
    ios: "person.2",
    android: "people-outline",
  },
};
