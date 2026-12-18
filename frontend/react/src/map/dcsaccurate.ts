import * as L from "leaflet";
import { PMTiles } from "pmtiles";
import catalog from "./terrain.json";

export const DCS_ACCURATE = "DCS Accurate (PMTiles)";
export const DCS_LOCAL = "DCS Map (Local)";
const archives = new Map(catalog.maps.map(([key, , filename]) => [key, filename] as const));
const installed = new Set(document.querySelector<HTMLMetaElement>('meta[name="olympus-maps"]')?.content.split(",").filter(Boolean));
export const hasLocalMaps = installed.size > 0;

/**
 * @param theatre Mission identifier received from Olympus.
 * @returns Whether this theatre has a local PMTiles archive.
 */
export function hasLocalMap(theatre: string): boolean {
  return installed.has(archives.get(theatreKey(theatre)) ?? "");
}

/**
 * @param theatre Raw mission identifier, including DCS terrain directory aliases.
 * @returns A lookup key shared by the archive picker and Olympus framing.
 */
export function theatreKey(theatre: string): string {
  const key = theatre.toLowerCase().replace(/[\s_-]/g, "");
  if (key === "germanycoldwar" || key === "coldwargermany") return "germanycw";
  if (key === "marianas") return "marianaislands";
  return key;
}

const satelliteUrl = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

/** @returns The satellite backdrop used by both Olympus terrain sources. */
export function satelliteLayer() {
  return L.tileLayer(satelliteUrl, {
    minZoom: 1, maxZoom: 19, attribution: "Imagery © Esri",
  });
}

/** Leaflet owns tile lifetimes. Each tile owns its request and temporary image URL. */
class TerrainGrid extends L.GridLayer {
  private readonly requests = new WeakMap<HTMLElement, AbortController>();

  /**
   * @param archive Raster archive for this mission.
   * @param options Native zoom range read from the archive header.
   */
  constructor(private readonly archive: PMTiles, options: L.GridLayerOptions) {
    super(options);
    this.on("tileunload", ({ tile }: L.TileEvent) => this.requests.get(tile)?.abort());
  }

  /**
   * @param coords Wrapped Leaflet tile coordinates.
   * @param done Leaflet completion callback.
   * @returns A transparent container until a valid image is ready.
   */
  protected createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const tile = document.createElement("div");
    const request = new AbortController();
    this.requests.set(tile, request);
    this.loadImage(coords, tile, request.signal)
      .catch(() => {
        // Unreadable tiles leave the underlying layers visible.
      })
      .finally(() => {
        this.requests.delete(tile);
        if (!request.signal.aborted) done(undefined, tile);
      });
    return tile;
  }

  /**
   * @param coords Archive coordinates at native zoom.
   * @param tile Container belonging to this request.
   * @param signal Cancelled when Leaflet drops the tile.
   * @returns A promise that settles after decoding or a coverage miss.
   */
  private async loadImage({ z, x, y }: L.Coords, tile: HTMLElement, signal: AbortSignal) {
    const result = await this.archive.getZxy(z, x, y, signal);
    if (!result || signal.aborted) return;

    // Leaflet positions and scales the full image at its native map coordinates.
    const url = URL.createObjectURL(new Blob([result.data]));
    try {
      const image = new Image();
      image.alt = "";
      image.style.width = image.style.height = "100%";
      image.style.imageRendering = "pixelated";
      image.src = url;
      await image.decode();
      if (!signal.aborted) tile.appendChild(image);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/**
 * @param theatre Current mission theatre. WWII Marianas has no matching archive.
 * @param source Choose the archive location and the fixed-zoom minimap renderer.
 * @returns Terrain and its satellite backdrop for the main map or minimap.
 */
export function accurateLayer(theatre: string, source: "local" | "online" | "minimap"): L.LayerGroup {
  const local = source !== "online";
  const filename = archives.get(theatreKey(theatre));
  const satellite = local ? undefined : satelliteLayer();
  if (satellite && filename) {
    // Keep the online backdrop present past its native zoom as well.
    L.setOptions(satellite, { maxNativeZoom: 19, maxZoom: 22 });
  }
  const group = L.layerGroup(satellite ? [satellite] : []);
  if (!filename) return group;

  const url = local ? new URL("/maps/" + filename, window.location.origin).href : catalog.base + filename;
  const archive = new PMTiles(url);
  archive.getHeader().then(({ minZoom, maxZoom }) => {
    // A detached group cannot add its tiles to a different theatre. The minimap
    // can safely detach and reattach the same group when toggled.
    if (source === "minimap") {
      group.addLayer(new TerrainGrid(archive, { minZoom, maxNativeZoom: maxZoom, maxZoom: 13 }));
      return;
    }
    // Keep whole lower zooms behind the detail layers. Reserve the soft
    // overview levels below Olympus's minimum map zoom for the minimap.
    for (let level = Math.max(7, minZoom); level <= maxZoom; level++) {
      group.addLayer(new TerrainGrid(archive, {
        minZoom: level, maxNativeZoom: level, maxZoom: 22, zIndex: level, keepBuffer: 1,
      }));
    }
  }).catch((error) => console.warn("DCS terrain unavailable", filename, error));
  return group;
}
