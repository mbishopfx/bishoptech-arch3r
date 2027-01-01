import { app } from "electron";

/** The preload offers `pageApps` only to app windows started with this argument. */
export const PAGE_APPS_ARGUMENT = "--rakazo-page-apps";

/** Installed page apps start from ARCH3R AI's own installed files, so only a packaged ARCH3R AI makes them. */
export function pageAppsSupported() {
  return app.isPackaged;
}
