import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Copy,
  ExternalLink,
  Link2,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import {
  formatNumber,
  formatRubles,
  formatShortDate,
  formatWeekLabel,
} from "../lib/format";
import { extractYouTubeId, normalizeUrl, parseVideoMeta, youtubeThumbnail } from "../lib/videoParser";
import { clampShare, splitVideoRevenue } from "../lib/money";
import VideoPreview from "./VideoPreview";
import DraftNumberInput from "./DraftNumberInput.jsx";

function shortUrl(url) {
  const clean = String(url || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  return clean.length > 40 ? `${clean.slice(0, 40)}…` : clean;
}

/** Обложка с fallback: сохранённая, иначе стандартная YouTube по ID. */
function videoThumb(video) {
  if (video.thumbnail_url) return video.thumbnail_url;
  const ytId = extractYouTubeId(video.url);
  return ytId ? youtubeThumbnail(ytId) : null;
}

export default function VideosPage({
  weekStart,
  videos,
  members,
  settings,
  onAddVideo,
  onUpdateVideo,
  onDeleteVideo,
  onPrevWeek,
  onNextWeek,
  onGoToday,
}) {
  const [form, setForm] = useState({
    url: "",
    memberId: "",
    title: "",
    channel: "",
    views: "",
    thumbnail: "",
    duration: "",
  });
  const [parseState, setParseState] = useState({ status: "idle", message: "" });
  const [copiedId, setCopiedId] = useState(null);
  const [previewVideo, setPreviewVideo] = useState(null);

  useEffect(() => {
    if (!form.memberId && members.length) {
      setForm((current) => ({ ...current, memberId: members[0].id }));
    }
  }, [form.memberId, members]);

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") {
        setParseState({ status: "idle", message: "" });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const executorSharePct = clampShare(settings.executor_share);
  const ownerSharePct = 100 - executorSharePct;

  const totals = useMemo(() => {
    let views = 0;
    let revenue = 0;
    let ownerShare = 0;
    let executorShare = 0;
    videos.forEach((video) => {
      const member = members.find((item) => item.id === video.member_id);
      const split = splitVideoRevenue(video, member, settings);
      views += split.views;
      revenue += split.revenue;
      ownerShare += split.ownerShare;
      executorShare += split.executorShare;
    });
    return { views, revenue, ownerShare, executorShare };
  }, [videos, members, settings]);

  async function handleParse() {
    if (!form.url.trim() || parseState.status === "loading") return;
    setParseState({ status: "loading", message: "Парсим ссылку: название, канал и просмотры…" });
    try {
      const meta = await parseVideoMeta(form.url);
      setForm((current) => ({
        ...current,
        title: meta.title || current.title,
        channel: meta.channel || current.channel,
        views: meta.views != null ? String(meta.views) : current.views,
        thumbnail: meta.thumbnail || current.thumbnail,
        duration: meta.duration || current.duration,
      }));
      if (meta.views != null) {
        setParseState({ status: "ok", message: `Название, канал и просмотры получены из ${meta.provider || "ссылки"}.` });
      } else {
        setParseState({ status: "partial", message: "Название и канал получены. Просмотры источник не отдал — введите вручную." });
      }
    } catch (error) {
      setParseState({ status: "error", message: error.message || "Не удалось распознать ссылку" });
    }
  }

  function handleAdd(event) {
    event.preventDefault();
    const url = form.url.trim();
    if (!url || !form.memberId) return;
    const ytId = extractYouTubeId(url);
    const thumbnail = form.thumbnail || (ytId ? youtubeThumbnail(ytId) : "");
    onAddVideo({
      url,
      memberId: form.memberId,
      title: form.title.trim() || shortUrl(url),
      channel: form.channel.trim(),
      views: Math.max(0, Math.round(Number(form.views) || 0)),
      thumbnail: thumbnail || undefined,
      duration: form.duration.trim() || undefined,
    });
    setForm({ url: "", memberId: form.memberId, title: "", channel: "", views: "", thumbnail: "", duration: "" });
    setParseState({ status: "idle", message: "" });
  }

  function copyLink(id, url) {
    try {
      navigator.clipboard?.writeText(normalizeUrl(url));
    } catch {
      // без clipboard API просто игнорируем
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <main className="page-container videos-page">
      <section className="page-intro">
        <div className="intro-copy">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            Публикации <span>/</span> аналитика
          </div>
          <h1>Видеоролики</h1>
          <p>
            Вставляйте ссылку на готовое видео — название, канал и просмотры подтянутся
            автоматически, а доход посчитается по текущим ставкам CPM + RPM.
          </p>
        </div>
        <div className="week-navigator">
          <div className="week-navigator-label">
            <CalendarDays size={16} />
            <span>Неделя публикации</span>
            <strong>{formatWeekLabel(weekStart)}</strong>
          </div>
          <div className="week-navigator-buttons">
            <button className="button button-quiet" onClick={onGoToday}>Сегодня</button>
            <button className="icon-button" aria-label="Предыдущая неделя" onClick={onPrevWeek}>
              <ChevronLeft size={17} />
            </button>
            <button className="icon-button" aria-label="Следующая неделя" onClick={onNextWeek}>
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>

      <section className="videos-section section-panel">
        <form className="videos-form" onSubmit={handleAdd}>
          <div className="videos-form-row">
            <label className="video-field">
              <span className="field-label"><Link2 size={11} /> Ссылка на видео</span>
              <input
                value={form.url}
                onChange={(event) => setForm((current) => ({ ...current, url: event.target.value }))}
                placeholder="https://youtube.com/watch?v=… или https://youtu.be/…"
                spellCheck={false}
              />
            </label>
            <label className="video-field video-field-member">
              <span className="field-label"><Users size={11} /> Исполнитель</span>
              <select
                value={form.memberId}
                onChange={(event) => setForm((current) => ({ ...current, memberId: event.target.value }))}
              >
                {members.map((member) => (
                  <option key={member.id} value={member.id}>{member.name}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="button button-outline parse-button"
              onClick={handleParse}
              disabled={!form.url.trim() || parseState.status === "loading"}
            >
              {parseState.status === "loading" ? <RefreshCw className="spin" size={14} /> : <Sparkles size={14} />}
              Спарсить
            </button>
          </div>
          <div className="videos-form-row videos-form-row-second">
            <label className="video-field">
              <span className="field-label">Название ролика</span>
              <input
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                placeholder="Название (заполнится после парсинга)"
              />
            </label>
            <label className="video-field">
              <span className="field-label">Канал</span>
              <input
                value={form.channel}
                onChange={(event) => setForm((current) => ({ ...current, channel: event.target.value }))}
                placeholder="Канал (заполнится после парсинга)"
              />
            </label>
            <label className="video-field video-field-views">
              <span className="field-label">Просмотры</span>
              <input
                type="number"
                min="0"
                value={form.views}
                onChange={(event) => setForm((current) => ({ ...current, views: event.target.value }))}
                placeholder="0"
              />
            </label>
            <button
              type="submit"
              className="button button-primary"
              disabled={!form.url.trim() || !form.memberId}
            >
              <Plus size={15} /> Добавить ролик
            </button>
          </div>
          {parseState.message && (
            <div className={`parse-status parse-${parseState.status}`}>
              {parseState.status === "loading"
                ? <RefreshCw className="spin" size={12} />
                : parseState.status === "error"
                  ? <CloudOff size={12} />
                  : <Check size={12} />}
              {parseState.message}
            </div>
          )}
        </form>

        <div className="videos-summary">
          <div><span>Роликов</span><strong>{videos.length}</strong></div>
          <div><span>Просмотров</span><strong>{formatNumber(totals.views)}</strong></div>
          <div><span>Доход за неделю</span><strong className="summary-green">{formatRubles(totals.revenue)}</strong></div>
          <div><span>Иглобрюх</span><strong>{formatRubles(totals.ownerShare)}</strong></div>
        </div>

        {videos.length ? (
          <div className="revenue-table-wrap">
            <table className="revenue-table videos-table">
              <thead>
                <tr>
                  <th>Ролик</th>
                  <th>Канал</th>
                  <th>Исполнитель</th>
                  <th>Просмотры</th>
                  <th>Доход</th>
                  <th>Иглобрюх {ownerSharePct}%</th>
                  <th>Исполнитель {executorSharePct}%</th>
                  <th>Добавлен</th>
                  <th aria-label="Действия" />
                </tr>
              </thead>
              <tbody>
                {videos.map((video) => {
                  const member = members.find((item) => item.id === video.member_id);
                  const split = splitVideoRevenue(video, member, settings);
                  const href = normalizeUrl(video.url);
                  return (
                    <tr key={video.id}>
                      <td className="video-cell">
                        <button className="video-title-btn" onClick={() => setPreviewVideo(video)} title="Предпросмотр">
                          {videoThumb(video) && <img src={videoThumb(video)} alt="" className="video-cell-thumb" />}
                          <span className="video-title-text">{video.title || "Без названия"}</span>
                        </button>
                        <div className="video-link-row">
                          <a className="video-link" href={href} target="_blank" rel="noreferrer noopener" title={href}>
                            <ExternalLink size={10} />
                            {shortUrl(href)}
                          </a>
                          <button
                            className="copy-link"
                            onClick={() => copyLink(video.id, href)}
                            aria-label="Скопировать ссылку"
                            title="Скопировать ссылку"
                          >
                            {copiedId === video.id ? <Check size={11} /> : <Copy size={11} />}
                          </button>
                        </div>
                      </td>
                      <td>
                        <span className="channel-chip">{video.channel_name || "—"}</span>
                      </td>
                      <td>
                        <div className="revenue-member">
                          <span className="member-dot" style={{ backgroundColor: member?.color || "#6b7280" }} />
                          <span>{member?.name || "—"}</span>
                          {member?.is_owner && <span className="owner-tag">owner</span>}
                        </div>
                      </td>
                      <td>
                        <DraftNumberInput
                          className="views-input"
                          min="0"
                          step="100"
                          value={split.views}
                          onCommit={(views) => onUpdateVideo(video, { views: Math.max(0, Math.round(views)) })}
                          aria-label="Просмотры ролика"
                        />
                      </td>
                      <td className="number-cell strong-number">{formatRubles(split.revenue)}</td>
                      <td className="number-cell owner-number">{formatRubles(split.ownerShare)}</td>
                      <td className="number-cell executor-number">{formatRubles(split.executorShare)}</td>
                      <td className="muted-number">
                        {video.created_at ? formatShortDate(new Date(video.created_at)) : "—"}
                      </td>
                      <td>
                        <button
                          className="icon-button video-delete"
                          aria-label="Удалить ролик"
                          title="Удалить ролик"
                          onClick={() => onDeleteVideo(video)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td>Итого</td>
                  <td />
                  <td>{videos.length} роликов</td>
                  <td>{formatNumber(totals.views)}</td>
                  <td>{formatRubles(totals.revenue)}</td>
                  <td>{formatRubles(totals.ownerShare)}</td>
                  <td>{formatRubles(totals.executorShare)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="videos-empty">
            <div className="empty-state-icon"><Play size={18} /></div>
            <div>
              <strong>Пока ни одного ролика</strong>
              <span>Добавьте ссылку на первый опубликованный клип — и начнется подсчет дохода.</span>
            </div>
          </div>
        )}
      </section>

      {previewVideo && (() => {
        const member = members.find((item) => item.id === previewVideo.member_id);
        const split = splitVideoRevenue(previewVideo, member, settings);
        return (
          <VideoPreview
            video={previewVideo}
            member={member}
            memberSharePct={member?.is_owner ? 100 : executorSharePct}
            ownerSharePct={member?.is_owner ? 100 : ownerSharePct}
            revenue={formatRubles(split.revenue)}
            ownerShare={formatRubles(split.ownerShare)}
            executorShare={formatRubles(split.executorShare)}
            onClose={() => setPreviewVideo(null)}
            onCopy={copyLink}
            copied={copiedId === previewVideo.id}
          />
        );
      })()}
    </main>
  );
}
