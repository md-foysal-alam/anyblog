import { useCallback, useEffect, useState } from "react";
import { KEYS, RANGES } from "../constants.js";
import { readPrefs, writeJson } from "../utils.js";

const VALID_SORTS = new Set(["hot", "new", "top", "rising", "best", "for you"]);
const VALID_VIEWS = new Set(["card", "compact"]);
const VALID_RANGES = new Set(RANGES.map((r) => r.value));
const PREFS_VERSION = 2;

const DEFAULTS = {
  version: PREFS_VERSION,
  sortBy: "for you",
  view: "card",
  range: "week",
  language: "",
  minRead: 0,
  hideRead: false,
  onlyCovers: false,
};

function sanitize(raw) {
  const stored = raw && typeof raw === "object" ? raw : {};
  const prefs = { ...DEFAULTS, ...stored };
  // One-time upgrade: older saved preferences defaulted to "hot". Move
  // returning readers to the personalized feed while keeping their other
  // choices (view, filters, language).
  if (stored.version !== PREFS_VERSION) prefs.sortBy = "for you";
  if (!VALID_SORTS.has(prefs.sortBy)) prefs.sortBy = DEFAULTS.sortBy;
  if (!VALID_VIEWS.has(prefs.view)) prefs.view = DEFAULTS.view;
  if (!VALID_RANGES.has(prefs.range)) prefs.range = DEFAULTS.range;
  prefs.version = PREFS_VERSION;
  prefs.minRead = Math.max(0, Number(prefs.minRead) || 0);
  prefs.hideRead = Boolean(prefs.hideRead);
  prefs.onlyCovers = Boolean(prefs.onlyCovers);
  prefs.language = String(prefs.language || "");
  return prefs;
}

export default function useFeedPrefs() {
  const [prefs, setPrefs] = useState(() => sanitize(readPrefs()));

  useEffect(() => {
    writeJson(KEYS.prefs, prefs);
  }, [prefs]);

  const setSortBy = useCallback((value) => {
    if (!VALID_SORTS.has(value)) return;
    setPrefs((prev) => ({ ...prev, sortBy: value }));
  }, []);

  const setView = useCallback((value) => {
    if (!VALID_VIEWS.has(value)) return;
    setPrefs((prev) => ({ ...prev, view: value }));
  }, []);

  const setRange = useCallback((value) => {
    if (!VALID_RANGES.has(value)) return;
    setPrefs((prev) => ({ ...prev, range: value }));
  }, []);

  const setLanguage = useCallback((value) => {
    setPrefs((prev) => ({ ...prev, language: String(value || "") }));
  }, []);

  const setMinRead = useCallback((value) => {
    setPrefs((prev) => ({
      ...prev,
      minRead: Math.max(0, Number(value) || 0),
    }));
  }, []);

  const setHideRead = useCallback((value) => {
    setPrefs((prev) => ({ ...prev, hideRead: Boolean(value) }));
  }, []);

  const setOnlyCovers = useCallback((value) => {
    setPrefs((prev) => ({ ...prev, onlyCovers: Boolean(value) }));
  }, []);

  const resetAdvanced = useCallback(() => {
    setPrefs((prev) => ({
      ...prev,
      language: DEFAULTS.language,
      minRead: DEFAULTS.minRead,
      hideRead: DEFAULTS.hideRead,
      onlyCovers: DEFAULTS.onlyCovers,
    }));
  }, []);

  return {
    ...prefs,
    setSortBy,
    setView,
    setRange,
    setLanguage,
    setMinRead,
    setHideRead,
    setOnlyCovers,
    resetAdvanced,
  };
}
