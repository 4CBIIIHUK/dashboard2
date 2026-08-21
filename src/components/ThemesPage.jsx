import { Check, Palette } from "lucide-react";
import { THEMES } from "../lib/themes";

function ThemePreview({ theme }) {
  const [bg, panel, accent] = theme.swatches;
  const isLight = theme.mode === "light";
  const textColor = isLight ? "#1f2328" : "#e7edf5";
  const mutedColor = isLight ? "#6e7781" : "#8a97a9";
  const chipText = isLight ? "#54606c" : "#cfd9e6";
  const bubbleBg = isLight ? "rgba(20, 30, 45, 0.08)" : "rgba(255,255,255,0.1)";

  return (
    <div className="theme-preview" style={{ backgroundColor: bg }}>
      <div className="theme-preview-row">
        <span className="theme-preview-chip" style={{ backgroundColor: accent }} />
        <span
          className="theme-preview-text"
          style={{ color: chipText, backgroundColor: bubbleBg }}
        >
          Видео в работе
        </span>
      </div>
      <div className="theme-preview-card" style={{ backgroundColor: panel, border: `1px solid ${accent}33` }}>
        <span className="theme-preview-line" style={{ backgroundColor: accent, opacity: 0.62 }} />
        <span className="theme-preview-title-text" style={{ color: textColor }}>План недели</span>
        <div className="theme-preview-users" style={{ color: mutedColor }}>
          <span className="theme-preview-avatar" style={{ backgroundColor: accent }} />
          Иглобрюх · 12 видео
        </div>
      </div>
    </div>
  );
}

export default function ThemesPage({ activeTheme, onSelectTheme }) {
  return (
    <main className="page-container themes-page">
      <section className="page-intro">
        <div className="intro-copy">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            Оформление <span>/</span> персонализация
          </div>
          <h1>Темы</h1>
          <p>
            Выберите оформление рабочего пространства. Тема применяется мгновенно
            и сохраняется в этом браузере — для каждого участника команды отдельно.
          </p>
        </div>
        <div className="week-navigator">
          <div className="week-navigator-label">
            <Palette size={16} />
            <span>Доступно тем</span>
            <strong>{THEMES.length}</strong>
          </div>
        </div>
      </section>

      <section className="section-panel" style={{ padding: 22 }}>
        <div className="themes-grid">
          {THEMES.map((theme) => {
            const isActive = theme.id === activeTheme;
            return (
              <button
                key={theme.id}
                className={`theme-card${isActive ? " active" : ""}`}
                onClick={() => onSelectTheme(theme.id)}
                aria-pressed={isActive}
              >
                <ThemePreview theme={theme} />
                <div className="theme-meta">
                  <div className="theme-meta-top">
                    <span className="theme-name">{theme.name}</span>
                    {isActive ? (
                      <span className="theme-badge theme-active-badge">
                        <Check size={9} /> активна
                      </span>
                    ) : (
                      <span className="theme-badge">{theme.mode === "light" ? "светлая" : "тёмная"}</span>
                    )}
                  </div>
                  <p className="theme-description">{theme.description}</p>
                </div>
              </button>
            );
          })}
        </div>

        <p className="themes-note">
          Совет: светлые темы («Светлая», «Песочная», «Арктика») комфортнее при дневном
          свете, тёмные («Полночь», «Графит») — для вечерней работы. Диаграммы на странице
          «Доход» автоматически подстраиваются под выбранную палитру.
        </p>
      </section>
    </main>
  );
}
