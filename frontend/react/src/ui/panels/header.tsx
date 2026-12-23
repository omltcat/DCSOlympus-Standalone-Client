import { isFiddleUiEnabled, isSrsUiEnabled } from "../../other/clientfeatures";
import { useTranslation } from "../language";
import { faCompass } from "@fortawesome/free-regular-svg-icons";
import { faBorderAll, faCamera, faDesktop, faDrawPolygon, faFlag, faObjectGroup, faSkull, faTerminal, faTriangleExclamation, faVolumeHigh, faWifi } from "@fortawesome/free-solid-svg-icons";
import React, { useEffect, useRef, useState } from "react";
import { FaCheck, FaRedo, FaSpinner } from "react-icons/fa";
import { FaChevronLeft, FaChevronRight, FaFloppyDisk } from "react-icons/fa6";
import {
  AudioManagerState,
  BLUE_COMMANDER,
  COMMAND_MODE_OPTIONS_DEFAULTS,
  GAME_MASTER,
  MAP_HIDDEN_TYPES_DEFAULTS,
  MAP_OPTIONS_DEFAULTS,
  RED_COMMANDER,
} from "../../constants/constants";
import {
  AudioManagerStateChangedEvent,
  CommandModeOptionsChangedEvent,
  ConfigLoadedEvent,
  EnabledCommandModesChangedEvent,
  HiddenTypesChangedEvent,
  MapOptionsChangedEvent,
  MapSourceChangedEvent,
  SessionDataChangedEvent,
  SessionDataSavedEvent,
} from "../../events";
import { OlympusConfig } from "../../interfaces";
import { getApp, IP, VERSION } from "../../olympusapp";
import { DCS_ACCURATE, DCS_LOCAL, hasLocalMap } from "../../map/dcsaccurate";
import catalog from "../../map/terrain.json";
import { Modal } from "../modals/components/modal";
import { FaDownload } from "react-icons/fa6";
import { createPortal } from "react-dom";
import { OlDropdown, OlDropdownItem } from "../components/oldropdown";
import { OlExpandingTooltip } from "../components/olexpandingtooltip";
import {
  olButtonsVisibilityAirbase,
  olButtonsVisibilityAircraft,
  olButtonsVisibilityDcs,
  olButtonsVisibilityGroundunit,
  olButtonsVisibilityGroundunitSam,
  olButtonsVisibilityHelicopter,
  olButtonsVisibilityHuman,
  olButtonsVisibilityNavyunit,
  olButtonsVisibilityOlympus,
} from "../components/olicons";
import { OlLabelToggle } from "../components/ollabeltoggle";
import { OlLockStateButton, OlRoundStateButton, OlStateButton } from "../components/olstatebutton";

const mapFolder = decodeURIComponent(document.querySelector<HTMLMetaElement>('meta[name="olympus-maps"]')?.dataset.folder ?? "");

/**
 * @param props Availability of the current mission's archive in the portable client.
 * @returns The toolbar button and Olympus download dialog.
 */
function MapDownloads({ available }: { available: boolean }) {
  const t = useTranslation();
  const [open, setOpen] = useState(false);
  const title = t("Download Offline Map");
  return (
    <>
      <button type="button" aria-label={title} title={available ? title : t("Current map not installed")}
        className="relative my-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-700 text-gray-100 hover:bg-gray-600"
        onClick={() => setOpen(true)}>
        <FaDownload />
        {!available && (
          <span className="absolute right-0 top-0 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-xs font-bold text-white">!</span>
        )}
      </button>
      {createPortal(
        <Modal open={open} size="tall" onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-4 text-gray-200">
            <h1 className="text-3xl font-semibold">{title}</h1>
            <div className="flex flex-col gap-1 text-sm">
              <span>{t("With DCS Map (Local), panning and zooming load imagery from your computer without repeated online downloads.")}</span>
              <span>{t("Save the PMTiles files in this folder")}</span>
              <code className="select-text break-all rounded-md bg-olympus-900 px-3 py-2 text-white">{mapFolder}</code>
              <span>{t("Keep the original filenames. Restart the client and refresh the browser after downloading.")}</span>
            </div>
            <div className="divide-y divide-gray-700 text-sm">
              {catalog.maps.map(([key, name, file]) => (
                <div key={key} className="flex items-center gap-3 py-1.5">
                  <span className="flex-1">{t(name)}</span>
                  {hasLocalMap(key) && <FaCheck className="text-green-400" title={t("Installed")} />}
                  <a href={catalog.base + file} target="_blank" rel="noreferrer" className="select-text text-blue-300 hover:underline">{file}</a>
                </div>
              ))}
            </div>
          </div>
        </Modal>, document.body
      )}
    </>
  );
}

export function Header() {
  const t = useTranslation();
  const [mapHiddenTypes, setMapHiddenTypes] = useState(MAP_HIDDEN_TYPES_DEFAULTS);
  const [mapOptions, setMapOptions] = useState(MAP_OPTIONS_DEFAULTS);
  const [mapSource, setMapSource] = useState("");
  const [localAvailable, setLocalAvailable] = useState(false);
  const [mapSources, setMapSources] = useState([] as string[]);
  const [scrolledLeft, setScrolledLeft] = useState(true);
  const [scrolledRight, setScrolledRight] = useState(false);
  const [audioState, setAudioState] = useState(AudioManagerState.STOPPED);
  const [commandModeOptions, setCommandModeOptions] = useState(COMMAND_MODE_OPTIONS_DEFAULTS);
  const [savingSessionData, setSavingSessionData] = useState(false);
  const [latestVersion, setLatestVersion] = useState("");
  const [isLatestVersion, setIsLatestVersion] = useState(false);
  const [isBetaVersion, setIsBetaVersion] = useState(false);
  const [isDevVersion, setIsDevVersion] = useState(false);
  const [enabledCommandModes, setEnabledCommandModes] = useState([] as string[]);
  const [loadingNewCommandMode, setLoadingNewCommandMode] = useState(false);
  const fiddleUiEnabled = isFiddleUiEnabled();
  const [fiddleStatus, setFiddleStatus] = useState({
    allowed: false,
    mission: { running: false, port: 12080, error: null as string | null },
    gui: { running: false, port: 12081, error: null as string | null },
  });
  const [fiddlePending, setFiddlePending] = useState({ mission: false, gui: false });

  const unitViewTypesFilter = {
    aircraft: olButtonsVisibilityAircraft,
    helicopter: olButtonsVisibilityHelicopter,
    "groundunit-sam": olButtonsVisibilityGroundunitSam,
    groundunit: olButtonsVisibilityGroundunit,
    navyunit: olButtonsVisibilityNavyunit,
    airbase: olButtonsVisibilityAirbase,
    dead: faSkull,
  };

  useEffect(() => {
    HiddenTypesChangedEvent.on((hiddenTypes) => setMapHiddenTypes({ ...hiddenTypes }));
    MapOptionsChangedEvent.on((mapOptions) => {
      setMapOptions({ ...mapOptions });
    });
    MapSourceChangedEvent.on((source) => {
      setMapSource(source);
      setLocalAvailable(getApp().getMap().hasLocalTerrain());
    });
    const refreshFiddleStatus = () => {
      if (!fiddleUiEnabled) return;
      fetch("/client/fiddle")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && data.mission && data.gui) setFiddleStatus(data);
        })
        .catch(() => {});
    };

    ConfigLoadedEvent.on((config: OlympusConfig) => {
      // Timeout needed to make sure the map configuration has updated
      window.setTimeout(() => {
        var sources = Object.keys(getApp().getMap().getMirrors()).concat(getApp().getMap().getLayers());
        setMapSources(sources);
      }, 200);
      refreshFiddleStatus();
    });
    CommandModeOptionsChangedEvent.on((commandModeOptions) => {
      setCommandModeOptions(commandModeOptions);
      setLoadingNewCommandMode(false);
    });
    SessionDataChangedEvent.on(() => setSavingSessionData(true));
    SessionDataSavedEvent.on(() => setSavingSessionData(false));
    EnabledCommandModesChangedEvent.on((enabledCommandModes) => setEnabledCommandModes(enabledCommandModes));
    AudioManagerStateChangedEvent.on((state) => setAudioState(state as AudioManagerState));

    refreshFiddleStatus();

    // Portable clients display their bundled version without polling GitHub.
    if (import.meta.env.MODE === "portable") return;
    /* Check if we are running the latest version */
    const request = new Request("https://raw.githubusercontent.com/Pax1601/DCSOlympus/main/version.json");
    fetch(request)
      .then((response) => {
        if (response.status === 200) {
          return response.json();
        } else {
          throw new Error("Error connecting to Github to retrieve latest version");
        }
      })
      .then((res) => {
        setLatestVersion(res["version"]);

        if (VERSION.includes("{OLYMPUS_VERSION_NUMBER}")) {
          console.log("OLYMPUS_VERSION_NUMBER is not set. Skipping version check.");
          setIsDevVersion(true);
        } else {
          setIsDevVersion(false);

          /* Check if the new version is newer than the current one */
          /* Extract the version numbers */
          const currentVersion = VERSION.replace("v", "").split(".");
          const newVersion = res["version"].replace("v", "").split(".");

          setIsBetaVersion(true);
          setIsLatestVersion(true);

          /* Compare the version numbers */
          for (var i = 0; i < currentVersion.length; i++) {
            if (parseInt(newVersion[i]) > parseInt(currentVersion[i])) {
              setIsLatestVersion(false);
            }
          }

          /* Check if this is a beta version checking if this version is newer */
          for (var i = 0; i < currentVersion.length; i++) {
            if (parseInt(newVersion[i]) < parseInt(currentVersion[i])) {
              setIsBetaVersion(false);
            }
          }
        }
      });
  }, []);

  /* Initialize the "scroll" position of the element */
  var scrollRef = useRef(null);
  useEffect(() => {
    if (scrollRef.current) onScroll(scrollRef.current);
  });

  function onScroll(el) {
    const sl = el.scrollLeft;
    const sr = el.scrollWidth - el.scrollLeft - el.clientWidth;

    sl < 1 && !scrolledLeft && setScrolledLeft(true);
    sl > 1 && scrolledLeft && setScrolledLeft(false);

    sr < 1 && !scrolledRight && setScrolledRight(true);
    sr > 1 && scrolledRight && setScrolledRight(false);
  }

  /**
   * Toggle one local portable-client DCS Fiddle proxy listener on or off.
   * @param target Target DCS Lua environment port to toggle ("mission" or "gui").
   */
  function toggleFiddleProxy(target: "mission" | "gui") {
    if (fiddlePending[target]) return;
    setFiddlePending((prev) => ({ ...prev, [target]: true }));
    fetch("/client/fiddle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target, enabled: !fiddleStatus[target].running }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (data && data.mission && data.gui) setFiddleStatus(data);
      })
      .catch(() => {})
      .finally(() => setFiddlePending((prev) => ({ ...prev, [target]: false })));
  }

  function unitTypeFilterClickHandler(event: MouseEvent, entryName: string) {
    if (event.ctrlKey) {
      const hiddenTypes = getApp().getMap().getHiddenTypes();
      const isAnyTypeHidden = Object.keys(unitViewTypesFilter).some((entryName) => hiddenTypes[entryName] === true);

      if (isAnyTypeHidden && !mapHiddenTypes[entryName]) {
        // If we ctrl+click an already displayed unit type, we show every unit type
        Object.keys(unitViewTypesFilter).forEach((entryName) => {
          getApp().getMap().setHiddenType(entryName, false);
        });
        return;
      }

      Object.entries(unitViewTypesFilter)
        .map((ut) => ut[0])
        .filter((utName) => utName !== entryName)
        .forEach((utName) => getApp().getMap().setHiddenType(utName, true));

      getApp().getMap().setHiddenType(entryName, false);
    } else {
      getApp().getMap().setHiddenType(entryName, !mapHiddenTypes[entryName]);
    }
  }

  return (
    <div
      className={`
        relative z-10 flex w-full gap-4 border-gray-200 bg-gray-300 px-3
        align-center
        dark:border-gray-800 dark:bg-olympus-900
      `}
      onWheel={(e) => {
        if (scrollRef.current) {
          if (e.deltaY > 0) (scrollRef.current as HTMLElement).scrollLeft += 100;
          else (scrollRef.current as HTMLElement).scrollLeft -= 100;
        }
      }}
    >
      <img src="images/icon.png" className={`my-auto h-10 w-10 rounded-md p-0`}></img>
      {!scrolledLeft && (
        <FaChevronLeft
          className={`
            absolute left-14 h-full w-6 rounded-lg px-2 py-3.5 text-gray-200
            dark:bg-olympus-900
          `}
        />
      )}
      <div
        className={`
          my-2 flex w-full items-center gap-3 overflow-x-scroll no-scrollbar
        `}
        onScroll={(ev) => onScroll(ev.target)}
        ref={scrollRef}
      >
        <div
          className={`
            mr-auto hidden flex-none flex-row items-center justify-start gap-2
            lg:flex
          `}
        >
          {import.meta.env.MODE !== "portable" && <div className="mr-2 flex flex-col items-start">
            <div
              className={`
                pt-1 text-xs text-gray-800
                dark:text-gray-400
              `}
            >
              {t("Connected to")}
            </div>
            <div
              className={`
                flex items-center justify-center gap-2 text-sm font-extrabold
                text-gray-800
                dark:text-gray-200
              `}
            >
              {IP}
            </div>
          </div>}
          <div className="w-8">
            {savingSessionData ? (
              <div className="text-white">
                <FaSpinner className={`animate-spin text-2xl`} />
              </div>
            ) : (
              <div className={`relative text-white`}>
                <FaFloppyDisk className={`absolute -top-3 text-2xl`} />
                <FaCheck
                  className={`
                    absolute left-[9px] top-[-6px] text-2xl text-olympus-900
                  `}
                />
                <FaCheck className={`absolute left-3 top-0 text-green-500`} />
              </div>
            )}
          </div>
          {import.meta.env.MODE === "portable" ? (
            <div className="text-gray-400">{VERSION}</div>
          ) : isDevVersion ? (
            <div className={`text-gray-400`}>{t("Development build")}</div>
          ) : (
            <>
              <div>
                {!isLatestVersion && (
                  <div className={`animate-pulse text-gray-400`}>
                    <span className={`font-bold`}>{t("New version available:")}</span> {latestVersion}
                  </div>
                )}
              </div>
              <div>{!isBetaVersion && <div className={`text-gray-400`}>{t("beta version")}</div>}</div>
            </>
          )}
        </div>

        {commandModeOptions.commandMode === GAME_MASTER && (
          <div
            className={`
              flex h-full rounded-md border-2 border-transparent bg-olympus-600
              px-4 text-gray-200
              ${
                enabledCommandModes.length > 1
                  ? `
                    cursor-pointer
                    hover:bg-olympus-400
                  `
                  : ""
              }
            `}
            onClick={() => {
              if (enabledCommandModes.length > 1) {
                let blueCommandModeIndex = enabledCommandModes.indexOf(BLUE_COMMANDER);
                let redCommandModeIndex = enabledCommandModes.indexOf(RED_COMMANDER);
                if (blueCommandModeIndex >= 0) getApp().getServerManager().setActiveCommandMode(BLUE_COMMANDER);
                else if (redCommandModeIndex >= 0) getApp().getServerManager().setActiveCommandMode(RED_COMMANDER);
                setLoadingNewCommandMode(true);
              }
            }}
          >
            <span className="my-auto text-nowrap font-bold">{t("Game Master")}</span>
            {enabledCommandModes.length > 1 && (
              <>
                {loadingNewCommandMode ? <FaSpinner className={`
                  my-auto ml-2 animate-spin text-white
                `} /> : <FaRedo className={`my-auto ml-2 text-gray-200`} />}
              </>
            )}
          </div>
        )}
        {commandModeOptions.commandMode === BLUE_COMMANDER && (
          <div
            className={`
              ${
                enabledCommandModes.length > 1
                  ? `
                    cursor-pointer
                    hover:bg-blue-500
                  `
                  : ""
              }
              flex h-full rounded-md border-2 border-transparent bg-blue-600
              px-4 text-gray-200
            `}
            onClick={() => {
              if (enabledCommandModes.length > 1) {
                let gameMasterCommandModeIndex = enabledCommandModes.indexOf(GAME_MASTER);
                let redCommandModeIndex = enabledCommandModes.indexOf(RED_COMMANDER);
                if (redCommandModeIndex >= 0) getApp().getServerManager().setActiveCommandMode(RED_COMMANDER);
                else if (gameMasterCommandModeIndex >= 0) getApp().getServerManager().setActiveCommandMode(GAME_MASTER);
                setLoadingNewCommandMode(true);
              }
            }}
          >
            <span className="my-auto text-nowrap font-bold">{t("BLUE Commander")}</span>
            {enabledCommandModes.length > 1 && (
              <>
                {loadingNewCommandMode ? (
                  <FaSpinner className={`
                    my-auto ml-2 animate-spin text-gray-200
                  `} />
                ) : (
                  <FaRedo className={`my-auto ml-2 text-gray-200`} />
                )}
              </>
            )}
          </div>
        )}
        {commandModeOptions.commandMode === RED_COMMANDER && (
          <div
            className={`
              flex h-full
              ${
                enabledCommandModes.length > 1
                  ? `
                    cursor-pointer
                    hover:bg-red-500
                  `
                  : ""
              }
              rounded-md border-2 border-transparent bg-red-600 px-4
              text-gray-200
            `}
            onClick={() => {
              if (enabledCommandModes.length > 1) {
                let gameMasterCommandModeIndex = enabledCommandModes.indexOf(GAME_MASTER);
                let blueCommandModeIndex = enabledCommandModes.indexOf(BLUE_COMMANDER);
                if (gameMasterCommandModeIndex >= 0) getApp().getServerManager().setActiveCommandMode(GAME_MASTER);
                else if (blueCommandModeIndex >= 0) getApp().getServerManager().setActiveCommandMode(BLUE_COMMANDER);
                setLoadingNewCommandMode(true);
              }
            }}
          >
            <span className="my-auto text-nowrap font-bold">{t("RED Commander")}</span>
            {enabledCommandModes.length > 1 && (
              <>
                {loadingNewCommandMode ? (
                  <FaSpinner className={`my-auto ml-2 animate-spin text-gray-200`} />
                ) : (
                  <FaRedo className={`my-auto ml-2 text-gray-200`} />
                )}
              </>
            )}
          </div>
        )}
        <div className={`flex h-fit flex-row items-center justify-start gap-1`}>
          <OlLockStateButton
            checked={!mapOptions.protectDCSUnits}
            onClick={() => {
              getApp().getMap().setOption("protectDCSUnits", !mapOptions.protectDCSUnits);
            }}
            tooltip={() => (
              <OlExpandingTooltip
                title={t("Lock/unlock protected units")}
                content={
                  <>
                    <p>
                      {t("By default, Mission Editor units are protected from being commanded or deleted. This option allows you to unlock them, so they can be commanded or deleted like any other unit.")}{" "}
                    </p>
                    <p>{t("If units are protected, you will still be able to control them, but a prompt will be shown to require your confirmation.")} </p>
                    <p>{t("Once a unit has been commanded, it will be unlocked and will become an Olympus unit, completely abandoning its previuos mission.")} </p>
                  </>
                }
              />
            )}
          />
          {isSrsUiEnabled() && <OlRoundStateButton
            checked={audioState === AudioManagerState.RUNNING}
            onClick={() => {
              audioState === AudioManagerState.RUNNING ? getApp().getAudioManager().stop() : getApp().getAudioManager().start();
            }}
            className={
              audioState === AudioManagerState.ERROR
                ? `animate-pulse !border-red-500 !text-red-500`
                : ""
            }
            tooltip={() => (
              <OlExpandingTooltip
                title={t("Enable/disable audio")}
                content={
                  <>
                    <p>{t("If this option is enabled, you will be able to access the radio and audio features of DCS Olympus.")} </p>
                    <p>{t("For this to work, a SRS Server need to be installed and running on the same machine on which the DCS Olympus server is running.")}</p>
                    <p>
                      {t("For security reasons, this feature will only work if a secure connection (i.e., using https) is established with the server. It is also suggested to use Google Chrome for optimal compatibility.")}{" "}
                    </p>
                  </>
                }
              />
            )}
            icon={faVolumeHigh}
          />}
          {fiddleUiEnabled && fiddleStatus.allowed && (
            <>
              <OlRoundStateButton
                checked={fiddleStatus.mission.running}
                onClick={() => toggleFiddleProxy("mission")}
                className={
                  !fiddleStatus.mission.running && fiddleStatus.mission.error
                    ? `!border-amber-500 !text-amber-400`
                    : ""
                }
                tooltip={() => (
                  <OlExpandingTooltip
                    title={t("DCS Fiddle proxy (Mission)")}
                    content={
                      <>
                        <p>{`127.0.0.1:${fiddleStatus.mission.port}`}</p>
                        <p>{fiddleStatus.mission.running ? t("Fiddle proxy is listening.") : t("Fiddle proxy is stopped.")}</p>
                        {fiddleStatus.mission.error && <p className="text-amber-400">{fiddleStatus.mission.error}</p>}
                      </>
                    }
                  />
                )}
                icon={faTerminal}
              />
              <OlRoundStateButton
                checked={fiddleStatus.gui.running}
                onClick={() => toggleFiddleProxy("gui")}
                className={
                  !fiddleStatus.gui.running && fiddleStatus.gui.error
                    ? `!border-amber-500 !text-amber-400`
                    : ""
                }
                tooltip={() => (
                  <OlExpandingTooltip
                    title={t("DCS Fiddle proxy (GUI)")}
                    content={
                      <>
                        <p>{`127.0.0.1:${fiddleStatus.gui.port}`}</p>
                        <p>{fiddleStatus.gui.running ? t("Fiddle proxy is listening.") : t("Fiddle proxy is stopped.")}</p>
                        {fiddleStatus.gui.error && <p className="text-amber-400">{fiddleStatus.gui.error}</p>}
                      </>
                    }
                  />
                )}
                icon={faDesktop}
              />
            </>
          )}
        </div>
        <div className={`h-8 w-0 border-l-[2px] border-gray-700`}></div>
        <div className={`flex h-fit flex-row items-center justify-start gap-1`}>
          {Object.entries({
            human: olButtonsVisibilityHuman,
            olympus: olButtonsVisibilityOlympus,
            dcs: olButtonsVisibilityDcs,
          }).map((entry) => {
            return (
              <OlRoundStateButton
                key={entry[0]}
                onClick={() => {
                  getApp().getMap().setHiddenType(entry[0], !mapHiddenTypes[entry[0]]);
                }}
                checked={!mapHiddenTypes[entry[0]]}
                icon={entry[1]}
                tooltip={t("Hide/show " + entry[0] + " units")}
              />
            );
          })}
        </div>
        <div className={`h-8 w-0 border-l-[2px] border-gray-700`}></div>
        <div className={`flex h-fit flex-row items-center justify-start gap-1`}>
          <OlRoundStateButton
            onClick={() => getApp().getMap().setHiddenType("blue", !mapHiddenTypes["blue"])}
            checked={!mapHiddenTypes["blue"]}
            icon={faFlag}
            className={"!text-blue-500"}
            tooltip={t("Hide/show blue units")}
          />
          <OlRoundStateButton
            onClick={() => getApp().getMap().setHiddenType("red", !mapHiddenTypes["red"])}
            checked={!mapHiddenTypes["red"]}
            icon={faFlag}
            className={"!text-red-500"}
            tooltip={t("Hide/show red units")}
          />
          <OlRoundStateButton
            onClick={() => getApp().getMap().setHiddenType("neutral", !mapHiddenTypes["neutral"])}
            checked={!mapHiddenTypes["neutral"]}
            icon={faFlag}
            className={"!text-gray-500"}
            tooltip={t("Hide/show neutral units")}
          />
        </div>
        <div className={`h-8 w-0 border-l-[2px] border-gray-700`}></div>
        <div className={`flex h-fit flex-row items-center justify-start gap-1`}>
          {Object.entries(unitViewTypesFilter).map((entry) => {
            return (
              <OlRoundStateButton
                key={entry[0]}
                onClick={(event) => unitTypeFilterClickHandler(event, entry[0])}
                checked={!mapHiddenTypes[entry[0]]}
                icon={entry[1]}
                tooltip={() => {
                  return (
                    <OlExpandingTooltip
                      title={t("Hide/show " + entry[0] + " units.")}
                      content={
                        <>
                          <p>{t("Tip: holding ctrl key while clicking will hide other unit categories.")}</p>
                          <p>{t("To show all units again, hold ctrl while clicking a displayed unit category.")}</p>
                        </>
                      }
                    />
                  );
                }}
              />
            );
          })}
        </div>
        <div className={`h-8 w-0 border-l-[2px] border-gray-700`}></div>
        <div className={`flex h-fit flex-row items-center justify-start gap-1`}>
          <OlRoundStateButton
            icon={faDrawPolygon}
            checked={mapOptions.showMissionDrawings}
            onClick={() => {
              getApp().getMap().setOption("showMissionDrawings", !mapOptions.showMissionDrawings);
            }}
            tooltip={() => (
              <OlExpandingTooltip
                title={t("Hide/Show mission drawings")}
                content={t("To filter the visibile drawings and change their opacity, use the drawings menu on the left sidebar.")}
              />
            )}
          />
          <OlRoundStateButton
            icon={faCompass}
            checked={mapOptions.showMissionNavpoints}
            onClick={() => {
              getApp().getMap().setOption("showMissionNavpoints", !mapOptions.showMissionNavpoints);
            }}
            tooltip={() => (
              <OlExpandingTooltip
                title={t("Hide/Show mission Navpoints")}
                content={t("To filter the visibile Navpoints and change their opacity, use the Navpoints section of the Mission Drawings menu on the left sidebar.")}
              />
            )}
          />
          <OlRoundStateButton
            onClick={() => getApp().getMap().setOption("showUnitsEngagementRings", !mapOptions.showUnitsEngagementRings)}
            checked={mapOptions.showUnitsEngagementRings}
            icon={faTriangleExclamation}
            className={""}
            tooltip={t("Hide/show units engagement rings")}
          />
          <OlRoundStateButton
            onClick={() => getApp().getMap().setOption("showUnitsAcquisitionRings", !mapOptions.showUnitsAcquisitionRings)}
            checked={mapOptions.showUnitsAcquisitionRings}
            icon={faWifi}
            className={""}
            tooltip={t("Hide/show units acquisition rings")}
          />
          <OlRoundStateButton
            onClick={() => getApp().getMap().setOption("clusterGroundUnits", !mapOptions.clusterGroundUnits)}
            checked={mapOptions.clusterGroundUnits}
            icon={faObjectGroup}
            className={""}
            tooltip={t("Enable/disable ground unit clustering")}
          />
          <OlRoundStateButton
            onClick={() => getApp().getMap().setOption("showMGRSGrid", !mapOptions.showMGRSGrid)}
            checked={mapOptions.showMGRSGrid}
            icon={faBorderAll}
            className={""}
            tooltip={t("Hide/show MGRS grid")}
          />
        </div>

        <OlLabelToggle
          toggled={mapOptions.cameraPluginMode === "map"}
          leftLabel={t("Live")}
          rightLabel={t("Map")}
          onClick={() => {
            getApp()
              .getMap()
              .setOption("cameraPluginMode", mapOptions.cameraPluginMode === "live" ? "map" : "live");
          }}
          tooltip={() => (
            <OlExpandingTooltip
              title={t("Switch between live and map camera")}
              content={t("When the camera plugin is enabled, you can switch between the live camera view and the map view. These are equivalent to the F9 and F10 views in DCS.")}
            />
          )}
        />
        <OlStateButton
          checked={mapOptions.cameraPluginEnabled}
          icon={faCamera}
          onClick={() => {
            getApp().getMap().setOption("cameraPluginEnabled", !mapOptions.cameraPluginEnabled);
          }}
          tooltip={() => (
            <OlExpandingTooltip
              title={t("Activate/deactivate camera plugin")}
              content={t("The camera plugin allows to tie the position of the map to the position of the camera in DCS. This is useful to check exactly how things look from the players perspective. Check the in-game wiki for more information.")} //TODO add link to wiki
            />
          )}
        />
        <OlDropdown label={mapSource === DCS_ACCURATE ? "DCS Map (PMTiles)" : mapSource} className="w-60">
          <OlDropdownItem disabled={!localAvailable} onClick={() => getApp().getMap().setLayerName(DCS_LOCAL, true)}>
            {DCS_LOCAL}
          </OlDropdownItem>
          <OlDropdownItem onClick={() => getApp().getMap().setLayerName(DCS_ACCURATE, true)}>
            DCS Map (PMTiles)
          </OlDropdownItem>
          {mapSources.map((source) => {
            return (
              <OlDropdownItem key={source} onClick={() => getApp().getMap().setLayerName(source, true)}>
                <div className="truncate">{source}</div>
              </OlDropdownItem>
            );
          })}
        </OlDropdown>
      </div>
      {!scrolledRight && (
        <FaChevronRight
          className={`
            absolute ${mapFolder ? "right-14" : "right-0"} h-full w-6 rounded-lg px-2 py-3.5 text-gray-200
            dark:bg-olympus-900
          `}
        />
      )}
      {mapFolder && <MapDownloads available={localAvailable} />}
    </div>
  );
}
