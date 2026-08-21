import { useEffect } from "react";
import {
  CalendarDays,
  Clock,
  ExternalLink,
  Eye,
  Play,
  SquarePlay,
  User,
  X,
} from "lucide-react";
import { safeHttpUrl } from "../lib/videoParser";

function formatPreviewDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export default function VideoPreview({
  video,
  member,
  memberSharePct,
  ownerSharePct,
  revenue,
  ownerShare,
  executorShare,
  onClose,
  onCopy,
  copied,
}) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const href = safeHttpUrl(video.url);
  const isYouTube = /youtube|youtu\.be/i.test(href || video.url || "");
  const thumbnail = video.thumbnail_url || video.thumbnail || null;
  let resolvedThumbnail = thumbnail;
  if (!resolvedThumbnail && isYouTube) {
    const id = (href.match(/[?&]v=([A-Za-z0-9_-]{6,})/) || [])[1];
    if (id) resolvedThumbnail = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  }
  const ownerPct = ownerSharePct ?? (member?.is_owner ? 100 : 100 - memberSharePct);
  const executorPct = member?.is_owner ? 0 : memberSharePct;

  return (
    <div className="modal-backdrop preview-backdrop" onMouseDown={onClose}>
      <div
        className="video-preview"
        onMouseDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        <button className="icon-button preview-close" aria-label="Закрыть" onClick={onClose}>
          <X size={18} />
        </button>

        {resolvedThumbnail ? (
          <div className="preview-media">
            <img
              src={resolvedThumbnail}
              alt={video.title || "Превью видео"}
              className="preview-cover"
              loading="lazy"
              onError={(event) => { event.currentTarget.style.display = "none"; }}
            />
            <div className="preview-cover-tint" />
            <a className="preview-play" href={href || undefined} target="_blank" rel="noreferrer noopener">
              <span className="preview-play-circle"><Play size={22} fill="currentColor" /></span>
              <span>Смотреть на {isYouTube ? "YouTube" : "источнике"}</span>
            </a>
            {video.duration && <span className="preview-duration"><Clock size={10} /> {video.duration}</span>}
          </div>
        ) : (
          <div className="preview-media preview-media-placeholder">
            <SquarePlay size={44} />
            <a className="preview-play" href={href || undefined} target="_blank" rel="noreferrer noopener">
              <span className="preview-play-circle"><Play size={22} fill="currentColor" /></span>
              <span>Открыть видео</span>
            </a>
          </div>
        )}

        <div className="preview-body">
          <div className="preview-badges">
            {isYouTube && <span className="preview-badge preview-badge-youtube"><SquarePlay size={10} /> YouTube</span>}
            {video.duration && <span className="preview-badge"><Clock size={10} /> {video.duration}</span>}
            {formatPreviewDate(video.created_at) !== "—" && (
              <span className="preview-badge"><CalendarDays size={10} /> {formatPreviewDate(video.created_at)}</span>
            )}
          </div>

          <h2 className="preview-title">{video.title || "Без названия"}</h2>

          <div className="preview-channel">
            {video.channel_name ? (
              <>
                <span className="preview-channel-icon"><User size={12} /></span>
                <span>Канал: <strong>{video.channel_name}</strong></span>
              </>
            ) : (
              <span className="preview-channel-subtle">Автор не указан</span>
            )}
          </div>

          <div className="preview-views">
            <span className="preview-views-icon"><Eye size={15} /></span>
            <div>
              <span className="preview-views-count">
                {new Intl.NumberFormat("ru-RU").format(Number(video.views_count) || 0)}
              </span>
              <span className="preview-views-label">просмотров</span>
            </div>
          </div>

          <div className="preview-sheets">
            <div className="preview-sheet">
              <span>Доход</span>
              <strong>{typeof revenue === "string" ? revenue : "—"}</strong>
            </div>
            <div className="preview-sheet">
              <span>Иглобрюх · {ownerPct}%</span>
              <strong>{ownerShare || "—"}</strong>
            </div>
            <div className="preview-sheet">
              <span>{member?.name || "Исполнитель"} · {executorPct}%</span>
              <strong>{executorShare || "—"}</strong>
            </div>
          </div>

          <div className="preview-footer">
            <a className="preview-open" href={href || undefined} target="_blank" rel="noreferrer noopener">
              <ExternalLink size={13} /> Открыть ссылку
            </a>
            <button className="preview-copy" onClick={() => onCopy(video.id, href || video.url)}>
              {copied ? "Скопировано" : "Скопировать"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
