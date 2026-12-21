import { Check, Palette } from "lucide-react";
import {
  POST_THEMES,
  getPostThemeClass,
  getPostThemeLabel,
  normalizePostTheme,
} from "../postThemes.js";

export default function PostThemePicker({
  value,
  onChange,
  disabled = false,
  idPrefix = "post-theme",
}) {
  const selected = normalizePostTheme(value);

  return (
    <div className="post-theme-picker">
      <div className="post-theme-picker-head">
        <span className="post-theme-picker-label">
          <Palette size={14} aria-hidden="true" />
          Background color
        </span>
        <span className="post-theme-picker-current" aria-live="polite">
          {getPostThemeLabel(selected)}
        </span>
      </div>

      <div
        className="post-theme-swatches"
        role="group"
        aria-label="Post background color"
      >
        {POST_THEMES.map((theme) => {
          const isSelected = selected === theme.id;

          return (
            <button
              key={theme.id}
              id={`${idPrefix}-${theme.id}`}
              type="button"
              className={[
                "post-theme-swatch",
                getPostThemeClass(theme.id),
                theme.signature && "is-signature",
                isSelected && "is-selected",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => onChange(theme.id)}
              aria-pressed={isSelected}
              aria-label={`${theme.label} background`}
              title={theme.label}
              disabled={disabled}
            >
              {isSelected && <Check size={15} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
