import { useTranslation } from "../language";
import React, { useEffect, useState } from "react";
import { InfoPopupEvent, type InfoMessage } from "../../events";
import { theatreKey } from "../../map/dcsaccurate";
import catalog from "../../map/terrain.json";

/**
 * @param message A notification or a unit action nested inside it.
 * @param t Translator for the current interface language.
 * @returns Localized text with callsigns, coordinates and numbers inserted verbatim.
 */
function formatNotice(message: InfoMessage, t: ReturnType<typeof useTranslation>): string {
  const { template, values } = message;
  return t(template).replace(/\{(\w+)\}/g, (token, field: string) => {
    const value = values[field];
    if (value === undefined) return token;
    if (typeof value === "object") return formatNotice(value, t);
    const raw = String(value);
    if (field === "theatre") {
      const key = theatreKey(raw);
      const name = catalog.maps.find(([id]) => id === key)?.[1] ?? `notice:theatre:${key}`;
      const translated = t(name);
      return translated === name ? raw : translated;
    }
    if (field === "speedType" && raw === "CAS") return t(raw, "speed");
    if (["speedType", "altitudeType", "operateAs"].includes(field)) return t(raw);
    // The same value can mean different things for ROE and radar use.
    if (["roe", "alarm", "reaction", "emissions", "active", "roads"].includes(field)) {
      const key = `notice:${field}:${raw}`;
      const label = t(key);
      return label === key ? raw : label;
    }
    return raw;
  });
}

export function InfoBar(props: {}) {
  const t = useTranslation();
  const [messages, setMessages] = useState<InfoMessage[]>([]);

  useEffect(() => {
    InfoPopupEvent.on((messages) => setMessages([...messages]));
  }, []);

  return (
    <div className={`absolute left-[50%] top-16`}>
      {messages.slice(Math.max(0, messages.length - 4), Math.max(0, messages.length)).map((message, idx) => {
        return (
          <div
            key={idx}
            className={`
              absolute w-[250px] translate-x-[-50%] gap-2 rounded-full
              bg-olympus-800/90 px-4 py-2 text-center text-sm text-white
              shadow-md backdrop-blur-lg backdrop-grayscale
              sm:w-fit sm:text-nowrap
            `}
            style={{ top: `${idx * 20}px` }}
          >
            {formatNotice(message, t)}
          </div>
        );
      })}
    </div>
  );
}
