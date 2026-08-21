export const THEMES = [
  {
    id: "light",
    name: "Светлая",
    description: "Чистый белый интерфейс с синим акцентом",
    mode: "light",
    swatches: ["#f6f8fa", "#ffffff", "#0969da"],
    chart: {
      text: "#57606a",
      grid: "rgba(140, 149, 159, 0.22)",
      tooltipBg: "#ffffff",
      tooltipBorder: "#d0d7de",
      tooltipTitle: "#1f2328",
      tooltipBody: "#57606a",
    },
  },
  {
    id: "warm",
    name: "Песочная",
    description: "Тёплая бумажная палитра, мягче для глаз",
    mode: "light",
    swatches: ["#faf6f0", "#fffdf9", "#b45309"],
    chart: {
      text: "#7a6e5f",
      grid: "rgba(150, 133, 112, 0.22)",
      tooltipBg: "#fffdf9",
      tooltipBorder: "#e3d9cb",
      tooltipTitle: "#2b241d",
      tooltipBody: "#7a6e5f",
    },
  },
  {
    id: "arctic",
    name: "Арктика",
    description: "Холодная голубая гамма с бирюзовым акцентом",
    mode: "light",
    swatches: ["#eef5f9", "#ffffff", "#0e7490"],
    chart: {
      text: "#5b7c8d",
      grid: "rgba(94, 130, 148, 0.22)",
      tooltipBg: "#ffffff",
      tooltipBorder: "#cfe0ea",
      tooltipTitle: "#12232e",
      tooltipBody: "#5b7c8d",
    },
  },
  {
    id: "midnight",
    name: "Полночь",
    description: "Классическая тёмная тема в стиле GitHub",
    mode: "dark",
    swatches: ["#0d1117", "#161b22", "#58a6ff"],
    chart: {
      text: "#7f8a9d",
      grid: "rgba(120, 134, 153, 0.13)",
      tooltipBg: "#161b22",
      tooltipBorder: "#303946",
      tooltipTitle: "#f3f4f6",
      tooltipBody: "#b7c0ce",
    },
  },
  {
    id: "graphite",
    name: "Графит",
    description: "Глубокий угольный фон с холодными акцентами",
    mode: "dark",
    swatches: ["#14161a", "#1c1f24", "#8ab4f8"],
    chart: {
      text: "#9aa0a6",
      grid: "rgba(154, 160, 166, 0.14)",
      tooltipBg: "#22262c",
      tooltipBorder: "#3a4048",
      tooltipTitle: "#e8eaed",
      tooltipBody: "#b0b6bd",
    },
  },
];

export const DEFAULT_THEME = "light";

export function getTheme(id) {
  return THEMES.find((theme) => theme.id === id) || THEMES[0];
}

export function readStoredTheme() {
  try {
    const stored = window.localStorage.getItem("weekflow-theme");
    if (stored && getTheme(stored)) return stored;
  } catch {
    // приватный режим — берём тему по умолчанию
  }
  return DEFAULT_THEME;
}

export function storeTheme(id) {
  try {
    window.localStorage.setItem("weekflow-theme", id);
  } catch {
    // приватный режим — тема просто не запомнится
  }
}
