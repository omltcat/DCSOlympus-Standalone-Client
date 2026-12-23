import * as L from "leaflet";
import { Converter } from "usng";

/**
 * Minimal typed surface for the subset of `usng`'s `Converter` methods used
 * to project UTM coordinates and resolve MGRS 100 km square identifiers.
 */
interface USNGConverter {
  LLtoUTM(
    lat: number,
    lon: number,
    utmcoords?: number[],
    zone?: number
  ): { easting: number; northing: number; zoneNumber: number } | string;
  UTMtoLL(northing: number, easting: number, zone: number): { lat: number; lon: number };
  findGridLetters(zoneNum: number, northing: number, easting: number): string;
}

/**
 * A visible UTM zone slice clipped to a single latitude band strip and optional
 * horizontal Web Mercator world copy.
 */
interface VisibleZone {
  zone: number;
  zoneWestLon: number;
  zoneEastLon: number;
  stripSouth: number;
  stripNorth: number;
  worldShift: number;
}

interface Point2D {
  x: number;
  y: number;
}

interface PolygonMetrics {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Leaflet pane name placed above raster map tiles (200) and below overlays (400). */
const MGRS_PANE_NAME = "mgrsGridPane";
const MGRS_PANE_Z_INDEX = "350";

/** Overscan padding around each side of the viewport so panning and zoom-out stay filled. */
const CANVAS_PADDING = 0.2;

/** Standard MGRS / UTM latitude limits (polar UPS regions are outside this range). */
const UTM_MIN_LAT = -80;
const UTM_MAX_LAT = 84;

/** False northing added in the Southern Hemisphere for MGRS square letters and digits. */
const SOUTHERN_FALSE_NORTHING = 10_000_000;

/**
 * Minimum rendered width (in CSS pixels) of a 10 km grid cell before switching
 * from the 100 km two-letter grid to the 10 km two-letter + two-digit grid.
 */
const SHOW_10KM_MIN_CELL_PX = 60;

/** Minimum clipped cell size (in CSS pixels) required to draw a readable label. */
const MIN_LABEL_CELL_WIDTH_PX = 18;
const MIN_LABEL_CELL_HEIGHT_PX = 12;

/** Grid line and label colors matching the DCS F10 map styling. */
const LINE_COLOR_MINOR = "rgba(12, 45, 138, 0.75)";
const LINE_COLOR_MAJOR = "rgba(12, 45, 138, 0.9)";
const LINE_COLOR_ZONE_BOUNDARY = "rgba(12, 45, 138, 0.95)";
const LABEL_COLOR = "#0d2366";

/**
 * Clips a polygon against a single axis-aligned half-plane using the
 * Sutherland-Hodgman algorithm.
 *
 * @param polygon Input polygon vertices in order.
 * @param isInside Predicate returning true if a vertex lies inside the half-plane.
 * @param intersect Computes the crossing point where edge `a -> b` hits the clip boundary.
 * @returns Clipped polygon vertex list.
 */
function clipAgainstEdge(
  polygon: Point2D[],
  isInside: (p: Point2D) => boolean,
  intersect: (a: Point2D, b: Point2D) => Point2D
): Point2D[] {
  const output: Point2D[] = [];
  const count = polygon.length;
  if (count === 0) return output;

  let prev = polygon[count - 1];
  let prevInside = isInside(prev);

  for (let i = 0; i < count; i++) {
    const curr = polygon[i];
    const currInside = isInside(curr);

    if (currInside) {
      if (!prevInside) output.push(intersect(prev, curr));
      output.push(curr);
    } else if (prevInside) {
      output.push(intersect(prev, curr));
    }

    prev = curr;
    prevInside = currInside;
  }

  return output;
}

/**
 * Clips a polygon to an axis-aligned rectangle `[minX, maxX] × [minY, maxY]`.
 * Used to trim MGRS grid squares along UTM zone meridians and latitude band limits.
 *
 * @param polygon Input polygon vertices.
 * @param minX Left boundary.
 * @param minY Top boundary.
 * @param maxX Right boundary.
 * @param maxY Bottom boundary.
 * @returns Clipped polygon vertices (empty if entirely outside).
 */
function clipPolygonToRect(
  polygon: Point2D[],
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): Point2D[] {
  const lerpX = (a: Point2D, b: Point2D, x: number): Point2D => {
    const dx = b.x - a.x;
    const t = Math.abs(dx) < 1e-12 ? 0 : (x - a.x) / dx;
    return { x, y: a.y + (b.y - a.y) * t };
  };
  const lerpY = (a: Point2D, b: Point2D, y: number): Point2D => {
    const dy = b.y - a.y;
    const t = Math.abs(dy) < 1e-12 ? 0 : (y - a.y) / dy;
    return { x: a.x + (b.x - a.x) * t, y };
  };

  let out = clipAgainstEdge(polygon, (p) => p.x >= minX, (a, b) => lerpX(a, b, minX));
  if (out.length === 0) return out;
  out = clipAgainstEdge(out, (p) => p.x <= maxX, (a, b) => lerpX(a, b, maxX));
  if (out.length === 0) return out;
  out = clipAgainstEdge(out, (p) => p.y >= minY, (a, b) => lerpY(a, b, minY));
  if (out.length === 0) return out;
  return clipAgainstEdge(out, (p) => p.y <= maxY, (a, b) => lerpY(a, b, maxY));
}

/**
 * Computes the area-weighted centroid and bounding dimensions of a simple polygon.
 *
 * @param polygon Ordered polygon vertices.
 * @returns Centroid position and bounding box size, or `null` if degenerate.
 */
function polygonCentroid(polygon: Point2D[]): PolygonMetrics | null {
  const count = polygon.length;
  if (count < 3) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let twiceArea = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < count; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % count];
    if (a.x < minX) minX = a.x;
    if (a.x > maxX) maxX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.y > maxY) maxY = a.y;

    const cross = a.x * b.y - b.x * a.y;
    twiceArea += cross;
    cx += (a.x + b.x) * cross;
    cy += (a.y + b.y) * cross;
  }

  const width = maxX - minX;
  const height = maxY - minY;

  if (Math.abs(twiceArea) < 1e-6) {
    let sumX = 0;
    let sumY = 0;
    for (const p of polygon) {
      sumX += p.x;
      sumY += p.y;
    }
    return { x: sumX / count, y: sumY / count, width, height };
  }

  const factor = 1 / (3 * twiceArea);
  return { x: cx * factor, y: cy * factor, width, height };
}

/**
 * Non-interactive Leaflet Canvas overlay that draws an MGRS grid aligned to
 * true UTM zone projections, matching the DCS F10 map style.
 *
 * Follows `L.Renderer`'s transform lifecycle (`leaflet-zoom-animated` with padded
 * layer coordinates) so zooming animates smoothly in lockstep with map tiles.
 *
 * Automatically switches between two detail levels based on on-screen cell size:
 * - Zoomed out: 100 km squares with two-letter labels (e.g. `EH`).
 * - Zoomed in: 10 km squares with two-letter + two-digit labels (e.g. `FG28`).
 */
export class MGRSGridLayer extends L.Layer {
  #converter: USNGConverter = new (Converter as any)({}) as USNGConverter;
  #canvas: HTMLCanvasElement | null = null;
  #ctx: CanvasRenderingContext2D | null = null;
  #mapRef: L.Map | null = null;

  /** Map center and zoom captured during the last full redraw for zoom transforms. */
  #drawCenter: L.LatLng | null = null;
  #drawZoom: number = 0;

  /** Pending animation-frame handle used to coalesce rapid pan redraws. */
  #rafId: number | null = null;

  /**
   * Attaches a padded, zoom-animated canvas inside a dedicated non-interactive
   * pane and subscribes to map transform and movement events.
   *
   * @param map Leaflet map instance receiving the grid overlay.
   * @returns This layer instance for chaining.
   */
  override onAdd(map: L.Map): this {
    this.#mapRef = map;

    let pane = map.getPane(MGRS_PANE_NAME);
    if (!pane) {
      pane = map.createPane(MGRS_PANE_NAME);
      pane.style.zIndex = MGRS_PANE_Z_INDEX;
      pane.style.pointerEvents = "none";
    }

    const canvas = document.createElement("canvas");
    canvas.style.position = "absolute";
    canvas.style.pointerEvents = "none";
    // Sets `transform-origin: 0 0` and enables Leaflet's CSS zoom transition.
    L.DomUtil.addClass(canvas, "leaflet-zoom-animated");
    pane.appendChild(canvas);

    this.#canvas = canvas;
    this.#ctx = canvas.getContext("2d");

    map.on("zoomanim", this.#onZoomAnim as L.LeafletEventHandlerFn, this);
    map.on("zoom", this.#onZoom, this);
    map.on("move", this.#onMove, this);
    map.on("moveend", this.#onReset, this);
    map.on("viewreset", this.#onReset, this);
    map.on("resize", this.#onReset, this);

    this.#redraw();
    return this;
  }

  /**
   * Cancels any queued redraw, unsubscribes from map events, and removes the canvas.
   *
   * @param map Leaflet map instance this layer is being detached from.
   * @returns This layer instance for chaining.
   */
  override onRemove(map: L.Map): this {
    if (this.#rafId !== null) {
      cancelAnimationFrame(this.#rafId);
      this.#rafId = null;
    }

    map.off("zoomanim", this.#onZoomAnim as L.LeafletEventHandlerFn, this);
    map.off("zoom", this.#onZoom, this);
    map.off("move", this.#onMove, this);
    map.off("moveend", this.#onReset, this);
    map.off("viewreset", this.#onReset, this);
    map.off("resize", this.#onReset, this);

    if (this.#canvas && this.#canvas.parentElement) {
      this.#canvas.parentElement.removeChild(this.#canvas);
    }

    this.#canvas = null;
    this.#ctx = null;
    this.#mapRef = null;
    this.#drawCenter = null;
    return this;
  }

  /**
   * Scales and translates the existing canvas bitmap during animated zoom transitions.
   *
   * @param event Leaflet zoom animation event carrying the target center and zoom.
   */
  #onZoomAnim(event: L.ZoomAnimEvent): void {
    this.#updateTransform(event.center, event.zoom);
  }

  /**
   * Keeps the canvas aligned during non-animated or intermediate zoom updates.
   */
  #onZoom(): void {
    if (!this.#mapRef) return;
    this.#updateTransform(this.#mapRef.getCenter(), this.#mapRef.getZoom());
  }

  /**
   * Coalesces continuous panning into one redraw per animation frame while skipping
   * redraws during active zoom animations so the CSS transform runs undisturbed.
   */
  #onMove(): void {
    if (!this.#mapRef || (this.#mapRef as any)._animatingZoom) return;
    if (this.#rafId !== null) return;

    this.#rafId = requestAnimationFrame(() => {
      this.#rafId = null;
      this.#redraw();
    });
  }

  /**
   * Cancels any deferred pan redraw and immediately re-renders the grid at crisp resolution.
   */
  #onReset(): void {
    if (this.#rafId !== null) {
      cancelAnimationFrame(this.#rafId);
      this.#rafId = null;
    }
    this.#redraw();
  }

  /**
   * Mirrors Leaflet's `Renderer._updateTransform` formula so the padded canvas
   * scales and translates identically to Leaflet tile and vector layers.
   *
   * @param center Target map center for the zoom frame.
   * @param zoom Target zoom level for the zoom frame.
   */
  #updateTransform(center: L.LatLng, zoom: number): void {
    const map = this.#mapRef;
    const canvas = this.#canvas;
    if (!map || !canvas || !this.#drawCenter) return;

    const getNewPixelOrigin = (map as any)._getNewPixelOrigin;
    if (typeof getNewPixelOrigin !== "function") return;

    const scale = map.getZoomScale(zoom, this.#drawZoom);
    const viewHalf = map.getSize().multiplyBy(0.5 + CANVAS_PADDING);
    const currentCenterPoint = map.project(this.#drawCenter, zoom);
    const topLeftOffset = viewHalf
      .multiplyBy(-scale)
      .add(currentCenterPoint)
      .subtract(getNewPixelOrigin.call(map, center, zoom));

    L.DomUtil.setTransform(canvas, topLeftOffset, scale);
  }

  /**
   * Resizes and positions the padded canvas in Leaflet layer coordinates, then
   * renders every visible UTM zone slice's MGRS lines, zone seams, and labels.
   */
  #redraw(): void {
    const map = this.#mapRef;
    const canvas = this.#canvas;
    const ctx = this.#ctx;
    if (!map || !canvas || !ctx || (map as any)._animatingZoom) return;

    const size = map.getSize();
    if (size.x <= 0 || size.y <= 0) return;

    // Match Leaflet's `Renderer._update` bounds calculation so `_updateTransform` aligns exactly.
    const pad = size.multiplyBy(CANVAS_PADDING);
    const boundsMin = map.containerPointToLayerPoint(pad.multiplyBy(-1)).round();
    const boundsMax = boundsMin.add(size.multiplyBy(1 + CANVAS_PADDING * 2)).round();
    const canvasBounds = new L.Bounds(boundsMin, boundsMax);
    const canvasSize = boundsMax.subtract(boundsMin);

    const dpr = window.devicePixelRatio || 1;
    const targetWidth = Math.round(canvasSize.x * dpr);
    const targetHeight = Math.round(canvasSize.y * dpr);

    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
      canvas.style.width = `${canvasSize.x}px`;
      canvas.style.height = `${canvasSize.y}px`;
    }

    L.DomUtil.setPosition(canvas, boundsMin);
    this.#drawCenter = map.getCenter();
    this.#drawZoom = map.getZoom();

    // Shift the canvas origin so drawing calls can use Leaflet layer coordinates directly.
    ctx.setTransform(dpr, 0, 0, dpr, -boundsMin.x * dpr, -boundsMin.y * dpr);
    ctx.clearRect(boundsMin.x, boundsMin.y, canvasSize.x, canvasSize.y);

    const paddedGeoBounds = L.latLngBounds(
      map.layerPointToLatLng(boundsMin),
      map.layerPointToLatLng(boundsMax)
    );
    const south = Math.max(UTM_MIN_LAT, paddedGeoBounds.getSouth());
    const north = Math.min(UTM_MAX_LAT, paddedGeoBounds.getNorth());
    if (south >= north) return;

    // Using pixel cell size keeps the 100 km -> 10 km switch consistent across latitudes.
    const cell10kmPx = this.#measure10kmCellWidthPx(map);
    const show10km = cell10kmPx >= SHOW_10KM_MIN_CELL_PX;
    const step = show10km ? 10_000 : 100_000;

    const visibleZones = this.#getVisibleZones(
      paddedGeoBounds.getWest(),
      paddedGeoBounds.getEast(),
      south,
      north
    );
    for (const zoneSlice of visibleZones) {
      this.#drawZoneSlice(map, ctx, canvasBounds, paddedGeoBounds, zoneSlice, step, show10km);
    }
  }

  /**
   * Estimates the on-screen pixel width of a 10 km easting step at the viewport center.
   *
   * @param map Active Leaflet map instance.
   * @returns Approximate horizontal span of 10 km in CSS pixels.
   */
  #measure10kmCellWidthPx(map: L.Map): number {
    const center = map.getCenter();
    const clampedLat = Math.max(-79.5, Math.min(83.5, center.lat));
    const normLng = ((((center.lng + 180) % 360) + 360) % 360) - 180;

    const utm = this.#converter.LLtoUTM(clampedLat, normLng);
    if (typeof utm === "string") return 0;

    const shifted = this.#converter.UTMtoLL(utm.northing, utm.easting + 10_000, utm.zoneNumber);
    // Normalize longitude delta so antimeridian crossings measure the short segment.
    const deltaLon = ((((shifted.lon - normLng) + 540) % 360) + 360) % 360 - 180;

    const p0 = map.latLngToContainerPoint([clampedLat, center.lng]);
    const p1 = map.latLngToContainerPoint([shifted.lat, center.lng + deltaLon]);
    return Math.hypot(p1.x - p0.x, p1.y - p0.y);
  }

  /**
   * Splits the latitude range into strips where UTM zone boundaries are constant
   * (standard, Norway band V, and Svalbard band X), then collects every
   * intersecting zone across visible world wraps.
   *
   * @param viewWest Western longitude bound (may exceed ±180 when wrapped).
   * @param viewEast Eastern longitude bound (may exceed ±180 when wrapped).
   * @param south Southern latitude bound clamped to `[-80, 84]`.
   * @param north Northern latitude bound clamped to `[-80, 84]`.
   * @returns List of visible UTM zone slices to render.
   */
  #getVisibleZones(viewWest: number, viewEast: number, south: number, north: number): VisibleZone[] {
    const latBreaks = [south, 56, 64, 72, north]
      .filter((lat) => lat >= south && lat <= north)
      .sort((a, b) => a - b);

    const strips: Array<[number, number]> = [];
    for (let i = 0; i < latBreaks.length - 1; i++) {
      if (latBreaks[i + 1] > latBreaks[i]) {
        strips.push([latBreaks[i], latBreaks[i + 1]]);
      }
    }

    const startWorld = Math.floor((viewWest + 180) / 360);
    const endWorld = Math.floor((viewEast + 180) / 360);
    const result: VisibleZone[] = [];

    for (const [stripSouth, stripNorth] of strips) {
      const isNorwayBandV = stripSouth >= 56 && stripNorth <= 64;
      const isSvalbardBandX = stripSouth >= 72 && stripNorth <= 84;

      for (let world = startWorld; world <= endWorld; world++) {
        const worldShift = world * 360;

        for (let zone = 1; zone <= 60; zone++) {
          let zoneWestLon = (zone - 1) * 6 - 180;
          let zoneEastLon = zone * 6 - 180;

          // Apply MGRS/UTM latitude-band width exceptions for Norway and Svalbard.
          if (isNorwayBandV) {
            if (zone === 31) {
              zoneWestLon = 0;
              zoneEastLon = 3;
            } else if (zone === 32) {
              zoneWestLon = 3;
              zoneEastLon = 12;
            }
          } else if (isSvalbardBandX) {
            if (zone === 32 || zone === 34 || zone === 36) continue;
            if (zone === 31) {
              zoneWestLon = 0;
              zoneEastLon = 9;
            } else if (zone === 33) {
              zoneWestLon = 9;
              zoneEastLon = 21;
            } else if (zone === 35) {
              zoneWestLon = 21;
              zoneEastLon = 33;
            } else if (zone === 37) {
              zoneWestLon = 33;
              zoneEastLon = 42;
            }
          }

          if (zoneEastLon + worldShift < viewWest || zoneWestLon + worldShift > viewEast) {
            continue;
          }

          result.push({
            zone,
            zoneWestLon,
            zoneEastLon,
            stripSouth,
            stripNorth,
            worldShift,
          });
        }
      }
    }

    return result;
  }

  /**
   * Computes the UTM bounding box of the visible portion of a single zone slice,
   * then renders clipped grid lines, labels centered in each clipped cell, and the seam.
   *
   * @param map Active Leaflet map instance.
   * @param ctx 2D drawing context mapped to Leaflet layer coordinates.
   * @param canvasBounds Padded canvas bounds in layer coordinates.
   * @param paddedGeoBounds Geographic bounds covering the padded canvas.
   * @param slice Visible UTM zone slice description.
   * @param step Grid cell spacing in meters (`100_000` or `10_000`).
   * @param show10km Whether 10 km minor lines and 4-character labels are active.
   */
  #drawZoneSlice(
    map: L.Map,
    ctx: CanvasRenderingContext2D,
    canvasBounds: L.Bounds,
    paddedGeoBounds: L.LatLngBounds,
    slice: VisibleZone,
    step: number,
    show10km: boolean
  ): void {
    const { zone, zoneWestLon, zoneEastLon, stripSouth, stripNorth, worldShift } = slice;

    const visWestLon = Math.max(zoneWestLon, paddedGeoBounds.getWest() - worldShift);
    const visEastLon = Math.min(zoneEastLon, paddedGeoBounds.getEast() - worldShift);
    if (visWestLon >= visEastLon) return;

    // Sample a 3x3 grid (plus the central meridian if inside) so curved zone edges don't clip off extrema.
    const sampleLats = [stripSouth, (stripSouth + stripNorth) / 2, stripNorth];
    const sampleLons = [visWestLon, (visWestLon + visEastLon) / 2, visEastLon];
    const centralMeridian = (zone - 1) * 6 - 180 + 3;
    if (centralMeridian > visWestLon && centralMeridian < visEastLon) {
      sampleLons.push(centralMeridian);
    }

    let minE = Infinity;
    let maxE = -Infinity;
    let minN = Infinity;
    let maxN = -Infinity;

    for (const lat of sampleLats) {
      for (const lon of sampleLons) {
        const utm = this.#converter.LLtoUTM(lat, lon, [], zone);
        if (typeof utm === "string") continue;
        if (utm.easting < minE) minE = utm.easting;
        if (utm.easting > maxE) maxE = utm.easting;
        if (utm.northing < minN) minN = utm.northing;
        if (utm.northing > maxN) maxN = utm.northing;
      }
    }

    if (!Number.isFinite(minE) || !Number.isFinite(minN)) return;

    // Pad by one step to keep partially visible border lines and labels cleanly covered.
    const startE = Math.max(0, Math.floor(minE / step) * step - step);
    const endE = Math.min(1_000_000, Math.ceil(maxE / step) * step + step);
    const startN = Math.floor(minN / step) * step - step;
    const endN = Math.ceil(maxN / step) * step + step;

    const nw = map.latLngToLayerPoint([stripNorth, zoneWestLon + worldShift]);
    const se = map.latLngToLayerPoint([stripSouth, zoneEastLon + worldShift]);
    const clipX = nw.x;
    const clipY = nw.y;
    const clipW = se.x - nw.x;
    const clipH = se.y - nw.y;
    if (clipW <= 0 || clipH <= 0) return;

    // Subdivide long 100 km spans so grid lines track UTM meridian convergence smoothly.
    const sampleStep = Math.min(step, 25_000);

    ctx.save();
    ctx.beginPath();
    ctx.rect(clipX, clipY, clipW, clipH);
    ctx.clip();

    // Draw minor 10 km lines first, then heavier 100 km lines on top.
    if (show10km) {
      ctx.beginPath();
      ctx.strokeStyle = LINE_COLOR_MINOR;
      ctx.lineWidth = 1;
      this.#traceZoneLines(map, ctx, zone, worldShift, startE, endE, startN, endN, step, sampleStep, "minor");
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.strokeStyle = LINE_COLOR_MAJOR;
    ctx.lineWidth = show10km ? 1.5 : 1.1;
    this.#traceZoneLines(map, ctx, zone, worldShift, startE, endE, startN, endN, step, sampleStep, show10km ? "major" : "all");
    ctx.stroke();

    // Precompute cell corner layer points once so partial zone-edge cells can be clipped cleanly.
    const eSteps = Math.round((endE - startE) / step);
    const nSteps = Math.round((endN - startN) / step);
    const colStride = nSteps + 1;
    const vertices: L.Point[] = new Array((eSteps + 1) * colStride);

    for (let ie = 0; ie <= eSteps; ie++) {
      const e = startE + ie * step;
      for (let inIdx = 0; inIdx <= nSteps; inIdx++) {
        const n = startN + inIdx * step;
        const ll = this.#converter.UTMtoLL(n, e, zone);
        vertices[ie * colStride + inIdx] = map.latLngToLayerPoint([ll.lat, ll.lon + worldShift]);
      }
    }

    ctx.font = show10km ? "600 14px sans-serif" : "600 14px sans-serif";
    ctx.fillStyle = LABEL_COLOR;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const labelMargin = 40;
    const cMinX = (canvasBounds.min?.x ?? 0) - labelMargin;
    const cMaxX = (canvasBounds.max?.x ?? 0) + labelMargin;
    const cMinY = (canvasBounds.min?.y ?? 0) - labelMargin;
    const cMaxY = (canvasBounds.max?.y ?? 0) + labelMargin;

    for (let ie = 0; ie < eSteps; ie++) {
      const e = startE + ie * step;
      const midE = e + step / 2;
      if (midE <= 0 || midE >= 1_000_000) continue;

      for (let inIdx = 0; inIdx < nSteps; inIdx++) {
        const n = startN + inIdx * step;
        const midN = n + step / 2;

        // Clip against the UTM zone slice (not the viewport) so labels center in partial seam cells.
        const pSW = vertices[ie * colStride + inIdx];
        const pSE = vertices[(ie + 1) * colStride + inIdx];
        const pNE = vertices[(ie + 1) * colStride + (inIdx + 1)];
        const pNW = vertices[ie * colStride + (inIdx + 1)];

        const clipped = clipPolygonToRect([pSW, pSE, pNE, pNW], clipX, clipY, clipX + clipW, clipY + clipH);
        const centroid = polygonCentroid(clipped);
        if (
          !centroid ||
          centroid.width < MIN_LABEL_CELL_WIDTH_PX ||
          centroid.height < MIN_LABEL_CELL_HEIGHT_PX
        ) {
          continue;
        }

        if (centroid.x < cMinX || centroid.x > cMaxX || centroid.y < cMinY || centroid.y > cMaxY) {
          continue;
        }

        // `findGridLetters` and 10 km northing digits expect positive false northing south of the equator.
        const mgrsNorthing = midN < 0 ? midN + SOUTHERN_FALSE_NORTHING : midN;
        const letters = this.#converter.findGridLetters(zone, mgrsNorthing, midE);
        if (!letters) continue;

        let label = letters;
        if (show10km) {
          const eDigit = Math.floor((midE % 100_000) / 10_000);
          const nDigit = Math.floor((mgrsNorthing % 100_000) / 10_000);
          label = `${letters}${eDigit}${nDigit}`;
        }

        ctx.fillText(label, centroid.x, centroid.y);
      }
    }

    ctx.restore();

    // Draw the eastern UTM zone boundary seam unclipped so adjacent zones share a crisp border.
    const seamLng = zoneEastLon + worldShift;
    if (seamLng >= paddedGeoBounds.getWest() && seamLng <= paddedGeoBounds.getEast()) {
      const top = map.latLngToLayerPoint([stripNorth, seamLng]);
      const bottom = map.latLngToLayerPoint([stripSouth, seamLng]);
      ctx.beginPath();
      ctx.strokeStyle = LINE_COLOR_ZONE_BOUNDARY;
      ctx.lineWidth = 1.5;
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(bottom.x, bottom.y);
      ctx.stroke();
    }
  }

  /**
   * Traces vertical (easting) and horizontal (northing) UTM grid line paths onto
   * the current canvas path in Leaflet layer coordinates without stroking them yet.
   *
   * @param map Active Leaflet map instance.
   * @param ctx 2D drawing context with an active path.
   * @param zone UTM zone number (1–60).
   * @param worldShift Horizontal degree offset for wrapped Web Mercator worlds.
   * @param startE Starting easting in meters.
   * @param endE Ending easting in meters.
   * @param startN Starting northing in meters.
   * @param endN Ending northing in meters.
   * @param step Spacing between grid lines in meters.
   * @param sampleStep Sub-segment length used to approximate line curvature.
   * @param filter Controls whether minor lines, major 100 km lines, or all lines are traced.
   */
  #traceZoneLines(
    map: L.Map,
    ctx: CanvasRenderingContext2D,
    zone: number,
    worldShift: number,
    startE: number,
    endE: number,
    startN: number,
    endN: number,
    step: number,
    sampleStep: number,
    filter: "minor" | "major" | "all"
  ): void {
    const matchesFilter = (coord: number): boolean => {
      if (filter === "all") return true;
      const isMajor = Math.abs(coord % 100_000) < 1;
      return filter === "major" ? isMajor : !isMajor;
    };

    // Vertical lines of constant easting.
    for (let e = startE; e <= endE; e += step) {
      if (!matchesFilter(e)) continue;
      let first = true;
      for (let n = startN; n <= endN; n += sampleStep) {
        const ll = this.#converter.UTMtoLL(n, e, zone);
        const pt = map.latLngToLayerPoint([ll.lat, ll.lon + worldShift]);
        if (first) {
          ctx.moveTo(pt.x, pt.y);
          first = false;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      }
      if ((endN - startN) % sampleStep !== 0) {
        const ll = this.#converter.UTMtoLL(endN, e, zone);
        const pt = map.latLngToLayerPoint([ll.lat, ll.lon + worldShift]);
        ctx.lineTo(pt.x, pt.y);
      }
    }

    // Horizontal lines of constant northing.
    for (let n = startN; n <= endN; n += step) {
      if (!matchesFilter(n)) continue;
      let first = true;
      for (let e = startE; e <= endE; e += sampleStep) {
        const ll = this.#converter.UTMtoLL(n, e, zone);
        const pt = map.latLngToLayerPoint([ll.lat, ll.lon + worldShift]);
        if (first) {
          ctx.moveTo(pt.x, pt.y);
          first = false;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      }
      if ((endE - startE) % sampleStep !== 0) {
        const ll = this.#converter.UTMtoLL(n, endE, zone);
        const pt = map.latLngToLayerPoint([ll.lat, ll.lon + worldShift]);
        ctx.lineTo(pt.x, pt.y);
      }
    }
  }
}
