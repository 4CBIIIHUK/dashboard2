function abortableFetch(url, timeout = 12000, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

export function normalizeUrl(url) {
  const trimmed = String(url || "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function extractYouTubeId(url) {
  try {
    const parsed = new URL(normalizeUrl(url));
    const host = parsed.hostname.replace(/^www\./i, "");
    if (host === "youtu.be" || host.endsWith(".youtu.be")) {
      const id = parsed.pathname.slice(1).split("/")[0];
      return id && id.length >= 8 ? id : null;
    }
    if (host === "youtube.com" || host.endsWith(".youtube.com")) {
      const param = parsed.searchParams.get("v");
      if (param) return param;
      const match = parsed.pathname.match(/\/(shorts|embed|live|v)\/([A-Za-z0-9_-]{6,})/);
      if (match) return match[2];
    }
  } catch {
    return null;
  }
  return null;
}

export function canonicalVideoUrl(url) {
  const normalized = normalizeUrl(url);
  const ytId = extractYouTubeId(normalized);
  if (ytId) return `https://www.youtube.com/watch?v=${ytId}`;
  return normalized;
}

export function safeHttpUrl(url) {
  try {
    const parsed = new URL(canonicalVideoUrl(url));
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.href;
  } catch {
    return "";
  }
}

export function youtubeThumbnail(id) {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

function decodeEntities(text) {
  if (typeof text !== "string") return text;
  const el = document.createElement("textarea");
  el.innerHTML = text;
  return el.value.trim();
}

function extractJsonAssignment(html, name) {
  const startMark = html.indexOf(name);
  if (startMark < 0) return null;
  const brace = html.indexOf("{", startMark);
  if (brace < 0) return null;

  let depth = 0;
  let inString = false;
  let escape = false;
  const limit = Math.min(html.length, brace + 2_000_000);

  for (let i = brace; i < limit; i += 1) {
    const ch = html[i];
    if (inString) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === "\"") inString = false;
      continue;
    }
    if (ch === "\"") {
      inString = true;
      continue;
    }
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(brace, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

export function parseHumanizedCount(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? Math.round(raw) : null;
  const text = String(raw ?? "").replace(/\u00a0/g, " ").trim();
  if (!text) return null;

  const compact = text.toLowerCase().replace(/\s+/g, "");
  const match = compact.match(
    /(\d+(?:[.,]\d+)?)(тысяч(?:а|и|у)?|тыс\.?|миллионов|миллиона|миллион|млн\.?|миллиардов|миллиарда|миллиард|млрд\.?|[kкмбbt])?/,
  );
  if (!match) {
    const digits = text.replace(/[^\d]/g, "");
    return digits ? parseInt(digits, 10) : null;
  }

  let value = parseFloat(match[1].replace(",", "."));
  const suffix = match[2] || "";
  if (/^(k|к|т|тыс|тысяч)/i.test(suffix)) value *= 1e3;
  else if (/^(млрд|миллиард|b|б)/i.test(suffix)) value *= 1e9;
  else if (/^(m|млн|миллион)/i.test(suffix)) value *= 1e6;
  return Number.isFinite(value) ? Math.round(value) : null;
}

function parsePlayerResponse(html) {
  const playerResponse = extractJsonAssignment(html, "ytInitialPlayerResponse");
  const vd = playerResponse?.videoDetails;
  if (!vd) return null;

  const thumbnail = vd.thumbnail?.thumbnails?.at?.(-1)?.url || null;
  let duration = null;
  if (vd.lengthSeconds) {
    const total = Number(vd.lengthSeconds);
    const hours = Math.floor(total / 3600);
    const mm = Math.floor((total % 3600) / 60);
    const ss = total % 60;
    duration = hours
      ? `${hours}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`
      : `${mm}:${String(ss).padStart(2, "0")}`;
  }

  return {
    title: vd.title ? decodeEntities(vd.title) : null,
    channel: vd.author ? decodeEntities(vd.author) : null,
    views: vd.viewCount != null && vd.viewCount !== "" ? Number(vd.viewCount) : null,
    thumbnail,
    duration,
  };
}

function parseViewsFromInitialData(html) {
  const data = extractJsonAssignment(html, "ytInitialData");
  if (!data) return null;

  const visit = (node) => {
    if (!node || typeof node !== "object") return null;
    const renderer = node.videoViewCountRenderer;
    if (renderer) {
      const fromText = parseHumanizedCount(renderer.viewCount?.simpleText || renderer.shortViewCount?.simpleText);
      if (fromText != null) return fromText;
      const extra = renderer.extraShortViewCount?.simpleText;
      const parsedExtra = parseHumanizedCount(extra);
      if (parsedExtra != null) return parsedExtra;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = visit(item);
        if (found != null) return found;
      }
      return null;
    }
    for (const value of Object.values(node)) {
      if (value && typeof value === "object") {
        const found = visit(value);
        if (found != null) return found;
      }
    }
    return null;
  };

  return visit(data);
}

async function fetchViewsViaRyd(ytId) {
  try {
    const res = await abortableFetch(
      `https://returnyoutubedislikeapi.com/votes?videoId=${encodeURIComponent(ytId)}`,
      8000,
    );
    if (!res.ok) return null;
    const data = await res.json();
    const views = Number(data?.viewCount);
    return Number.isFinite(views) ? views : null;
  } catch {
    return null;
  }
}

async function fetchTitleViaOEmbed(watchUrl) {
  const targets = [
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`,
    `https://noembed.com/embed?url=${encodeURIComponent(watchUrl)}`,
  ];
  for (const target of targets) {
    try {
      const res = await abortableFetch(target, 8000);
      if (!res.ok) continue;
      const data = await res.json();
      if (data && data.title) {
        return {
          title: data.title,
          channel: data.author_name || null,
          thumbnail: data.thumbnail_url || null,
        };
      }
    } catch {
      // следующий источник
    }
  }
  return null;
}

async function fetchViaInnertube(ytId) {
  const endpoint = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false";
  const proxies = [
    `https://corsproxy.io/?url=${encodeURIComponent(endpoint)}`,
    `https://api.allorigins.win/raw?url=${encodeURIComponent(endpoint)}`,
  ];
  const body = JSON.stringify({
    videoId: ytId,
    context: { client: { clientName: "WEB", clientVersion: "2.20240101.00.00", hl: "ru" } },
  });

  for (const proxy of proxies) {
    try {
      const res = await abortableFetch(proxy, 11000, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      if (!res.ok) continue;
      const data = await res.json();
      const vd = data?.videoDetails;
      if (!vd) continue;
      return {
        title: vd.title ? decodeEntities(vd.title) : null,
        channel: vd.author ? decodeEntities(vd.author) : null,
        views: vd.viewCount != null && vd.viewCount !== "" ? Number(vd.viewCount) : null,
        duration: vd.lengthSeconds
          ? (() => {
              const total = Number(vd.lengthSeconds);
              const mm = Math.floor(total / 60);
              return `${mm}:${String(total % 60).padStart(2, "0")}`;
            })()
          : null,
        thumbnail: vd.thumbnail?.thumbnails?.at?.(-1)?.url || null,
      };
    } catch {
      // следующий прокси
    }
  }
  return null;
}

async function fetchYouTubeWatchMeta(watchUrl) {
  const ytId = extractYouTubeId(watchUrl);
  const thumbnail = ytId ? youtubeThumbnail(ytId) : null;
  const proxies = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(watchUrl)}`,
    `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(watchUrl)}`,
    `https://corsproxy.io/?url=${encodeURIComponent(watchUrl)}`,
  ];

  for (const proxy of proxies) {
    try {
      const res = await abortableFetch(proxy, 13000);
      if (!res.ok) continue;
      const html = await res.text();
      if (!html || html.length < 1000) continue;

      const player = parsePlayerResponse(html);
      let views = player?.views ?? null;
      if (views == null) views = parseViewsFromInitialData(html);
      if (views == null) {
        const direct =
          html.match(/"viewCount":"(\d+)"/) ||
          html.match(/itemprop="interactionCount"\s+content="(\d+)"/) ||
          html.match(/"interactionCount"\s+content="(\d+)"/);
        if (direct) views = parseInt(direct[1], 10);
      }
      if (views == null) {
        const shortMatch =
          html.match(/"shortViewCount":\{"simpleText":"([^"]+)"/) ||
          html.match(/"viewCount":\{"simpleText":"([^"]+)"/);
        if (shortMatch) views = parseHumanizedCount(shortMatch[1]);
      }

      let channel = player?.channel ?? null;
      if (!channel) {
        const authorMatch =
          html.match(/"author":"([^"]+)"/) ||
          html.match(/<meta name="author" content="([^"]+)"/);
        if (authorMatch) channel = decodeEntities(authorMatch[1]);
      }

      return {
        title: player?.title || null,
        views,
        channel,
        duration: player?.duration || null,
        thumbnail: player?.thumbnail || thumbnail,
      };
    } catch {
      // следующий прокси
    }
  }
  return null;
}

export async function parseVideoMeta(rawUrl) {
  const url = canonicalVideoUrl(rawUrl);
  const ytId = extractYouTubeId(url);
  const result = {
    title: null,
    channel: null,
    views: null,
    duration: null,
    thumbnail: ytId ? youtubeThumbnail(ytId) : null,
    provider: ytId ? "YouTube" : null,
    url,
  };

  if (ytId) {
    const watchUrl = `https://www.youtube.com/watch?v=${ytId}`;
    const oembed = await fetchTitleViaOEmbed(watchUrl);
    if (oembed) {
      result.title = oembed.title;
      result.channel = oembed.channel || result.channel;
      result.thumbnail = oembed.thumbnail || result.thumbnail;
    }

    result.views = await fetchViewsViaRyd(ytId);

    if (!result.title || result.views == null) {
      const html = await fetchYouTubeWatchMeta(watchUrl);
      if (html) {
        if (html.title && !result.title) result.title = html.title;
        if (html.views != null && result.views == null) result.views = html.views;
        if (html.channel) result.channel = html.channel;
        if (html.duration) result.duration = html.duration;
        if (html.thumbnail) result.thumbnail = html.thumbnail;
      }
    }

    if (!result.title || result.views == null) {
      const innertube = await fetchViaInnertube(ytId);
      if (innertube) {
        if (innertube.views != null) result.views = innertube.views;
        if (innertube.title && !result.title) result.title = innertube.title;
        if (innertube.channel && !result.channel) result.channel = innertube.channel;
        if (innertube.duration && !result.duration) result.duration = innertube.duration;
        if (innertube.thumbnail) result.thumbnail = innertube.thumbnail;
      }
    }

    if (!result.title) {
      throw new Error("Не удалось получить название ролика — впишите его вручную");
    }
    return result;
  }

  try {
    const res = await abortableFetch(`https://noembed.com/embed?url=${encodeURIComponent(url)}`, 9000);
    if (res.ok) {
      const data = await res.json();
      if (data && !data.error && data.title) {
        result.title = data.title;
        result.channel = data.author_name || null;
        result.provider = data.provider_name || null;
        result.thumbnail = data.thumbnail_url || null;
        return result;
      }
    }
  } catch {
    // ручная запись
  }

  throw new Error("Эту ссылку распознать не удалось — заполните название и просмотры вручную");
}
