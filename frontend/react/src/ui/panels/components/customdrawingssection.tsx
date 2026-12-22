import React, { useEffect, useState } from "react";
import { faCircle } from "@fortawesome/free-regular-svg-icons";
import { faArrowRight, faDrawPolygon, faEye, faEyeSlash, faFont, faMapLocation, faSlash } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { FaChevronRight, FaHistory, FaTrash } from "react-icons/fa";
import { FaPencil, FaXmark } from "react-icons/fa6";
import { DrawSubState, OlympusState } from "../../../constants/constants";
import { CustomMarkupsChangedEvent, CustomMarkupSelectedEvent } from "../../../events";
import {
  CustomMarkup,
  hexToRgbFloats,
  MARKUP_COLOR_PRESETS,
  MARKUP_LINE_TYPES,
  MarkupCoalition,
  MarkupRgba,
  MarkupShape,
  MarkupSpec,
  rgbFloatsToHex,
} from "../../../map/markups/custommarkup";
import { getApp } from "../../../olympusapp";
import { OlStateButton } from "../../components/olstatebutton";
import { useTranslation } from "../../language";

const SHAPE_ICONS: Record<MarkupShape, typeof faSlash> = {
  line: faSlash,
  arrow: faArrowRight,
  circle: faCircle,
  polygon: faDrawPolygon,
  text: faFont,
};

/**
 * Coalition badge border class for a DCS F10 markup record.
 * @param coalition DCS coalition ID (-1 = all, 1 = red, 2 = blue).
 * @returns Tailwind left-border class.
 */
function coalitionBorderClass(coalition: MarkupCoalition): string {
  if (coalition === 2) return "border-blue-500";
  if (coalition === 1) return "border-red-500";
  return "border-gray-400";
}

/**
 * Drawing menu section for synchronized DCS F10 Custom drawings (list, Load Last, and shape tools).
 * @returns Rendered section inside the main Drawing menu list view.
 */
export function CustomDrawingsListSection() {
  const t = useTranslation();
  const [, forceUpdate] = useState(0);

  useEffect(() => {
    const refresh = () => forceUpdate((n) => n + 1);
    CustomMarkupsChangedEvent.on(refresh);
    CustomMarkupSelectedEvent.on(refresh);
  }, []);

  const manager = getApp()?.getCustomMarkupsManager();
  if (!manager || !manager.isEnabled()) return null;

  const info = manager.getStateInfo();
  const markups = manager.getVisibleMarkups();
  const error = manager.getLastError();
  const busy = manager.isBusy();

  return (
    <div className="flex flex-col gap-2 px-6 pt-4">
      <div className="flex flex-row items-center text-sm text-gray-400">
        <span className="mr-2 px-1 py-1 text-center font-bold text-white">
          <FaPencil />
        </span>
        {t("Custom drawings")}
      </div>

      {error && (
        <div className="flex items-start justify-between gap-2 rounded-md border border-amber-500/60 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          <span>{error}</span>
          <FaXmark className="mt-0.5 shrink-0 cursor-pointer" onClick={() => manager.clearError()} />
        </div>
      )}

      {info.canLoadLast && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void manager.loadLast()}
          className="flex items-center justify-center gap-2 rounded-md bg-olympus-600 px-3 py-2 text-sm font-medium text-white hover:bg-olympus-500 disabled:opacity-50"
        >
          <FaHistory />
          <span>{t("Load last ({count})").replace("{count}", String(info.savedCount))}</span>
        </button>
      )}

      <div className="grid grid-cols-5 gap-1.5">
        {(["line", "arrow", "circle", "polygon", "text"] as MarkupShape[]).map((shape) => (
          <OlStateButton
            key={shape}
            className="!w-full"
            icon={SHAPE_ICONS[shape]}
            checked={false}
            tooltip={t(`Draw ${shape}`)}
            onClick={() => manager.startDrawing(shape)}
          />
        ))}
      </div>

      {markups.length > 0 && (
        <div className="flex flex-col gap-2 pt-1">
          <div
            className="flex cursor-pointer items-center gap-2 text-sm text-gray-200 hover:text-white"
            onClick={() => manager.setListExpanded(!manager.isListExpanded())}
          >
            <FaChevronRight
              className={`my-auto text-gray-400 transition-transform ${manager.isListExpanded() ? "rotate-90" : ""}`}
            />
            <FontAwesomeIcon
              icon={manager.areAllMarkupsVisible() ? faEye : faEyeSlash}
              className={`my-auto w-6 cursor-pointer transition-transform hover:scale-125 hover:text-gray-50 ${manager.areAllMarkupsVisible() ? "text-gray-200" : "text-gray-600"}`}
              onClick={(ev) => {
                ev.stopPropagation();
                manager.setAllMarkupsVisible(!manager.areAllMarkupsVisible());
              }}
            />
            <div className="min-w-0 flex-1 truncate">
              {t("Custom drawings")} ({markups.length})
            </div>
          </div>

          {manager.isListExpanded() && (
            <div className="ml-4 flex flex-col gap-1">
              {markups.map((markup: CustomMarkup) => {
                const data = markup.getData();
                const hidden = manager.isMarkupHidden(data.id);
                return (
                  <div
                    key={data.id}
                    className={`flex cursor-pointer items-center gap-2 rounded-sm border-l-4 bg-olympus-200/20 px-2.5 py-2 text-sm ${coalitionBorderClass(data.coalition)} ${hidden ? "text-gray-500" : "text-gray-100"} hover:bg-white/10`}
                    onClick={() => {
                      manager.selectMarkup(data.id);
                      getApp().setState(OlympusState.DRAW, DrawSubState.EDIT_MARKUP);
                    }}
                  >
                    <FontAwesomeIcon
                      icon={hidden ? faEyeSlash : faEye}
                      className="w-4 shrink-0 cursor-pointer hover:text-white"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        manager.toggleMarkupVisibility(data.id);
                      }}
                    />
                    <FontAwesomeIcon icon={SHAPE_ICONS[data.shape]} className="w-4 shrink-0 opacity-75" />
                    <div className="min-w-0 flex-1 truncate">{markup.getDisplayName()}</div>
                    <FontAwesomeIcon
                      icon={faMapLocation}
                      className="shrink-0 cursor-pointer opacity-75 hover:opacity-100"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        manager.focusMarkup(data.id);
                      }}
                    />
                    <FaXmark
                      className="shrink-0 cursor-pointer rounded p-0.5 text-lg opacity-75 hover:bg-red-500/50 hover:opacity-100"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        void manager.deleteMarkup(data.id);
                      }}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Inspector panel shown while creating a new draft Custom drawing or editing a selected one.
 * @returns Rendered style and action editor panel.
 */
export function CustomDrawingEditor() {
  const t = useTranslation();
  const [, forceUpdate] = useState(0);
  const [fontSizeDraft, setFontSizeDraft] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => forceUpdate((n) => n + 1);
    const onSelected = () => {
      setFontSizeDraft(null);
      refresh();
    };
    CustomMarkupsChangedEvent.on(refresh);
    CustomMarkupSelectedEvent.on(onSelected);
  }, []);

  const manager = getApp()?.getCustomMarkupsManager();
  if (!manager || !manager.isEnabled()) return null;

  const draftShape = manager.getDraftShape();
  const selected = manager.getSelectedMarkup();
  const isCreating = draftShape !== null;
  const isEditingNew = manager.isEditingNew();
  if (!isCreating && !selected) return null;

  const current = isCreating ? manager.getDraftStyle() : (manager.getEditDraft() ?? selected.getData());
  const shape = isCreating ? draftShape : selected.getData().shape;
  const allowedCoalitions = manager.getAllowedCoalitions();
  const error = manager.getLastError();
  const busy = manager.isBusy();
  const pointCount = manager.getDraftPointCount();
  const canSave = isCreating ? manager.isDraftReady() : true;

  /**
   * Apply a property change to the local create or edit draft preview (never sends to DCS until Save).
   * @param patch Partial style/content update.
   */
  const applyPatch = (patch: Partial<MarkupSpec>) => {
    if (isCreating) manager.setDraftStyle(patch);
    else manager.patchEditDraft(patch);
  };

  const coalitionLabel = (coal: MarkupCoalition) => {
    if (coal === 2) return t("Blue");
    if (coal === 1) return t("Red");
    return t("All");
  };

  const coalitionBtnClass = (coal: MarkupCoalition, active: boolean) => {
    if (!active) return "border-gray-600 bg-gray-800 text-gray-300 hover:bg-gray-700";
    if (coal === 2) return "border-blue-400 bg-blue-600 text-white";
    if (coal === 1) return "border-red-400 bg-red-600 text-white";
    return "border-gray-300 bg-gray-600 text-white";
  };

  const shapeHint = () => {
    if (!isCreating) {
      if (shape === "text") return t("Drag text to reposition, adjust text and style, then click Save.");
      return t("Drag handles to move or reshape. Click midpoint dots to add vertices; right-click a vertex to remove it. Click Save to apply.");
    }
    if (shape === "circle") return pointCount === 0 ? t("Click map to set circle center.") : t("Click map to set circle radius.");
    if (shape === "text") return t("Click map to place text.");
    if (shape === "polygon") return t("Click map to add vertices; double-click or press Esc to stop drawing ({count}/3+).").replace("{count}", String(pointCount));
    return t("Click map to add points; double-click or press Esc to stop drawing ({count}/2+).").replace("{count}", String(pointCount));
  };

  return (
    <div className="flex flex-col gap-4 px-6 py-4 text-gray-200">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-semibold">
          <FontAwesomeIcon icon={SHAPE_ICONS[shape]} />
          <span>{isCreating || isEditingNew ? t(`Draw ${shape}`) : selected.getDisplayName()}</span>
        </div>
        {!isCreating && !isEditingNew && selected && (
          <button
            type="button"
            disabled={busy}
            className="rounded-md bg-red-600 p-2 text-white hover:bg-red-500 disabled:opacity-50"
            onClick={() => void manager.deleteMarkup(selected.getId())}
          >
            <FaTrash />
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-start justify-between gap-2 rounded-md border border-amber-500/60 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
          <span>{error}</span>
          <FaXmark className="mt-0.5 shrink-0 cursor-pointer" onClick={() => manager.clearError()} />
        </div>
      )}

      {shapeHint() && <div className="text-xs text-gray-400">{shapeHint()}</div>}

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-gray-400">{t("Label (not shown in game)")}</span>
        <input
          type="text"
          value={current.name}
          placeholder={t("Optional name")}
          className="rounded-lg border border-gray-600 bg-gray-700 p-2 text-sm text-white"
          onChange={(ev) => applyPatch({ name: ev.currentTarget.value })}
        />
      </label>

      {shape === "text" && (
        <>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-gray-400">{t("Text")}</span>
            <textarea
              rows={2}
              value={current.text ?? ""}
              className="rounded-lg border border-gray-600 bg-gray-700 p-2 text-sm text-white"
              onChange={(ev) => applyPatch({ text: ev.currentTarget.value })}
            />
          </label>
          <div className="flex flex-col gap-1 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-gray-400">{t("Font size")}</span>
              <input
                type="number"
                min={8}
                max={72}
                value={fontSizeDraft ?? String(current.fontSize ?? 16)}
                className="w-20 rounded-lg border border-gray-600 bg-gray-700 p-1.5 text-sm text-white"
                onChange={(ev) => {
                  const raw = ev.currentTarget.value;
                  setFontSizeDraft(raw);
                  if (raw.trim() !== "") {
                    const n = Number(raw);
                    if (Number.isFinite(n) && n >= 8 && n <= 72) {
                      applyPatch({ fontSize: Math.round(n) });
                    }
                  }
                }}
                onBlur={() => {
                  const raw = fontSizeDraft;
                  setFontSizeDraft(null);
                  if (raw === null) return;
                  const n = Number(raw);
                  const clamped = Number.isFinite(n) && raw.trim() !== "" ? Math.max(8, Math.min(72, Math.round(n))) : 16;
                  applyPatch({ fontSize: clamped });
                }}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter") {
                    ev.currentTarget.blur();
                  }
                }}
              />
            </div>
            <input
              type="range"
              min={8}
              max={72}
              value={current.fontSize ?? 16}
              onChange={(ev) => {
                setFontSizeDraft(null);
                applyPatch({ fontSize: Number(ev.currentTarget.value) });
              }}
            />
          </div>
        </>
      )}

      <div className="flex flex-col gap-1.5 text-sm">
        <span className="text-gray-400">{t("Visibility")}</span>
        <div className="flex gap-2">
          {allowedCoalitions.map((coal) => (
            <button
              key={coal}
              type="button"
              className={`flex-1 rounded-md border px-2 py-1.5 text-xs font-medium ${coalitionBtnClass(coal, current.coalition === coal)}`}
              onClick={() => applyPatch({ coalition: coal })}
            >
              {coalitionLabel(coal)}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5 text-sm">
        <span className="text-gray-400">{shape === "text" ? t("Text color") : t("Color")}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {MARKUP_COLOR_PRESETS.map((preset) => (
            <button
              key={preset.hex}
              type="button"
              title={t(preset.label)}
              className="h-6 w-6 rounded-sm border border-gray-500 hover:scale-110"
              style={{ backgroundColor: preset.hex }}
              onClick={() => {
                const color: MarkupRgba = [preset.rgb[0], preset.rgb[1], preset.rgb[2], current.color[3]];
                const fillColor: MarkupRgba =
                  shape === "text"
                    ? [...current.fillColor] as MarkupRgba
                    : [preset.rgb[0], preset.rgb[1], preset.rgb[2], current.fillColor[3]];
                applyPatch({ color, fillColor });
              }}
            />
          ))}
          <input
            type="color"
            value={rgbFloatsToHex(current.color)}
            className="h-6 w-8 cursor-pointer rounded border border-gray-500 bg-transparent"
            onChange={(ev) => {
              const rgb = hexToRgbFloats(ev.currentTarget.value);
              const color: MarkupRgba = [rgb[0], rgb[1], rgb[2], current.color[3]];
              const fillColor: MarkupRgba =
                shape === "text"
                  ? [...current.fillColor] as MarkupRgba
                  : [rgb[0], rgb[1], rgb[2], current.fillColor[3]];
              applyPatch({ color, fillColor });
            }}
          />
        </div>
      </div>

      {shape === "text" && (
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="text-gray-400">{t("Background color")}</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {MARKUP_COLOR_PRESETS.map((preset) => (
              <button
                key={preset.hex}
                type="button"
                title={t(preset.label)}
                className="h-6 w-6 rounded-sm border border-gray-500 hover:scale-110"
                style={{ backgroundColor: preset.hex }}
                onClick={() => {
                  const fillColor: MarkupRgba = [preset.rgb[0], preset.rgb[1], preset.rgb[2], current.fillColor[3]];
                  applyPatch({ fillColor });
                }}
              />
            ))}
            <input
              type="color"
              value={rgbFloatsToHex(current.fillColor)}
              className="h-6 w-8 cursor-pointer rounded border border-gray-500 bg-transparent"
              onChange={(ev) => {
                const rgb = hexToRgbFloats(ev.currentTarget.value);
                const fillColor: MarkupRgba = [rgb[0], rgb[1], rgb[2], current.fillColor[3]];
                applyPatch({ fillColor });
              }}
            />
          </div>
        </div>
      )}

      {shape !== "text" && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-gray-400">{t("Border style")}</span>
          <select
            value={current.lineType}
            className="rounded-lg border border-gray-600 bg-gray-700 p-2 text-sm text-white"
            onChange={(ev) => applyPatch({ lineType: Number(ev.currentTarget.value) })}
          >
            {MARKUP_LINE_TYPES.map((lt) => (
              <option key={lt.id} value={lt.id}>
                {t(lt.label)}
              </option>
            ))}
          </select>
        </label>
      )}

      {(shape === "circle" || shape === "polygon" || shape === "arrow" || shape === "text") && (
        <label className="flex flex-col gap-1 text-sm">
          <div className="flex justify-between text-gray-400">
            <span>{shape === "text" ? t("Background opacity") : t("Fill opacity")}</span>
            <span>{Math.round(current.fillColor[3] * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(current.fillColor[3] * 100)}
            onChange={(ev) => {
              const alpha = Number(ev.currentTarget.value) / 100;
              const fillColor: MarkupRgba = [current.fillColor[0], current.fillColor[1], current.fillColor[2], alpha];
              applyPatch({ fillColor });
            }}
          />
        </label>
      )}

      <div className="flex gap-2 pt-2">
        <button
          type="button"
          disabled={busy || !canSave}
          className="flex-1 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-400 disabled:opacity-40"
          onClick={() => void (isCreating ? manager.finishDraft() : manager.saveEdit())}
        >
          {t("Save")}
        </button>
        <button
          type="button"
          disabled={busy}
          className="rounded-md bg-gray-700 px-3 py-2 text-sm text-gray-200 hover:bg-gray-600 disabled:opacity-40"
          onClick={() => {
            if (isCreating) {
              manager.cancelDraft();
              getApp().setState(OlympusState.DRAW, DrawSubState.NO_SUBSTATE);
            } else {
              manager.cancelEdit();
            }
          }}
        >
          {t("Cancel")}
        </button>
      </div>
    </div>
  );
}
