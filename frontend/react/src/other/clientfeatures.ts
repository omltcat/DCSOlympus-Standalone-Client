/**
 * Determine whether built-in SRS audio/radio UI elements should be displayed.
 * In portable builds this is controlled by `showSrsUI` in `config.json` (injected
 * via `<meta name="olympus-srs-ui">`, defaulting to `false` when omitted).
 * In standard web builds, the SRS UI remains enabled by default.
 *
 * @returns True when SRS audio UI elements and PTT shortcuts should be enabled.
 */
export function isSrsUiEnabled(): boolean {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="olympus-srs-ui"]')?.content;
  if (meta === "true") return true;
  if (meta === "false") return false;
  return import.meta.env.MODE !== "portable";
}

/**
 * Determine whether the local DCS Fiddle proxy toggle should be shown in the header.
 * Only enabled in portable builds when `fiddle.enabled` is true in `config.json`
 * (injected via `<meta name="olympus-fiddle-ui">`).
 *
 * @returns True when the Fiddle proxy toggle button should be displayed.
 */
export function isFiddleUiEnabled(): boolean {
  return document.querySelector<HTMLMetaElement>('meta[name="olympus-fiddle-ui"]')?.content === "true";
}

/**
 * Determine whether synchronized Custom drawings (DCS F10 markups) are available.
 * Enabled automatically in portable builds (injected via `<meta name="olympus-custom-drawings">`).
 *
 * @returns True when the Custom drawings section should be shown in the Drawing menu.
 */
export function isCustomDrawingsEnabled(): boolean {
  return document.querySelector<HTMLMetaElement>('meta[name="olympus-custom-drawings"]')?.content === "true";
}

/**
 * Determine whether the Game-Master-only Flags panel should be shown.
 * Enabled in portable builds alongside Custom drawings where `/client/fiddle/mission/...` is available.
 *
 * @returns True when the Flags sidebar tab and menu should be enabled.
 */
export function isFlagsUiEnabled(): boolean {
  return isCustomDrawingsEnabled();
}
