/** Shared by connection settings and reporting before the full API module can load. */
export const API_BASE_STORAGE_KEY = "rakazo.api_base";
export const LOCAL_API = "http://127.0.0.1:3100";
export const CLOUD_API = "https://bot.arch3rai.com";
export const DEFAULT_API =
  process.env.EXPO_PUBLIC_API_URL ?? (process.env.VITEST ? LOCAL_API : CLOUD_API);
