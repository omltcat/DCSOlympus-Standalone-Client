import React, { createContext, useContext, useEffect, useState } from "react";
import chinese from "./zh-CN.json";

type Language = "en" | "zh-CN";
type Context = "mission" | "speed" | "effect" | "server" | "deployment";
const storageKey = "olympus.ui.language";
const labels = new Map(Object.entries(chinese));
const defaultLanguage: Language = "zh-CN";
const LanguageContext = createContext<Language>(defaultLanguage);
const ChangeLanguage = createContext<React.Dispatch<Language> | null>(null);

/** @returns The saved language, defaulting to Simplified Chinese without a valid preference. */
function savedLanguage(): Language {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved === "en" || saved === "zh-CN" ? saved : defaultLanguage;
  } catch {
    return defaultLanguage;
  }
}

/**
 * Keep the active session mounted when the user changes language.
 * @param props.children Website components sharing this preference.
 * @returns The same component tree with the current language available.
 */
export function LanguageProvider({ children }: React.PropsWithChildren) {
  const [language, setLanguage] = useState(savedLanguage);
  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem(storageKey, language);
    } catch {
      // Private browsing can restrict storage. The in-memory choice still works.
    }
  }, [language]);

  return (
    <LanguageContext.Provider value={language}>
      <ChangeLanguage.Provider value={setLanguage}>{children}</ChangeLanguage.Provider>
    </LanguageContext.Provider>
  );
}

/**
 * Translate only explicit interface labels. A separate mission lookup keeps custom
 * roles such as "Login" intact even when they match an unrelated control.
 * @param english Original label or role supplied by Olympus.
 * @param context Meaning of a label shared by several controls.
 * @returns The translated label, falling back to the original text.
 */
function translateChinese(english: string, context?: Context): string {
  const label = labels.get(context ? `${context}:${english}` : english);
  if (label !== undefined) return label;
  if (context) return english;

  const group = /^Hotgroup (\d+) \((Select only|Add to|Set|Select also)\)$/.exec(english);
  if (group) return `快捷编组 ${group[1]}（${translateChinese(group[2])}）`;
  return english;
}

/**
 * @param english Original website text.
 * @returns The unchanged label in English mode.
 */
function originalLabel(english: string): string {
  return english;
}

/** @returns A display-only translator that follows the language selection. */
export function useTranslation(): typeof translateChinese {
  return useContext(LanguageContext) === "zh-CN" ? translateChinese : originalLabel;
}

/**
 * @param props.labelClassName Styles only the caption beside the dropdown.
 * @returns A language picker that remains readable in either language.
 */
export function LanguagePicker({ labelClassName }: { labelClassName?: string }) {
  const language = useContext(LanguageContext);
  const change = useContext(ChangeLanguage);
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span className={labelClassName}>{language === "en" ? "Language" : "界面语言"}</span>
      <select
        className="rounded-md border border-gray-500 bg-white px-3 py-1 text-gray-900 dark:bg-gray-700 dark:text-white"
        value={language}
        onChange={(event) => change?.(event.currentTarget.value === "zh-CN" ? "zh-CN" : "en")}
      >
        <option lang="en" value="en">English</option>
        <option lang="zh-CN" value="zh-CN">简体中文</option>
      </select>
    </label>
  );
}
