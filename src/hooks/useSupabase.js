import { useCallback, useEffect, useState } from "react";
import {
  isSupabaseConfigured,
  normalizePlanStatus,
  readCachedWorkspace,
  supabase,
} from "../lib/supabase";

async function loadCloudWorkspace(weekStart) {
  const [membersResult, channelsResult, planResult, viewsResult, settingsResult] =
    await Promise.all([
      supabase.from("members").select("*").order("created_at", { ascending: true }),
      supabase.from("channels").select("*").order("created_at", { ascending: true }),
      supabase.from("week_plan").select("*").eq("week_start", weekStart),
      supabase.from("views").select("*").eq("week_start", weekStart),
      supabase.from("settings").select("*").limit(1).maybeSingle(),
    ]);

  const failed = [
    membersResult,
    channelsResult,
    planResult,
    viewsResult,
    settingsResult,
  ].find((result) => result.error);

  if (failed?.error) {
    throw failed.error;
  }

  let videosData = [];
  const videosResult = await supabase
    .from("videos")
    .select("*")
    .eq("week_start", weekStart)
    .order("created_at", { ascending: true });
  if (videosResult.error) {
    console.warn("Таблица videos недоступна, выполните supabase/schema.sql:", videosResult.error.message);
  } else {
    videosData = videosResult.data || [];
  }

  return {
    weekStart,
    members: membersResult.data || [],
    channels: channelsResult.data || [],
    plan: (planResult.data || []).map((entry) => ({
      ...entry,
      status: normalizePlanStatus(entry.status),
    })),
    views: viewsResult.data || [],
    videos: videosData,
    settings: settingsResult.data,
  };
}

export function useSupabase(weekStart) {
  const [workspace, setWorkspace] = useState(null);
  const [syncStatus, setSyncStatus] = useState("loading");

  const reload = useCallback(async () => {
    if (!supabase || !isSupabaseConfigured) {
      setWorkspace(readCachedWorkspace(weekStart));
      setSyncStatus("offline");
      return;
    }

    try {
      const nextWorkspace = await loadCloudWorkspace(weekStart);
      setWorkspace(nextWorkspace);
      setSyncStatus("online");
    } catch (error) {
      console.warn("Supabase is unavailable, using local cache.", error);
      setWorkspace(readCachedWorkspace(weekStart));
      setSyncStatus("error");
    }
  }, [weekStart]);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!supabase || !isSupabaseConfigured) {
        if (active) {
          setWorkspace(readCachedWorkspace(weekStart));
          setSyncStatus("offline");
        }
        return;
      }

      try {
        const nextWorkspace = await loadCloudWorkspace(weekStart);
        if (active) {
          setWorkspace(nextWorkspace);
          setSyncStatus("online");
        }
      } catch (error) {
        console.warn("Supabase is unavailable, using local cache.", error);
        if (active) {
          setWorkspace(readCachedWorkspace(weekStart));
          setSyncStatus("error");
        }
      }
    }

    setWorkspace(null);
    setSyncStatus("loading");
    load();

    return () => {
      active = false;
    };
  }, [weekStart]);

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) return undefined;

    const channel = supabase
      .channel(`weekflow-${weekStart}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "members" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "channels" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "week_plan" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "views" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "videos" }, reload)
      .on("postgres_changes", { event: "*", schema: "public", table: "settings" }, reload)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [reload, weekStart]);

  return {
    workspace,
    syncStatus,
    reload,
    isCloudConfigured: isSupabaseConfigured,
  };
}
