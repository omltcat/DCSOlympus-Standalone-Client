import * as turf from "@turf/turf";
import { Circle, DivIcon, DomEvent, LatLng, LatLngBounds, LayerGroup, Map as LeafletMap, Marker, Polygon, Polyline } from "leaflet";
import { getApp } from "../../olympusapp";
import { bearing, midpoint } from "../../other/utils";
import { CoalitionAreaMiddleHandle } from "../coalitionarea/coalitionareamiddlehandle";
import { DraggableHandle } from "../markers/draggablehandle";

export type MarkupShape = "line" | "arrow" | "circle" | "polygon" | "text";
export type MarkupCoalition = -1 | 1 | 2;
export type MarkupRgba = [number, number, number, number];

export interface MarkupPoint {
  lat: number;
  lng: number;
}

export interface MarkupSpec {
  shape: MarkupShape;
  coalition: MarkupCoalition;
  name: string;
  points: MarkupPoint[];
  radius?: number;
  color: MarkupRgba;
  fillColor: MarkupRgba;
  lineType: number;
  text?: string;
  fontSize?: number;
}

export interface MarkupRecord extends MarkupSpec {
  id: number;
}

export interface CustomMarkupsState {
  version: number;
  theatre: string;
  dirty: boolean;
  canLoadLast: boolean;
  savedCount: number;
  items: MarkupRecord[];
}

/** Color presets matching references/markboard.lua. */
export const MARKUP_COLOR_PRESETS: { label: string; hex: string; rgb: [number, number, number] }[] = [
  { label: "White", hex: "#ffffff", rgb: [1, 1, 1] },
  { label: "Red", hex: "#ff0000", rgb: [1, 0, 0] },
  { label: "Green", hex: "#00ff00", rgb: [0, 1, 0] },
  { label: "Blue", hex: "#004ccc", rgb: [0, 0.3, 0.8] },
  { label: "Yellow", hex: "#ffff00", rgb: [1, 1, 0] },
  { label: "Orange", hex: "#ff8000", rgb: [1, 0.5, 0] },
  { label: "Cyan", hex: "#00ffff", rgb: [0, 1, 1] },
  { label: "Purple", hex: "#ff00ff", rgb: [1, 0, 1] },
  { label: "Black", hex: "#000000", rgb: [0, 0, 0] },
];

/** DCS lineType enum (0..6) mapped to Leaflet dashArray strings. */
export const MARKUP_LINE_TYPES: { id: number; label: string; dashArray?: string }[] = [
  { id: 0, label: "No border" },
  { id: 1, label: "Solid" },
  { id: 2, label: "Dashed", dashArray: "10, 8" },
  { id: 3, label: "Dotted", dashArray: "2, 6" },
  { id: 4, label: "Dot dash", dashArray: "10, 6, 2, 6" },
  { id: 5, label: "Long dash", dashArray: "18, 8" },
  { id: 6, label: "Two dash", dashArray: "18, 6, 8, 6" },
];

/**
 * Convert a normalized RGBA tuple [0..1] to a CSS rgba() string.
 * @param rgba Normalized 4-element RGBA color tuple.
 * @returns CSS color string.
 */
export function rgbaToCss(rgba: MarkupRgba): string {
  const r = Math.round(Math.max(0, Math.min(1, rgba[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, rgba[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, rgba[2])) * 255);
  const a = Math.max(0, Math.min(1, rgba[3]));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/**
 * Convert a normalized RGBA tuple [0..1] to an opaque CSS rgb() string.
 * Use this for Leaflet vector options where `opacity`/`fillOpacity` are applied separately
 * so the browser does not multiply the alpha channel twice.
 * @param rgba Normalized 4-element RGBA color tuple.
 * @returns CSS rgb() color string.
 */
export function rgbToCss(rgba: MarkupRgba): string {
  const r = Math.round(Math.max(0, Math.min(1, rgba[0])) * 255);
  const g = Math.round(Math.max(0, Math.min(1, rgba[1])) * 255);
  const b = Math.round(Math.max(0, Math.min(1, rgba[2])) * 255);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Convert a #rrggbb hex string into normalized [r, g, b] floats in [0..1].
 * @param hex Hex color string.
 * @returns RGB float tuple.
 */
export function hexToRgbFloats(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, "");
  if (!/^[0-9a-f]{6}$/i.test(clean)) return [1, 1, 1];
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

/**
 * Convert a normalized [r, g, b, ...] tuple into a #rrggbb hex string.
 * @param rgba Normalized color array.
 * @returns Hex color string.
 */
export function rgbFloatsToHex(rgba: MarkupRgba): string {
  const toHex = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * 255).toString(16).padStart(2, "0");
  return `#${toHex(rgba[0])}${toHex(rgba[1])}${toHex(rgba[2])}`;
}

/**
 * Escape HTML special characters before rendering text inside a Leaflet DivIcon.
 * @param text Raw user text.
 * @returns HTML-escaped text.
 */
function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Minimum distance in screen pixels from a point P to segment AB.
 * @param p Target screen point.
 * @param a Segment start screen point.
 * @param b Segment end screen point.
 * @returns Distance in pixels.
 */
function distanceToSegmentPx(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Build a rotated inline SVG arrowhead marker matching the DCS arrow orientation.
 * @param tip Segment endpoint (arrowhead tip).
 * @param tail Segment startpoint (arrowhead tail).
 * @param colorRgba Stroke color RGBA.
 * @param fillRgba Fill color RGBA.
 * @returns Configured Leaflet Marker displaying the arrowhead.
 */
function buildArrowheadMarker(tip: LatLng, tail: LatLng, colorRgba: MarkupRgba, fillRgba: MarkupRgba): Marker {
  const deg = bearing(tail.lat, tail.lng, tip.lat, tip.lng, false);
  const stroke = rgbaToCss(colorRgba);
  const fill = rgbaToCss(fillRgba);
  const icon = new DivIcon({
    className: "",
    iconSize: [24, 24],
    iconAnchor: [12, 2],
    html: `<div style="width:24px;height:24px;transform:rotate(${deg}deg);transform-origin:12px 2px;pointer-events:none;">
      <svg viewBox="0 0 24 24" width="24" height="24" style="overflow:visible">
        <polygon points="12,2 20,19 12,14 4,19" fill="${fill}" stroke="${stroke}" stroke-width="1.5" />
      </svg>
    </div>`,
  });
  return new Marker(tip, { icon, interactive: false });
}

export interface RenderMarkupOptions {
  /** Render the selected outline styling (thicker stroke / dashed text outline). */
  selected?: boolean;
  /** Allow dragging the rendered text marker directly on the map. */
  draggableText?: boolean;
  /** Invoked continuously while a draggable text marker is moved. */
  onTextDrag?: (point: MarkupPoint) => void;
  /** Invoked when dragging a text marker completes. */
  onTextDragEnd?: (point: MarkupPoint) => void;
}

/**
 * Render one custom markup geometry (live or draft preview) into a Leaflet LayerGroup.
 * @param targetGroup Layer group cleared and populated with the rendered Leaflet layers.
 * @param spec Markup geometry and style specification.
 * @param options Optional selection and text-dragging callbacks.
 * @returns The created text Marker when shape is "text", otherwise null.
 */
export function renderMarkupShape(
  targetGroup: LayerGroup,
  spec: Omit<MarkupSpec, "name" | "coalition"> & Partial<Pick<MarkupSpec, "name" | "coalition">>,
  options: RenderMarkupOptions = {}
): Marker | null {
  targetGroup.clearLayers();
  const pts = spec.points.map((p) => new LatLng(p.lat, p.lng));
  if (pts.length === 0) return null;

  const lineDef = MARKUP_LINE_TYPES.find((lt) => lt.id === spec.lineType) ?? MARKUP_LINE_TYPES[1];
  const hasBorder = spec.lineType !== 0;
  const stroke = rgbaToCss(spec.color);
  const fill = rgbaToCss(spec.fillColor);
  const strokeRgb = rgbToCss(spec.color);
  const fillRgb = rgbToCss(spec.fillColor);
  const weight = options.selected ? 3 : 2;

  if (spec.shape === "line" && pts.length >= 2) {
    new Polyline(pts, {
      color: strokeRgb,
      weight: hasBorder ? weight : 1,
      opacity: hasBorder ? spec.color[3] : 0.25,
      dashArray: lineDef.dashArray,
      interactive: false,
    }).addTo(targetGroup);
  } else if (spec.shape === "arrow" && pts.length >= 2) {
    new Polyline(pts, {
      color: strokeRgb,
      weight: hasBorder ? weight : 1,
      opacity: hasBorder ? spec.color[3] : 0.25,
      dashArray: lineDef.dashArray,
      interactive: false,
    }).addTo(targetGroup);
    for (let i = 1; i < pts.length; i++) {
      buildArrowheadMarker(pts[i], pts[i - 1], spec.color, spec.fillColor).addTo(targetGroup);
    }
  } else if (spec.shape === "circle" && spec.radius) {
    new Circle(pts[0], {
      radius: spec.radius,
      color: strokeRgb,
      weight: hasBorder ? weight : 0,
      opacity: hasBorder ? spec.color[3] : 0,
      fillColor: fillRgb,
      fillOpacity: spec.fillColor[3],
      dashArray: lineDef.dashArray,
      interactive: false,
    }).addTo(targetGroup);
  } else if (spec.shape === "polygon" && pts.length >= 2) {
    if (pts.length >= 3) {
      new Polygon(pts, {
        color: strokeRgb,
        weight: hasBorder ? weight : 0,
        opacity: hasBorder ? spec.color[3] : 0,
        fillColor: fillRgb,
        fillOpacity: spec.fillColor[3],
        dashArray: lineDef.dashArray,
        interactive: false,
      }).addTo(targetGroup);
    } else {
      new Polyline(pts, {
        color: strokeRgb,
        weight: hasBorder ? weight : 1,
        opacity: hasBorder ? spec.color[3] : 0.25,
        dashArray: lineDef.dashArray,
        interactive: false,
      }).addTo(targetGroup);
    }
  } else if (spec.shape === "text") {
    const fontSize = Math.max(8, spec.fontSize ?? 16);
    const pxSize = Math.max(8, fontSize);
    const lineHeightPx = pxSize * 1.25;
    const padY = 3;
    const outlineCss = options.selected ? "2px dashed #ffffff" : "none";
    const html = `<div style="
      outline: ${outlineCss};
      background-color: ${fill};
      color: ${stroke};
      padding: ${padY}px 6px;
      font-family: Arial, sans-serif;
      font-weight: 700;
      font-size: ${pxSize}px;
      line-height: ${lineHeightPx}px;
      text-align: left;
      width: max-content;
      white-space: pre-wrap;
      transform: translate(0, -${padY + lineHeightPx / 2}px);
    ">${escapeHtml(spec.text ?? "")}</div>`;
    const draggable = Boolean(options.draggableText);
    const marker = new Marker(pts[0], {
      icon: new DivIcon({ className: "", html, iconSize: [0, 0], iconAnchor: [0, 0] }),
      draggable,
      interactive: draggable,
    });
    if (draggable) {
      marker.on("drag", () => {
        const ll = marker.getLatLng();
        options.onTextDrag?.({ lat: ll.lat, lng: ll.lng });
      });
      marker.on("dragend", () => {
        const ll = marker.getLatLng();
        options.onTextDragEnd?.({ lat: ll.lat, lng: ll.lng });
      });
    }
    marker.addTo(targetGroup);
    return marker;
  }

  return null;
}

/**
 * Interactive Leaflet representation of one synchronized DCS F10 custom drawing.
 * Reuses DraggableHandle and CoalitionAreaMiddleHandle for smooth local editing
 * and commits geometry changes only when a drag completes.
 */
export class CustomMarkup {
  #data: MarkupRecord;
  #group: LayerGroup;
  #shapeGroup: LayerGroup;
  #handles: DraggableHandle[] = [];
  #midHandles: CoalitionAreaMiddleHandle[] = [];
  #visible: boolean = true;
  #selected: boolean = false;
  #onCommit: ((points: MarkupPoint[], radius?: number) => void) | null = null;
  #textMarker: Marker | null = null;

  constructor(data: MarkupRecord) {
    this.#data = structuredClone(data);
    this.#group = new LayerGroup();
    this.#shapeGroup = new LayerGroup().addTo(this.#group);
    this.render();
  }

  getData(): MarkupRecord {
    return this.#data;
  }

  getId(): number {
    return this.#data.id;
  }

  getDisplayName(): string {
    if (this.#data.name.trim()) return this.#data.name;
    if (this.#data.shape === "text" && this.#data.text?.trim()) return this.#data.text.trim();
    const labelMap: Record<MarkupShape, string> = {
      line: "Line",
      arrow: "Arrow",
      circle: "Circle",
      polygon: "Polygon",
      text: "Text",
    };
    return `${labelMap[this.#data.shape]} #${this.#data.id}`;
  }

  setData(data: MarkupRecord): void {
    this.#data = structuredClone(data);
    this.render();
    if (this.#selected) this.#rebuildHandles();
  }

  addTo(map: LeafletMap): void {
    if (this.#visible && !map.hasLayer(this.#group)) {
      this.#group.addTo(map);
    }
  }

  removeFrom(map: LeafletMap): void {
    this.#clearHandles();
    if (map.hasLayer(this.#group)) {
      map.removeLayer(this.#group);
    }
  }

  setVisible(visible: boolean, map: LeafletMap): void {
    this.#visible = visible;
    if (visible) {
      if (!map.hasLayer(this.#group)) this.#group.addTo(map);
      if (this.#selected) this.#rebuildHandles();
    } else {
      this.#clearHandles();
      if (map.hasLayer(this.#group)) map.removeLayer(this.#group);
    }
  }

  isVisible(): boolean {
    return this.#visible;
  }

  setSelected(selected: boolean, onCommit?: (points: MarkupPoint[], radius?: number) => void): void {
    this.#selected = selected;
    this.#onCommit = selected ? onCommit ?? null : null;
    this.render();
    if (selected && this.#visible) this.#rebuildHandles();
    else this.#clearHandles();
  }

  isSelected(): boolean {
    return this.#selected;
  }

  /**
   * Compute bounding box covering the markup for map jump-to-fit.
   * @returns Leaflet LatLngBounds, or null when empty.
   */
  getBounds(): LatLngBounds | null {
    const pts = this.#data.points.map((p) => new LatLng(p.lat, p.lng));
    if (pts.length === 0) return null;
    if (this.#data.shape === "circle" && this.#data.radius) {
      return new Circle(pts[0], { radius: this.#data.radius }).getBounds();
    }
    return new LatLngBounds(pts);
  }

  /**
   * Render the underlying Leaflet geometry from the current markup record.
   */
  render(): void {
    this.#textMarker = renderMarkupShape(this.#shapeGroup, this.#data, {
      selected: this.#selected,
      draggableText: this.#selected,
      onTextDrag: (pt) => {
        this.#data.points = [pt];
      },
      onTextDragEnd: (pt) => {
        this.#data.points = [pt];
        this.#onCommit?.(this.#data.points);
      },
    });
  }

  /**
   * Test whether a map click hits this markup.
   * @param latlng Clicked map coordinate.
   * @param map Active Leaflet map for pixel-tolerance checks.
   * @returns True if the click hits this markup.
   */
  hitTest(latlng: LatLng, map: LeafletMap): boolean {
    if (!this.#visible) return false;
    const d = this.#data;
    const clickPx = map.latLngToContainerPoint(latlng);

    if (d.shape === "circle" && d.radius && d.points[0]) {
      const center = new LatLng(d.points[0].lat, d.points[0].lng);
      return center.distanceTo(latlng) <= d.radius;
    }
    if (d.shape === "polygon" && d.points.length >= 3) {
      const ring = d.points.map((p) => [p.lng, p.lat]);
      ring.push([d.points[0].lng, d.points[0].lat]);
      try {
        return turf.booleanPointInPolygon(turf.point([latlng.lng, latlng.lat]), turf.polygon([ring]));
      } catch {
        return false;
      }
    }
    if ((d.shape === "line" || d.shape === "arrow") && d.points.length >= 2) {
      for (let i = 0; i < d.points.length - 1; i++) {
        const a = map.latLngToContainerPoint(new LatLng(d.points[i].lat, d.points[i].lng));
        const b = map.latLngToContainerPoint(new LatLng(d.points[i + 1].lat, d.points[i + 1].lng));
        if (distanceToSegmentPx(clickPx, a, b) <= 10) return true;
      }
      return false;
    }
    if (d.shape === "text" && d.points[0]) {
      const box = this.#textMarker?.getElement()?.firstElementChild;
      if (box) {
        const mapRect = map.getContainer().getBoundingClientRect();
        const rect = box.getBoundingClientRect();
        const cx = mapRect.left + clickPx.x;
        const cy = mapRect.top + clickPx.y;
        const margin = 6;
        return cx >= rect.left - margin && cx <= rect.right + margin && cy >= rect.top - margin && cy <= rect.bottom + margin;
      }
      const p = map.latLngToContainerPoint(new LatLng(d.points[0].lat, d.points[0].lng));
      return Math.hypot(clickPx.x - p.x, clickPx.y - p.y) <= 24;
    }
    return false;
  }

  #clearHandles(): void {
    const map = getApp().getMap();
    for (const h of this.#handles) h.removeFrom(map);
    for (const mh of this.#midHandles) mh.removeFrom(map);
    this.#handles = [];
    this.#midHandles = [];
  }

  #rebuildHandles(): void {
    this.#clearHandles();
    if (!this.#selected || !this.#visible) return;
    const map = getApp().getMap();
    const d = this.#data;

    if (d.shape === "text") {
      // Text marker itself is draggable when selected.
      return;
    }

    if (d.shape === "circle" && d.points[0] && d.radius) {
      const centerLatLng = new LatLng(d.points[0].lat, d.points[0].lng);
      const centerHandle = new DraggableHandle(centerLatLng);
      const dest = turf.destination(turf.point([centerLatLng.lng, centerLatLng.lat]), d.radius / 1000, 0);
      const radiusHandle = new DraggableHandle(new LatLng(dest.geometry.coordinates[1], dest.geometry.coordinates[0]));

      centerHandle.on("drag", () => {
        const c = centerHandle.getLatLng();
        this.#data.points = [{ lat: c.lat, lng: c.lng }];
        const edge = turf.destination(turf.point([c.lng, c.lat]), (this.#data.radius ?? 1000) / 1000, 0);
        radiusHandle.setLatLng(new LatLng(edge.geometry.coordinates[1], edge.geometry.coordinates[0]));
        this.render();
      });
      centerHandle.on("dragend", () => {
        this.#onCommit?.(this.#data.points, this.#data.radius);
      });
      radiusHandle.on("drag", () => {
        const c = new LatLng(this.#data.points[0].lat, this.#data.points[0].lng);
        const r = Math.max(50, Math.round(c.distanceTo(radiusHandle.getLatLng())));
        this.#data.radius = r;
        this.render();
      });
      radiusHandle.on("dragend", () => {
        this.#onCommit?.(this.#data.points, this.#data.radius);
      });

      centerHandle.addTo(map);
      radiusHandle.addTo(map);
      this.#handles.push(centerHandle, radiusHandle);
      return;
    }

    // Vertex handles for line / arrow / polygon
    const minPoints = d.shape === "polygon" ? 3 : 2;
    d.points.forEach((pt, idx) => {
      const handle = new DraggableHandle(new LatLng(pt.lat, pt.lng));
      handle.on("drag", () => {
        const ll = handle.getLatLng();
        this.#data.points[idx] = { lat: ll.lat, lng: ll.lng };
        this.render();
        this.#refreshMidHandlePositions();
      });
      handle.on("dragend", () => {
        this.#onCommit?.(this.#data.points);
      });
      handle.on("contextmenu", (ev) => {
        DomEvent.stopPropagation(ev);
        DomEvent.preventDefault(ev);
        if (this.#data.points.length <= minPoints) return;
        this.#data.points.splice(idx, 1);
        this.render();
        this.#rebuildHandles();
        this.#onCommit?.(this.#data.points);
      });
      handle.addTo(map);
      this.#handles.push(handle);
    });

    // Midpoint handles to insert new vertices along edges
    const edgeCount = d.shape === "polygon" ? d.points.length : d.points.length - 1;
    for (let i = 0; i < edgeCount; i++) {
      const a = d.points[i];
      const b = d.points[(i + 1) % d.points.length];
      const mid = midpoint(a.lat, a.lng, b.lat, b.lng);
      const midHandle = new CoalitionAreaMiddleHandle(mid);
      midHandle.on("click", (ev) => {
        DomEvent.stopPropagation(ev);
        const pos = midHandle.getLatLng();
        this.#data.points.splice(i + 1, 0, { lat: pos.lat, lng: pos.lng });
        this.render();
        this.#rebuildHandles();
        this.#onCommit?.(this.#data.points);
      });
      midHandle.addTo(map);
      this.#midHandles.push(midHandle);
    }
  }

  #refreshMidHandlePositions(): void {
    const d = this.#data;
    const edgeCount = d.shape === "polygon" ? d.points.length : d.points.length - 1;
    for (let i = 0; i < Math.min(edgeCount, this.#midHandles.length); i++) {
      const a = d.points[i];
      const b = d.points[(i + 1) % d.points.length];
      this.#midHandles[i].setLatLng(midpoint(a.lat, a.lng, b.lat, b.lng));
    }
  }

  getTextMarker(): Marker | null {
    return this.#textMarker;
  }
}
