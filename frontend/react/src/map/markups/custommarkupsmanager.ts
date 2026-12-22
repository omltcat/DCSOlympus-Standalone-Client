import { LatLng, LayerGroup, LeafletMouseEvent } from "leaflet";
import type { Unit } from "../../unit/unit";
import { BLUE_COMMANDER, DrawSubState, OlympusState, RED_COMMANDER } from "../../constants/constants";
import {
  AppStateChangedEvent,
  CommandModeOptionsChangedEvent,
  ConfigLoadedEvent,
  CustomMarkupSelectedEvent,
  CustomMarkupsChangedEvent,
} from "../../events";
import { getApp } from "../../olympusapp";
import { isCustomDrawingsEnabled } from "../../other/clientfeatures";
import {
  CustomMarkup,
  CustomMarkupsState,
  MarkupCoalition,
  MarkupPoint,
  MarkupRecord,
  MarkupRgba,
  MarkupShape,
  MarkupSpec,
  renderMarkupShape,
} from "./custommarkup";

type RememberedShapeStyle = Pick<MarkupSpec, "coalition" | "color" | "fillColor" | "lineType" | "fontSize">;

const LAST_STYLES_STORAGE_KEY = "olympus-custom-markup-styles";
const ENGAGEMENT_AREA_RADIUS_SCALE = 1.02;
const VALID_SHAPES: MarkupShape[] = ["line", "arrow", "circle", "polygon", "text"];

/**
 * Validate a persisted RGBA tuple from localStorage and clamp each channel to [0, 1].
 * @param raw Candidate array loaded from JSON.
 * @returns Normalized RGBA tuple, or null when invalid.
 */
function parseStoredRgba(raw: unknown): MarkupRgba | null {
  if (!Array.isArray(raw) || raw.length !== 4 || !raw.every((n) => typeof n === "number" && Number.isFinite(n))) {
    return null;
  }
  return raw.map((n) => Math.max(0, Math.min(1, n))) as MarkupRgba;
}

/**
 * Load and validate remembered per-shape markup styles from browser localStorage.
 * @returns Map of valid saved style preferences keyed by shape type.
 */
function loadRememberedStyles(): Partial<Record<MarkupShape, RememberedShapeStyle>> {
  try {
    const raw = localStorage.getItem(LAST_STYLES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: Partial<Record<MarkupShape, RememberedShapeStyle>> = {};
    for (const shape of VALID_SHAPES) {
      const entry = parsed[shape] as Record<string, unknown> | undefined;
      if (!entry || typeof entry !== "object") continue;
      const coalition = entry.coalition;
      if (coalition !== -1 && coalition !== 1 && coalition !== 2) continue;
      const color = parseStoredRgba(entry.color);
      const fillColor = parseStoredRgba(entry.fillColor);
      if (!color || !fillColor) continue;
      const lineType = entry.lineType;
      if (typeof lineType !== "number" || !Number.isInteger(lineType) || lineType < 0 || lineType > 6) continue;
      const style: RememberedShapeStyle = { coalition, color, fillColor, lineType };
      if (shape === "text" && entry.fontSize !== undefined) {
        if (typeof entry.fontSize === "number" && Number.isInteger(entry.fontSize) && entry.fontSize >= 8 && entry.fontSize <= 72) {
          style.fontSize = entry.fontSize;
        }
      }
      result[shape] = style;
    }
    return result;
  } catch {
    return {};
  }
}

const DEFAULT_DRAFT_STYLE: Omit<MarkupSpec, "points" | "radius"> = {
  shape: "line",
  coalition: -1,
  name: "",
  color: [1, 1, 1, 1],
  fillColor: [1, 1, 1, 0.2],
  lineType: 1,
  text: "Label",
  fontSize: 16,
};

/**
 * Coordinates synchronized DCS F10 Custom drawings in the browser.
 * Receives real-time updates over local SSE (/client/markups/events) with zero Fiddle polling,
 * and applies the same commander coalition filtering as stock Mission Editor drawings.
 */
export class CustomMarkupsManager {
  #markups: Map<number, CustomMarkup> = new Map();
  #hiddenIds: Set<number> = new Set();
  #selectedId: number | null = null;
  #stateInfo: Omit<CustomMarkupsState, "items"> = {
    version: 0,
    theatre: "",
    dirty: false,
    canLoadLast: false,
    savedCount: 0,
  };
  #commandMode: string = "";
  #eventSource: EventSource | null = null;
  #draftShape: MarkupShape | null = null;
  #draftPlacing: boolean = false;
  #draftPoints: MarkupPoint[] = [];
  #draftRadius: number = 0;
  #draftStyle: Omit<MarkupSpec, "points" | "radius"> = structuredClone(DEFAULT_DRAFT_STYLE);
  #lastStyleByShape: Partial<Record<MarkupShape, RememberedShapeStyle>> = loadRememberedStyles();
  #editDraft: MarkupRecord | null = null;
  #editOriginal: MarkupRecord | null = null;
  #unsavedMarkup: CustomMarkup | null = null;
  #ignoreClicksUntil: number = 0;
  #previewGroup: LayerGroup = new LayerGroup();
  #lastError: string | null = null;
  #busy: boolean = false;
  #enabled: boolean = false;
  #listExpanded: boolean = false;

  constructor() {
    this.#enabled = isCustomDrawingsEnabled();
    if (!this.#enabled) return;

    this.#previewGroup.addTo(getApp().getMap());

    ConfigLoadedEvent.on(() => {
      this.refresh();
      this.#ensureEventStream();
    });

    CommandModeOptionsChangedEvent.on((options) => {
      this.#commandMode = options.commandMode;
      this.#applyVisibility();
      CustomMarkupsChangedEvent.dispatch();
    });

    AppStateChangedEvent.on((state, subState) => {
      if (this.#draftShape !== null && (state !== OlympusState.DRAW || !this.#isMarkupDrawSubState(subState))) {
        this.cancelDraft();
      }
      if (this.#selectedId !== null && (state !== OlympusState.DRAW || subState !== DrawSubState.EDIT_MARKUP)) {
        this.selectMarkup(null);
      }
    });
  }

  isEnabled(): boolean {
    return this.#enabled;
  }

  getStateInfo(): Omit<CustomMarkupsState, "items"> {
    return this.#stateInfo;
  }

  getLastError(): string | null {
    return this.#lastError;
  }

  clearError(): void {
    this.#lastError = null;
    CustomMarkupsChangedEvent.dispatch();
  }

  isBusy(): boolean {
    return this.#busy;
  }

  getDraftShape(): MarkupShape | null {
    return this.#draftShape;
  }

  isDraftPlacing(): boolean {
    return this.#draftPlacing;
  }

  /**
   * Whether the active draft has locked enough geometry to be sent to DCS.
   * @returns True when Finish should be enabled.
   */
  isDraftReady(): boolean {
    if (!this.#draftShape) return false;
    if (this.#draftShape === "polygon") return this.#draftPoints.length >= 3;
    if (this.#draftShape === "line" || this.#draftShape === "arrow") return this.#draftPoints.length >= 2;
    if (this.#draftShape === "circle") return this.#draftPoints.length >= 1 && !this.#draftPlacing && this.#draftRadius > 0;
    return this.#draftPoints.length >= 1 && !this.#draftPlacing;
  }

  getDraftPointCount(): number {
    return this.#draftPoints.length;
  }

  getDraftStyle(): Omit<MarkupSpec, "points" | "radius"> {
    return this.#draftStyle;
  }

  setDraftStyle(patch: Partial<Omit<MarkupSpec, "points" | "radius">>): void {
    this.#draftStyle = { ...this.#draftStyle, ...patch };
    if (patch.color && !patch.fillColor && this.#draftStyle.shape !== "text") {
      const alpha = this.#draftStyle.fillColor[3];
      this.#draftStyle.fillColor = [patch.color[0], patch.color[1], patch.color[2], alpha];
    }
    this.#renderPreview();
    CustomMarkupsChangedEvent.dispatch();
  }

  getAllowedCoalitions(): MarkupCoalition[] {
    if (this.#commandMode === BLUE_COMMANDER) return [-1, 2];
    if (this.#commandMode === RED_COMMANDER) return [-1, 1];
    return [-1, 2, 1];
  }

  isMarkupAllowedForRole(coalition: MarkupCoalition): boolean {
    if (this.#commandMode === BLUE_COMMANDER) return coalition !== 1;
    if (this.#commandMode === RED_COMMANDER) return coalition !== 2;
    return true;
  }

  getVisibleMarkups(): CustomMarkup[] {
    const list: CustomMarkup[] = [];
    for (const markup of this.#markups.values()) {
      if (this.isMarkupAllowedForRole(markup.getData().coalition)) {
        list.push(markup);
      }
    }
    return list;
  }

  isEditingNew(): boolean {
    return this.#selectedId === 0 && this.#unsavedMarkup !== null;
  }

  #getSelectedInstance(): CustomMarkup | null {
    if (this.#selectedId === null) return null;
    if (this.#selectedId === 0) return this.#unsavedMarkup;
    return this.#markups.get(this.#selectedId) ?? null;
  }

  getSelectedMarkup(): CustomMarkup | null {
    return this.#getSelectedInstance();
  }

  isMarkupHidden(id: number): boolean {
    return this.#hiddenIds.has(id);
  }

  isListExpanded(): boolean {
    return this.#listExpanded;
  }

  setListExpanded(expanded: boolean): void {
    this.#listExpanded = expanded;
    CustomMarkupsChangedEvent.dispatch();
  }

  areAllMarkupsVisible(): boolean {
    return this.getVisibleMarkups().some((markup) => !this.#hiddenIds.has(markup.getId()));
  }

  setAllMarkupsVisible(visible: boolean): void {
    for (const markup of this.getVisibleMarkups()) {
      const id = markup.getId();
      if (visible) this.#hiddenIds.delete(id);
      else this.#hiddenIds.add(id);
    }
    this.#applyVisibility();
    CustomMarkupsChangedEvent.dispatch();
  }

  toggleMarkupVisibility(id: number): void {
    if (this.#hiddenIds.has(id)) this.#hiddenIds.delete(id);
    else this.#hiddenIds.add(id);
    this.#applyVisibility();
    CustomMarkupsChangedEvent.dispatch();
  }

  /**
   * Fetch the current Custom drawings snapshot from the local client bridge.
   */
  async refresh(): Promise<void> {
    if (!this.#enabled) return;
    try {
      const res = await fetch("/client/markups");
      if (!res.ok) return;
      const state = (await res.json()) as CustomMarkupsState;
      this.#applyServerState(state);
    } catch {
      // Ignore transient offline errors; SSE or next user action will recover.
    }
  }

  #ensureEventStream(): void {
    if (this.#eventSource || !this.#enabled) return;
    try {
      const es = new EventSource("/client/markups/events");
      es.onmessage = (ev) => {
        try {
          const state = JSON.parse(ev.data) as CustomMarkupsState;
          this.#applyServerState(state);
        } catch {
          // Ignore malformed event payloads.
        }
      };
      this.#eventSource = es;
    } catch {
      // EventSource unsupported or blocked.
    }
  }

  #applyServerState(state: CustomMarkupsState): void {
    if (!state || !Array.isArray(state.items)) return;
    this.#stateInfo = {
      version: state.version ?? 0,
      theatre: state.theatre ?? "",
      dirty: Boolean(state.dirty),
      canLoadLast: Boolean(state.canLoadLast),
      savedCount: Number(state.savedCount) || 0,
    };

    const map = getApp().getMap();
    const seen = new Set<number>();
    for (const record of state.items) {
      seen.add(record.id);
      const existing = this.#markups.get(record.id);
      if (existing) {
        if (record.id === this.#selectedId && this.#editDraft !== null) {
          this.#editOriginal = structuredClone(record);
        } else {
          existing.setData(record);
        }
      } else {
        const created = new CustomMarkup(record);
        created.addTo(map);
        this.#markups.set(record.id, created);
      }
    }
    for (const [id, markup] of this.#markups) {
      if (!seen.has(id)) {
        markup.removeFrom(map);
        this.#markups.delete(id);
        this.#hiddenIds.delete(id);
        if (this.#selectedId === id) {
          this.#selectedId = null;
          this.#editDraft = null;
          this.#editOriginal = null;
          CustomMarkupSelectedEvent.dispatch(null);
          if (getApp().getSubState() === DrawSubState.EDIT_MARKUP) {
            getApp().setState(OlympusState.DRAW, DrawSubState.NO_SUBSTATE);
          }
        }
      }
    }
    this.#applyVisibility();
    CustomMarkupsChangedEvent.dispatch();
  }

  #applyVisibility(): void {
    const map = getApp().getMap();
    for (const [id, markup] of this.#markups) {
      const allowed = this.isMarkupAllowedForRole(markup.getData().coalition);
      const visible = allowed && !this.#hiddenIds.has(id);
      markup.setVisible(visible, map);
      if (!allowed && this.#selectedId === id) {
        this.selectMarkup(null);
      }
    }
  }

  /**
   * Cache the last successfully saved style settings for a shape type in client memory.
   * Excludes name, text content, and geometry so future drawings reuse style without duplicating labels.
   * @param spec Saved markup specification.
   */
  #rememberStyle(spec: Pick<MarkupSpec, "shape" | "coalition" | "color" | "fillColor" | "lineType" | "fontSize">): void {
    this.#lastStyleByShape[spec.shape] = {
      coalition: spec.coalition,
      color: [...spec.color] as MarkupRgba,
      fillColor: [...spec.fillColor] as MarkupRgba,
      lineType: spec.lineType,
      ...(spec.shape === "text" ? { fontSize: spec.fontSize ?? 16 } : {}),
    };
    try {
      localStorage.setItem(LAST_STYLES_STORAGE_KEY, JSON.stringify(this.#lastStyleByShape));
    } catch {
      // Ignore storage quota or privacy-mode errors.
    }
  }

  /**
   * Enter interactive creation mode for one of the 5 DCS markup shapes.
   * Reuses the last saved style for that shape type when available.
   * @param shape Shape type to draw.
   */
  startDrawing(shape: MarkupShape): void {
    this.selectMarkup(null);
    this.#draftShape = shape;
    this.#draftPlacing = true;
    this.#draftPoints = [];
    this.#draftRadius = 0;
    this.#lastError = null;
    const saved = this.#lastStyleByShape[shape];
    if (saved) {
      this.#draftStyle = {
        shape,
        coalition: this.isMarkupAllowedForRole(saved.coalition) ? saved.coalition : -1,
        name: "",
        color: [...saved.color] as MarkupRgba,
        fillColor: [...saved.fillColor] as MarkupRgba,
        lineType: saved.lineType,
        ...(shape === "text" ? { text: "Label", fontSize: saved.fontSize ?? 16 } : {}),
      };
    } else {
      const defaultColor: MarkupRgba = shape === "text" ? [0, 0, 0, 1] : [1, 1, 1, 1];
      const defaultFill: MarkupRgba = shape === "text" ? [1, 1, 1, 0.5] : [1, 1, 1, 0.2];
      this.#draftStyle = {
        shape,
        coalition: -1,
        name: "",
        color: defaultColor,
        fillColor: defaultFill,
        lineType: 1,
        ...(shape === "text" ? { text: "Label", fontSize: 16 } : {}),
      };
    }
    this.#previewGroup.clearLayers();

    const subStateMap: Record<MarkupShape, DrawSubState> = {
      line: DrawSubState.DRAW_MARKUP_LINE,
      arrow: DrawSubState.DRAW_MARKUP_ARROW,
      circle: DrawSubState.DRAW_MARKUP_CIRCLE,
      polygon: DrawSubState.DRAW_MARKUP_POLYGON,
      text: DrawSubState.DRAW_MARKUP_TEXT,
    };
    getApp().setState(OlympusState.DRAW, subStateMap[shape]);
    CustomMarkupsChangedEvent.dispatch();
  }

  cancelDraft(): void {
    this.#draftShape = null;
    this.#draftPlacing = false;
    this.#draftPoints = [];
    this.#draftRadius = 0;
    this.#previewGroup.clearLayers();
    getApp().getMap().getContainer().classList.remove("plus-cursor");
    CustomMarkupsChangedEvent.dispatch();
  }

  /**
   * Mount a temporary unsaved CustomMarkup and open it in the shared EDIT_MARKUP mode
   * with drag handles / draggable text without sending anything to DCS yet.
   * @param draftRecord Initial unsaved drawing specification (id must be 0).
   */
  #openUnsavedMarkupForEdit(draftRecord: MarkupRecord): void {
    // Clear any prior placement state without firing a premature NO_SUBSTATE transition.
    this.#draftShape = null;
    this.#draftPlacing = false;
    this.#draftPoints = [];
    this.#draftRadius = 0;
    this.#previewGroup.clearLayers();
    const map = getApp().getMap();
    map.getContainer().classList.remove("plus-cursor");

    if (this.#unsavedMarkup) {
      this.#unsavedMarkup.removeFrom(map);
    }
    const unsaved = new CustomMarkup(draftRecord);
    unsaved.addTo(map);
    this.#unsavedMarkup = unsaved;
    this.#selectedId = 0;
    this.#editOriginal = null;
    this.#editDraft = structuredClone(draftRecord);
    unsaved.setSelected(true, (points, radius) => {
      this.patchEditDraft({ points, ...(radius !== undefined ? { radius } : {}) });
    });

    getApp().setState(OlympusState.DRAW, DrawSubState.EDIT_MARKUP);
    CustomMarkupSelectedEvent.dispatch(0);
    CustomMarkupsChangedEvent.dispatch();
  }

  /**
   * Generate a unique label by appending ` #N` when the base label is already in use.
   * @param baseLabel Desired starting label text.
   * @returns Label guaranteed not to collide with existing live markups.
   */
  #makeUniqueLabel(baseLabel: string): string {
    const trimmed = baseLabel.trim() || "Engagement area";
    const existingNames = new Set<string>();
    for (const markup of this.#markups.values()) {
      const name = markup.getData().name.trim();
      if (name) existingNames.add(name);
    }
    if (!existingNames.has(trimmed)) return trimmed;
    let n = 2;
    while (existingNames.has(`${trimmed} #${n}`)) n++;
    return `${trimmed} #${n}`;
  }

  /**
   * Compute the engagement range circle matching Olympus's displayed range ring for the selection.
   * Returns null if custom drawings are disabled, multiple groups are selected, or range is 0.
   * @param units Currently selected units.
   * @returns Circle center, radius in meters, unit coalition, and default label — or null.
   */
  getEngagementAreaForUnits(units: Unit[]): { center: MarkupPoint; radius: number; unitCoalition: string; baseLabel: string } | null {
    if (!this.#enabled || units.length === 0) return null;
    if (units.length > 1) {
      const firstGroup = units[0].getGroup();
      if (!firstGroup || !units.every((u) => u.getGroup() === firstGroup)) return null;
    }
    const leader = units[0].getGroupLeader() ?? units[0];
    const groupUnits = [leader, ...leader.getGroupMembers()].filter((u) => u.getAlive());
    let maxRange = 0;
    let maxRangeUnit: Unit | null = null;
    for (const u of groupUnits) {
      const r = u.getBlueprint()?.engagementRange ?? 0;
      if (r > maxRange) {
        maxRange = r;
        maxRangeUnit = u;
      }
    }
    if (maxRange <= 0) return null;
    const pos = leader.getPosition();
    const baseLabel = maxRangeUnit?.getBlueprint()?.label || leader.getBlueprint()?.label || leader.getName() || "Engagement area";
    return {
      center: { lat: pos.lat, lng: pos.lng },
      // Add a small margin so the markup border sits just outside Olympus's dashed range ring.
      radius: Math.round(maxRange * ENGAGEMENT_AREA_RADIUS_SCALE),
      unitCoalition: leader.getCoalition(),
      baseLabel,
    };
  }

  /**
   * Create an unsaved engagement-area circle matching a unit/group's engagement ring and open
   * it directly in Edit Mode inside the Drawing menu. Reuses saved circle settings from
   * localStorage, overriding only the RGB color to match the unit's side.
   * @param info Engagement ring parameters returned by `getEngagementAreaForUnits`.
   */
  startCircleEditFromUnit(info: { center: MarkupPoint; radius: number; unitCoalition: string; baseLabel: string }): void {
    this.selectMarkup(null);
    this.#lastError = null;
    const saved = loadRememberedStyles().circle;
    const sideRgb: [number, number, number] =
      info.unitCoalition === "red"
        ? [1, 0, 0]
        : info.unitCoalition === "blue"
          ? [0, 0.3, 0.8]
          : [1, 1, 1];
    const strokeAlpha = saved ? saved.color[3] : 1;
    const fillAlpha = saved ? saved.fillColor[3] : 0.2;
    const coalition: MarkupCoalition =
      saved && this.isMarkupAllowedForRole(saved.coalition) ? saved.coalition : -1;
    const draftRecord: MarkupRecord = {
      id: 0,
      shape: "circle",
      coalition,
      name: this.#makeUniqueLabel(info.baseLabel),
      points: [{ lat: info.center.lat, lng: info.center.lng }],
      radius: Math.max(50, info.radius),
      color: [sideRgb[0], sideRgb[1], sideRgb[2], strokeAlpha],
      fillColor: [sideRgb[0], sideRgb[1], sideRgb[2], fillAlpha],
      lineType: saved ? saved.lineType : 1,
    };
    this.#openUnsavedMarkupForEdit(draftRecord);
  }

  /**
   * Convert the finished placement preview into a temporary unsaved CustomMarkup
   * and enter the exact same EDIT_MARKUP mode (with drag handles / draggable text)
   * used for existing DCS drawings.
   */
  #enterNewEditMode(): void {
    if (!this.#draftShape) return;
    const shape = this.#draftShape;
    const draftRecord: MarkupRecord = {
      id: 0,
      shape,
      coalition: this.#draftStyle.coalition,
      name: this.#draftStyle.name,
      points: this.#draftPoints.slice(),
      color: [...this.#draftStyle.color] as MarkupRgba,
      fillColor: [...this.#draftStyle.fillColor] as MarkupRgba,
      lineType: this.#draftStyle.lineType,
      ...(shape === "circle" ? { radius: Math.max(50, this.#draftRadius || 1000) } : {}),
      ...(shape === "text" ? { text: this.#draftStyle.text ?? "Label", fontSize: this.#draftStyle.fontSize ?? 16 } : {}),
    };
    this.#openUnsavedMarkupForEdit(draftRecord);
  }

  /**
   * End active multi-point placement at the last clicked point and enter the shared
   * EDIT_MARKUP mode with drag handles before saving to DCS.
   * @returns True if placement ended and Edit Mode was entered.
   */
  stopPlacingDraft(): boolean {
    if (!this.#draftShape || !this.#draftPlacing) return false;
    if (this.#draftShape === "line" || this.#draftShape === "arrow" || this.#draftShape === "polygon") {
      const minPts = this.#draftShape === "polygon" ? 3 : 2;
      if (this.#draftPoints.length < minPts) return false;
      this.#enterNewEditMode();
      return true;
    }
    return false;
  }

  /**
   * Handle Escape while a Custom drawing draft is active.
   * Stops the floating segment first if enough points were placed; otherwise cancels the draft
   * and returns to the Drawing menu root without closing the menu.
   * @returns True if Escape was consumed.
   */
  handleEscape(): boolean {
    if (this.#draftShape !== null) {
      if (this.stopPlacingDraft()) return true;
      this.cancelDraft();
      getApp().setState(OlympusState.DRAW, DrawSubState.NO_SUBSTATE);
      return true;
    }
    if (this.#selectedId !== null) {
      this.cancelEdit();
      return true;
    }
    return false;
  }

  getEditDraft(): MarkupRecord | null {
    return this.#editDraft;
  }

  /**
   * Apply a local preview change to the currently selected markup without sending to DCS.
   * @param patch Partial fields to merge into the local edit draft.
   */
  patchEditDraft(patch: Partial<MarkupSpec>): void {
    if (this.#selectedId === null || !this.#editDraft) return;
    this.#editDraft = { ...this.#editDraft, ...patch, id: this.#selectedId };
    this.#getSelectedInstance()?.setData(this.#editDraft);
    CustomMarkupsChangedEvent.dispatch();
  }

  /**
   * Submit the local edit draft to DCS (POST for unsaved new drawings, PUT for existing ones)
   * and exit Edit Mode on success. Keeps the draft open on failure so the user can retry or cancel.
   */
  async saveEdit(): Promise<void> {
    if (this.#selectedId === null || !this.#editDraft) return;
    if (this.#selectedId === 0) {
      const d = this.#editDraft;
      const spec: MarkupSpec = {
        shape: d.shape,
        coalition: d.coalition,
        name: d.name.trim(),
        points: d.points.slice(),
        color: [...d.color] as MarkupRgba,
        fillColor: [...d.fillColor] as MarkupRgba,
        lineType: d.lineType,
        ...(d.shape === "circle" ? { radius: Math.max(50, d.radius ?? 1000) } : {}),
        ...(d.shape === "text" ? { text: d.text ?? "Label", fontSize: d.fontSize ?? 16 } : {}),
      };
      const ok = await this.#sendMutation("POST", "/client/markups", spec);
      if (ok) {
        this.#rememberStyle(spec);
        this.selectMarkup(null);
        getApp().setState(OlympusState.DRAW, DrawSubState.NO_SUBSTATE);
      }
      return;
    }
    const payload: MarkupRecord = {
      ...structuredClone(this.#editDraft),
      name: this.#editDraft.name.trim(),
      id: this.#selectedId,
    };
    const ok = await this.#sendMutation("PUT", "/client/markups", payload);
    if (ok) {
      this.#rememberStyle(payload);
      this.selectMarkup(null);
      getApp().setState(OlympusState.DRAW, DrawSubState.NO_SUBSTATE);
    }
  }

  /**
   * Discard unsaved local edits to the selected markup and return to the Drawing menu root.
   */
  cancelEdit(): void {
    this.selectMarkup(null);
    getApp().setState(OlympusState.DRAW, DrawSubState.NO_SUBSTATE);
  }

  /**
   * Select a live markup for editing (or clear selection with null).
   * Reverts unsaved local preview edits when deselecting or switching to another markup.
   * @param id Markup ID or null.
   */
  selectMarkup(id: number | null): void {
    if (this.#selectedId === id && id !== null) return;
    if (this.#selectedId !== null && this.#selectedId !== id) {
      if (this.#selectedId === 0) {
        if (this.#unsavedMarkup) {
          this.#unsavedMarkup.removeFrom(getApp().getMap());
          this.#unsavedMarkup = null;
        }
      } else {
        if (this.#editOriginal !== null) {
          this.#markups.get(this.#selectedId)?.setData(this.#editOriginal);
        }
        this.#markups.get(this.#selectedId)?.setSelected(false);
      }
      this.#editDraft = null;
      this.#editOriginal = null;
    }
    this.#selectedId = id;
    if (id !== null) {
      const target = this.#markups.get(id);
      if (target && this.isMarkupAllowedForRole(target.getData().coalition)) {
        this.#editOriginal = structuredClone(target.getData());
        this.#editDraft = structuredClone(target.getData());
        target.setSelected(true, (points, radius) => {
          this.patchEditDraft({ points, ...(radius !== undefined ? { radius } : {}) });
        });
      } else {
        this.#selectedId = null;
      }
    }
    CustomMarkupSelectedEvent.dispatch(this.#selectedId);
    CustomMarkupsChangedEvent.dispatch();
  }

  /**
   * Pan/zoom the map to show the given custom drawing.
   * @param id Markup ID.
   */
  focusMarkup(id: number): void {
    const markup = this.#markups.get(id);
    const bounds = markup?.getBounds();
    if (!bounds) return;
    if (markup?.getData().shape === "text") {
      getApp().getMap().setView(bounds.getCenter(), Math.max(getApp().getMap().getZoom(), 10));
    } else {
      getApp().getMap().fitBounds(bounds, { maxZoom: 12, padding: [40, 40] });
    }
  }

  /**
   * Handle short left-click while in OlympusState.DRAW.
   * @param e Leaflet mouse event.
   * @returns True if this manager consumed the click.
   */
  onLeftShortClick(e: LeafletMouseEvent): boolean {
    if (!this.#enabled) return false;
    // Ignore stale debounced click-1 timers fired right after a double-click ended placement.
    if (Date.now() < this.#ignoreClicksUntil) return true;
    const subState = getApp().getSubState();

    if (this.#draftShape && this.#isMarkupDrawSubState(subState)) {
      const pt = { lat: e.latlng.lat, lng: e.latlng.lng };
      if (this.#draftShape === "text") {
        // Placing text enters the shared Edit Mode right away (Save sends to DCS).
        this.#draftPoints = [pt];
        this.#enterNewEditMode();
        return true;
      }
      if (this.#draftShape === "circle") {
        if (!this.#draftPlacing) return true;
        if (this.#draftPoints.length === 0) {
          this.#draftPoints = [pt];
          this.#draftRadius = 1000;
          this.#renderPreview(e.latlng);
          CustomMarkupsChangedEvent.dispatch();
        } else {
          const center = new LatLng(this.#draftPoints[0].lat, this.#draftPoints[0].lng);
          this.#draftRadius = Math.max(50, Math.round(center.distanceTo(e.latlng)));
          this.#enterNewEditMode();
        }
        return true;
      }
      // Line, arrow, or polygon: ignore stray clicks once placement has ended.
      if (!this.#draftPlacing) return true;
      this.#draftPoints.push(pt);
      this.#renderPreview(e.latlng);
      CustomMarkupsChangedEvent.dispatch();
      return true;
    }

    if (subState === DrawSubState.NO_SUBSTATE || subState === DrawSubState.EDIT_MARKUP) {
      // Keep unsaved new drawings open on accidental map clicks outside a handle.
      if (this.isEditingNew()) return true;
      const map = getApp().getMap();
      const visible = this.getVisibleMarkups();
      for (let i = visible.length - 1; i >= 0; i--) {
        if (visible[i].hitTest(e.latlng, map)) {
          this.selectMarkup(visible[i].getId());
          getApp().setState(OlympusState.DRAW, DrawSubState.EDIT_MARKUP);
          return true;
        }
      }
      if (subState === DrawSubState.EDIT_MARKUP) {
        this.selectMarkup(null);
        getApp().setState(OlympusState.DRAW, DrawSubState.NO_SUBSTATE);
        return true;
      }
    }

    return false;
  }

  /**
   * Update the rubber-band preview during interactive shape creation.
   * @param e Leaflet mouse event.
   * @returns True if this manager consumed the event.
   */
  onMouseMove(e: LeafletMouseEvent): boolean {
    if (!this.#enabled || !this.#draftShape || !this.#draftPlacing) return false;
    if (this.#isMarkupDrawSubState(getApp().getSubState()) && this.#draftPoints.length > 0) {
      this.#renderPreview(e.latlng);
      return true;
    }
    return false;
  }

  /**
   * Stop placing the active multi-point draft on double-click without sending it to DCS.
   * @returns True if this manager consumed the double-click.
   */
  onDoubleClick(): boolean {
    if (!this.#enabled || !this.#draftShape) return false;
    if (this.#isMarkupDrawSubState(getApp().getSubState())) {
      // Absorb MapMouseHandler's trailing 300ms click-1 timer after transitioning to EDIT_MARKUP.
      this.#ignoreClicksUntil = Date.now() + 400;
      this.stopPlacingDraft();
      return true;
    }
    return false;
  }

  /**
   * Commit the active draft shape preview to the server / DCS mission environment.
   */
  async finishDraft(): Promise<void> {
    const shape = this.#draftShape;
    if (!shape || !this.isDraftReady()) return;

    const spec: MarkupSpec = {
      shape,
      coalition: this.#draftStyle.coalition,
      name: this.#draftStyle.name.trim(),
      points: this.#draftPoints.slice(),
      color: [...this.#draftStyle.color] as MarkupRgba,
      fillColor: [...this.#draftStyle.fillColor] as MarkupRgba,
      lineType: this.#draftStyle.lineType,
      ...(shape === "circle" ? { radius: Math.max(50, this.#draftRadius || 1000) } : {}),
      ...(shape === "text" ? { text: this.#draftStyle.text ?? "Label", fontSize: this.#draftStyle.fontSize ?? 16 } : {}),
    };

    const ok = await this.#sendMutation("POST", "/client/markups", spec);
    if (ok) {
      this.#rememberStyle(spec);
      this.cancelDraft();
      getApp().setState(OlympusState.DRAW, DrawSubState.NO_SUBSTATE);
    }
  }

  /**
   * Update an existing markup on the server / DCS mission environment.
   * @param id Markup ID.
   * @param patch Fields to update.
   */
  async updateMarkup(id: number, patch: Partial<MarkupSpec>): Promise<void> {
    const existing = this.#markups.get(id)?.getData();
    if (!existing) return;
    const payload: MarkupRecord = {
      ...existing,
      ...patch,
      id,
    };
    await this.#sendMutation("PUT", "/client/markups", payload);
  }

  /**
   * Delete a markup from DCS and the active session.
   * @param id Markup ID.
   */
  async deleteMarkup(id: number): Promise<void> {
    if (this.#selectedId === id) {
      this.#editOriginal = null;
      this.#editDraft = null;
      this.selectMarkup(null);
      if (getApp().getSubState() === DrawSubState.EDIT_MARKUP) {
        getApp().setState(OlympusState.DRAW, DrawSubState.NO_SUBSTATE);
      }
    }
    await this.#sendMutation("DELETE", "/client/markups", { id });
  }

  /**
   * Restore the last saved markups for the current theatre before any new markup is drawn.
   */
  async loadLast(): Promise<void> {
    await this.#sendMutation("POST", "/client/markups/load-last", {});
  }

  #isMarkupDrawSubState(subState: string): boolean {
    return [
      DrawSubState.DRAW_MARKUP_LINE,
      DrawSubState.DRAW_MARKUP_ARROW,
      DrawSubState.DRAW_MARKUP_CIRCLE,
      DrawSubState.DRAW_MARKUP_POLYGON,
      DrawSubState.DRAW_MARKUP_TEXT,
    ].includes(subState as DrawSubState);
  }

  #renderPreview(cursor?: LatLng): void {
    this.#previewGroup.clearLayers();
    if (!this.#draftShape || this.#draftPoints.length === 0) return;

    const showCursor = Boolean(cursor && this.#draftPlacing);
    const previewPts: MarkupPoint[] = showCursor && cursor
      ? [...this.#draftPoints, { lat: cursor.lat, lng: cursor.lng }]
      : this.#draftPoints;
    const center = this.#draftPoints[0];
    const radius = this.#draftShape === "circle"
      ? (showCursor && cursor
        ? Math.max(50, Math.round(new LatLng(center.lat, center.lng).distanceTo(cursor)))
        : this.#draftRadius || 1000)
      : undefined;

    const previewSpec: MarkupSpec = {
      ...this.#draftStyle,
      shape: this.#draftShape,
      points: previewPts,
      radius,
    };

    renderMarkupShape(this.#previewGroup, previewSpec, {
      selected: false,
      draggableText: this.#draftShape === "text" && !this.#draftPlacing,
      onTextDrag: (pt) => {
        this.#draftPoints = [pt];
      },
      onTextDragEnd: (pt) => {
        this.#draftPoints = [pt];
        this.#renderPreview();
      },
    });
  }

  async #sendMutation(method: "POST" | "PUT" | "DELETE", url: string, body: unknown): Promise<boolean> {
    this.#busy = true;
    this.#lastError = null;
    CustomMarkupsChangedEvent.dispatch();
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        this.#lastError = data?.error || `Request failed (${res.status})`;
        return false;
      }
      this.#applyServerState(data as CustomMarkupsState);
      return true;
    } catch (error) {
      this.#lastError = error instanceof Error ? error.message : "Network error";
      return false;
    } finally {
      this.#busy = false;
      CustomMarkupsChangedEvent.dispatch();
    }
  }
}
