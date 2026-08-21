import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export const DEFAULT_SETTINGS = {
  cpm: 0.04,
  rpm: 4.5,
  usd_rate: 84,
  executor_share: 20,
};

export const PLAN_STAGES = ["voiceover", "waiting", "done"];

export function normalizePlanStatus(status) {
  return PLAN_STAGES.includes(status) ? status : "voiceover";
}

export const DEFAULT_CHANNELS = [
  { id: "channel-1", name: "Канал 1" },
  { id: "channel-2", name: "Канал 2" },
  { id: "channel-3", name: "Канал 3" },
];

export const OWNER_MEMBER = {
  id: "member-owner",
  name: "Иглобрюх",
  color: "#8b5cf6",
  is_owner: true,
};

export const LOCAL_STORAGE_KEY = "weekflow-workspace-v1";

function localId(prefix) {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createDefaultWorkspace(weekStart) {
  return {
    weekStart,
    members: [{ ...OWNER_MEMBER }],
    channels: DEFAULT_CHANNELS.map((channel) => ({ ...channel })),
    plan: [],
    views: [],
    videos: [],
    settings: { id: "local-settings", ...DEFAULT_SETTINGS },
  };
}

export function readCachedWorkspace(weekStart) {
  const fallback = createDefaultWorkspace(weekStart);

  try {
    const stored = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "null");
    const week = stored?.weeks?.[weekStart];
    const storedMembers = Array.isArray(stored?.members) ? stored.members : [];
    const members = storedMembers.some((member) => member.is_owner)
      ? storedMembers
      : [{ ...OWNER_MEMBER }, ...storedMembers];

    return {
      weekStart,
      members: members.length ? members : fallback.members,
      channels: Array.isArray(stored?.channels) && stored.channels.length
        ? stored.channels
        : fallback.channels,
      plan: (week?.plan || []).map((entry) => ({
        ...entry,
        status: normalizePlanStatus(entry.status),
      })),
      views: week?.views || [],
      videos: week?.videos || [],
      settings: { ...DEFAULT_SETTINGS, ...(stored?.settings || {}) },
    };
  } catch {
    return fallback;
  }
}

export function writeCachedWorkspace(workspace) {
  try {
    const stored = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || "null") || {};
    const weeks = stored.weeks || {};

    localStorage.setItem(
      LOCAL_STORAGE_KEY,
      JSON.stringify({
        members: workspace.members,
        channels: workspace.channels,
        settings: workspace.settings,
        weeks: {
          ...weeks,
          [workspace.weekStart]: {
            plan: workspace.plan,
            views: workspace.views,
            videos: workspace.videos,
          },
        },
      }),
    );
  } catch {
    // Private browsing or blocked storage should not prevent planner use.
  }
}

export function createLocalMember(name, color) {
  return {
    id: localId("member"),
    name,
    color,
    is_owner: false,
  };
}

export function createLocalChannel(name) {
  return {
    id: localId("channel"),
    name,
  };
}