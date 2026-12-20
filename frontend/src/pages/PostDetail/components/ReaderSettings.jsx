export default function ReaderSettings({
  showSettings, setShowSettings, settingsRef, theme, updateSettings, fontSize, fontFamily,
}) {
  return (
    <div className="reader-settings-floating" ref={settingsRef}>
      {showSettings && (
        <div className="reader-settings-panel" role="group" aria-label="Reading settings">
          <div className="settings-group">
            <span className="settings-label">Theme</span>
            <div className="settings-options">
              <button type="button" className={`reader-opt ${theme === "dark" ? "active" : ""}`}
                onClick={() => updateSettings({ theme: "dark" })} title="Dark mode"
                aria-pressed={theme === "dark"}>🌙</button>
              <button type="button" className={`reader-opt ${theme === "light" ? "active" : ""}`}
                onClick={() => updateSettings({ theme: "light" })} title="Light mode"
                aria-pressed={theme === "light"}>☀️</button>
            </div>
          </div>
          <div className="settings-group">
            <span className="settings-label">Font size</span>
            <div className="settings-options">
              {[["17px", "A-", "Small text"], ["19px", "A", "Normal text"], ["22px", "A+", "Large text"]]
                .map(([value, label, title]) => (
                <button key={value} type="button"
                  className={`reader-opt ${fontSize === value ? "active" : ""}`}
                  onClick={() => updateSettings({ readerFontSize: value })}
                  title={title} aria-pressed={fontSize === value}>{label}</button>
              ))}
            </div>
          </div>
          <div className="settings-group">
            <span className="settings-label">Font style</span>
            <div className="settings-options">
              <button type="button"
                className={`reader-opt ${fontFamily === "var(--font-serif)" ? "active" : ""}`}
                onClick={() => updateSettings({ readerFontFamily: "serif" })}
                style={{ fontFamily: "var(--font-serif)" }}
                aria-pressed={fontFamily === "var(--font-serif)"}>Serif</button>
              <button type="button"
                className={`reader-opt ${fontFamily === "var(--font-sans)" ? "active" : ""}`}
                onClick={() => updateSettings({ readerFontFamily: "sans" })}
                style={{ fontFamily: "var(--font-sans)" }}
                aria-pressed={fontFamily === "var(--font-sans)"}>Sans</button>
            </div>
          </div>
        </div>
      )}
      <button type="button" className="settings-toggle-btn"
        onClick={() => setShowSettings((c) => !c)}
        title={showSettings ? "Close reading settings" : "Reading settings"}
        aria-label={showSettings ? "Close reading settings" : "Open reading settings"}
        aria-expanded={showSettings}>
        {showSettings ? "✕" : "Aa"}
      </button>
    </div>
  );
}