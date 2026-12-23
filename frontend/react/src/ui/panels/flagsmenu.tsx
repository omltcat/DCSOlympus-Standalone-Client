import React, { useEffect, useRef, useState } from "react";
import { faCheck, faPen, faPlus, faRotateRight, faTrash, faXmark } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { GAME_MASTER, OlympusState } from "../../constants/constants";
import { CommandModeOptionsChangedEvent } from "../../events";
import { getApp } from "../../olympusapp";
import { fetchFlagValues, loadStoredFlags, saveStoredFlags, updateFlagValue } from "../../other/flagsclient";
import { useTranslation } from "../language";
import { Menu } from "./components/menu";

/**
 * Game-Master-only panel for inspecting and updating DCS mission user flags strictly on demand.
 * The global flag watch list is persisted in browser localStorage with zero background polling.
 * @param props Menu visibility and close handler.
 * @returns Rendered Flags panel.
 */
export function FlagsMenu(props: { open: boolean; onClose: () => void }) {
  const t = useTranslation();
  const [commandMode, setCommandMode] = useState<string>(
    () => getApp()?.getMissionManager()?.getCommandModeOptions()?.commandMode ?? ""
  );
  const [flags, setFlags] = useState<string[]>(() => loadStoredFlags());
  const [values, setValues] = useState<Record<string, number>>({});
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [adding, setAdding] = useState(false);
  const [newFlagName, setNewFlagName] = useState("");
  const newFlagInputRef = useRef<HTMLInputElement | null>(null);

  const [editingName, setEditingName] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [savingName, setSavingName] = useState<string | null>(null);
  const editInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    CommandModeOptionsChangedEvent.on((options) => {
      setCommandMode(options.commandMode);
    });
  }, []);

  // Automatically close the panel if the user switches away from Game Master while it is open.
  useEffect(() => {
    if (props.open && commandMode !== "" && commandMode !== GAME_MASTER) {
      getApp().setState(OlympusState.IDLE);
    }
  }, [props.open, commandMode]);

  useEffect(() => {
    if (adding) {
      newFlagInputRef.current?.focus();
    }
  }, [adding]);

  // Attach a non-passive wheel listener to the active edit box so scrolling adjusts the
  // non-negative numeric value without scrolling the panel or zooming the Leaflet map.
  useEffect(() => {
    const input = editInputRef.current;
    if (!editingName || !input) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
      const delta = ev.deltaY < 0 ? 1 : -1;
      setEditDraft((prev) => {
        const parsed = Number(prev);
        const current = prev.trim() !== "" && Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
        const next = Math.max(0, Math.round((current + delta) * 1000) / 1000);
        return String(next);
      });
    };
    input.addEventListener("wheel", onWheel, { passive: false });
    return () => input.removeEventListener("wheel", onWheel);
  }, [editingName]);

  useEffect(() => {
    if (editingName) {
      editInputRef.current?.focus();
      editInputRef.current?.select();
    }
  }, [editingName]);

  /**
   * Fetch current DCS values for one flag row.
   * @param name Flag name to query.
   */
  async function refreshOne(name: string): Promise<void> {
    setError(null);
    setLoadingMap((prev) => ({ ...prev, [name]: true }));
    try {
      const fetched = await fetchFlagValues([name]);
      if (name in fetched) {
        setValues((prev) => ({ ...prev, [name]: fetched[name] }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingMap((prev) => ({ ...prev, [name]: false }));
    }
  }

  /**
   * Fetch current DCS values for every flag in the watch list in a single round-trip.
   */
  async function refreshAll(): Promise<void> {
    if (flags.length === 0 || refreshingAll) return;
    setError(null);
    setRefreshingAll(true);
    try {
      const fetched = await fetchFlagValues(flags);
      setValues((prev) => ({ ...prev, ...fetched }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRefreshingAll(false);
    }
  }

  /**
   * Add a trimmed unique flag name to localStorage and immediately fetch its value once.
   */
  function handleConfirmAdd(): void {
    const trimmed = newFlagName.trim();
    if (!trimmed) return;
    if (flags.includes(trimmed)) {
      setNewFlagName("");
      setAdding(false);
      void refreshOne(trimmed);
      return;
    }
    const next = [...flags, trimmed];
    setFlags(next);
    saveStoredFlags(next);
    setNewFlagName("");
    setAdding(false);
    void refreshOne(trimmed);
  }

  /**
   * Remove a flag from the local watch list without modifying the flag in DCS.
   * @param name Flag name to remove.
   */
  function handleRemove(name: string): void {
    const next = flags.filter((f) => f !== name);
    setFlags(next);
    saveStoredFlags(next);
    setValues((prev) => {
      const copy = { ...prev };
      delete copy[name];
      return copy;
    });
    if (editingName === name) {
      setEditingName(null);
      setEditDraft("");
    }
  }

  /**
   * Enter edit mode for one flag row, unlocking its numeric input box.
   * @param name Flag name to edit.
   */
  function startEdit(name: string): void {
    setError(null);
    setEditingName(name);
    setEditDraft(name in values ? String(values[name]) : "0");
  }

  /**
   * Discard pending edits and lock the input box.
   */
  function cancelEdit(): void {
    setEditingName(null);
    setEditDraft("");
  }

  /**
   * Validate and persist the edited non-negative numeric value to DCS.
   * @param name Flag name to save.
   */
  async function saveEdit(name: string): Promise<void> {
    const trimmed = editDraft.trim();
    const num = Number(trimmed);
    if (trimmed === "" || !Number.isFinite(num) || num < 0) {
      setError(t("Value must be a non-negative number."));
      return;
    }
    setError(null);
    setSavingName(name);
    try {
      const confirmed = await updateFlagValue(name, num);
      setValues((prev) => ({ ...prev, [name]: confirmed }));
      setEditingName(null);
      setEditDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingName(null);
    }
  }

  return (
    <Menu
      title={t("Flags")}
      open={props.open}
      showBackButton={false}
      onClose={props.onClose}
      wiki={() => (
        <div className="no-scrollbar flex h-full flex-col gap-2 overflow-auto p-4 text-gray-400">
          <h2 className="mb-2 font-bold text-gray-200">{t("Flags menu")}</h2>
          <div>
            {t("View and edit DCS mission user flags during a running mission. Flag values update only when you click a refresh button.")}
          </div>
          <h2 className="my-2 font-bold text-gray-200">{t("Managing flags")}</h2>
          <div>
            {t("Click 'Add flag' to add a flag name or number to your list. Use the top-right refresh icon to refresh all flags at once, or the refresh icon on a row to update a single flag.")}
          </div>
          <div>
            {t("Removing a flag only removes it from your list and does not affect the flag in-game. Unset flags and flags set to 0 both show as 0.")}
          </div>
          <h2 className="my-2 font-bold text-gray-200">{t("Editing values")}</h2>
          <div>
            {t("Click the edit icon on a row to unlock its value box. Enter a non-negative number or use the mouse wheel to adjust by 1, then click the check mark (or press Enter) to apply it in-game, or click the cross (or press Esc) to cancel.")}
          </div>
        </div>
      )}
    >
      <div className="flex flex-col gap-3 p-4 text-sm text-gray-200">
        {/* Top toolbar: Add (+) on left, Refresh all on right aligned with row refresh icons */}
        <div className="flex items-center justify-between gap-2 pr-2.5">
          <button
            type="button"
            title={t("Add flag")}
            aria-label={t("Add flag")}
            className="flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-400"
            onClick={() => {
              setAdding((prev) => !prev);
              setNewFlagName("");
            }}
          >
            <FontAwesomeIcon icon={faPlus} />
            <span>{t("Add flag")}</span>
          </button>

          <button
            type="button"
            title={t("Refresh all flags")}
            aria-label={t("Refresh all flags")}
            disabled={flags.length === 0 || refreshingAll}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-olympus-600 text-sm text-white hover:bg-olympus-500 disabled:opacity-40"
            onClick={() => void refreshAll()}
          >
            <FontAwesomeIcon icon={faRotateRight} spin={refreshingAll} />
          </button>
        </div>

        {/* Inline add-flag input row */}
        {adding && (
          <div className="flex items-center gap-1.5 rounded-md bg-olympus-200/20 p-2">
            <input
              ref={newFlagInputRef}
              type="text"
              value={newFlagName}
              placeholder={t("Flag name")}
              aria-label={t("Flag name")}
              className="min-w-0 flex-1 rounded-md border border-gray-600 bg-gray-700 px-2.5 py-1.5 text-sm text-white focus:border-blue-500 focus:outline-none"
              onChange={(ev) => setNewFlagName(ev.currentTarget.value)}
              onKeyDown={(ev) => {
                if (ev.key === "Enter") {
                  ev.preventDefault();
                  ev.stopPropagation();
                  handleConfirmAdd();
                } else if (ev.key === "Escape") {
                  ev.preventDefault();
                  ev.stopPropagation();
                  setAdding(false);
                  setNewFlagName("");
                }
              }}
            />
            <button
              type="button"
              title={t("Save")}
              aria-label={t("Save")}
              disabled={!newFlagName.trim()}
              className="rounded-md bg-blue-600 px-2.5 py-1.5 text-white hover:bg-blue-500 disabled:opacity-40"
              onClick={handleConfirmAdd}
            >
              <FontAwesomeIcon icon={faCheck} />
            </button>
            <button
              type="button"
              title={t("Cancel")}
              aria-label={t("Cancel")}
              className="rounded-md bg-gray-700 px-2.5 py-1.5 text-gray-200 hover:bg-gray-600"
              onClick={() => {
                setAdding(false);
                setNewFlagName("");
              }}
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="flex items-start justify-between gap-2 rounded-md border border-amber-500/60 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
            <span>{error}</span>
            <FontAwesomeIcon
              icon={faXmark}
              className="mt-0.5 shrink-0 cursor-pointer"
              onClick={() => setError(null)}
            />
          </div>
        )}

        {/* Flag rows */}
        {flags.length === 0 ? (
          <div className="py-4 text-center text-xs text-gray-400">
            {t("No flags added yet. Click + to add a flag.")}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {flags.map((name) => {
              const isEditing = editingName === name;
              const isLoading = Boolean(loadingMap[name]) || refreshingAll;
              const isSaving = savingName === name;
              const displayValue = isEditing ? editDraft : name in values ? String(values[name]) : "";

              return (
                <div
                  key={name}
                  className="flex items-center gap-1.5 rounded-md bg-olympus-200/20 px-2.5 py-2"
                >
                  <button
                    type="button"
                    title={t("Remove flag")}
                    aria-label={t("Remove flag")}
                    disabled={isSaving}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-red-500/50 hover:text-white disabled:opacity-40"
                    onClick={() => handleRemove(name)}
                  >
                    <FontAwesomeIcon icon={faTrash} />
                  </button>

                  <div className="min-w-0 flex-1 truncate text-gray-100" title={name}>
                    {name}
                  </div>

                  <input
                    ref={isEditing ? editInputRef : undefined}
                    type="text"
                    inputMode="decimal"
                    readOnly={!isEditing}
                    disabled={isSaving}
                    value={displayValue}
                    placeholder="—"
                    aria-label={t("Flag value")}
                    className={`w-20 shrink-0 rounded-md border px-2 py-1 text-right text-sm focus:outline-none ${
                      isEditing
                        ? "border-blue-500 bg-gray-700 text-white"
                        : "cursor-default border-gray-600 bg-gray-800/70 text-gray-300"
                    }`}
                    onChange={(ev) => {
                      if (!isEditing) return;
                      const raw = ev.currentTarget.value;
                      if (/^\d*(\.\d*)?$/.test(raw)) {
                        setEditDraft(raw);
                      }
                    }}
                    onKeyDown={(ev) => {
                      if (!isEditing) return;
                      if (["-", "+", "e", "E"].includes(ev.key)) {
                        ev.preventDefault();
                      } else if (ev.key === "Enter") {
                        ev.preventDefault();
                        ev.stopPropagation();
                        void saveEdit(name);
                      } else if (ev.key === "Escape") {
                        ev.preventDefault();
                        ev.stopPropagation();
                        cancelEdit();
                      }
                    }}
                  />

                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        title={t("Save")}
                        aria-label={t("Save")}
                        disabled={isSaving}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white hover:bg-blue-500 disabled:opacity-40"
                        onClick={() => void saveEdit(name)}
                      >
                        <FontAwesomeIcon icon={faCheck} />
                      </button>
                      <button
                        type="button"
                        title={t("Cancel")}
                        aria-label={t("Cancel")}
                        disabled={isSaving}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-gray-700 text-gray-200 hover:bg-gray-600 disabled:opacity-40"
                        onClick={cancelEdit}
                      >
                        <FontAwesomeIcon icon={faXmark} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        title={t("Edit flag")}
                        aria-label={t("Edit flag")}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-300 hover:bg-white/10 hover:text-white"
                        onClick={() => startEdit(name)}
                      >
                        <FontAwesomeIcon icon={faPen} />
                      </button>
                      <button
                        type="button"
                        title={t("Refresh flag")}
                        aria-label={t("Refresh flag")}
                        disabled={isLoading}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-gray-300 hover:bg-white/10 hover:text-white disabled:opacity-40"
                        onClick={() => void refreshOne(name)}
                      >
                        <FontAwesomeIcon icon={faRotateRight} spin={Boolean(loadingMap[name])} />
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Menu>
  );
}
