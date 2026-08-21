import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clapperboard,
  Cloud,
  CloudOff,
  Copy,
  Database,
  Film,
  Home,
  Mic,
  MoreHorizontal,
  Palette,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import shellStyles from "./styles/App.module.css";
import "./styles/App.css";
import "./styles/themes.css";
import { useSupabase } from "./hooks/useSupabase";
import {
  createLocalChannel,
  createLocalMember,
  DEFAULT_SETTINGS,
  normalizePlanStatus,
  supabase,
  writeCachedWorkspace,
} from "./lib/supabase";
import VideosPage from "./components/VideosPage.jsx";
import IncomePage from "./components/IncomePage.jsx";
import ThemesPage from "./components/ThemesPage.jsx";
import { getTheme, readStoredTheme, storeTheme } from "./lib/themes";
import { canonicalVideoUrl } from "./lib/videoParser";
import {
  channelIndexLabel,
  formatShortDate,
  formatWeekLabel,
  getMondayIso,
  shiftWeekStart,
  weekDate,
} from "./lib/format";
import DraftNumberInput from "./components/DraftNumberInput.jsx";

const DAYS = [
  { short: "ПН", name: "Понедельник" },
  { short: "ВТ", name: "Вторник" },
  { short: "СР", name: "Среда" },
  { short: "ЧТ", name: "Четверг" },
  { short: "ПТ", name: "Пятница" },
  { short: "СБ", name: "Суббота" },
  { short: "ВС", name: "Воскресенье" },
];

const MEMBER_COLORS = [
  "#22c55e",
  "#3b82f6",
  "#eab308",
  "#f97316",
  "#ec4899",
  "#14b8a6",
  "#f43f5e",
  "#06b6d4",
  "#a855f7",
];

const DEFAULT_NAMES = ["Антон", "Борис", "Самик"];

const STAGES = [
  { key: "voiceover", label: "Озвучка", short: "Озвучка", icon: Mic },
  { key: "waiting", label: "В ожидании", short: "Снимается", icon: Clapperboard },
  { key: "done", label: "Готов", short: "Готово", icon: CheckCircle2 },
];

const STAGE_BY_KEY = Object.fromEntries(STAGES.map((stage) => [stage.key, stage]));

function pickMemberColor() {
  return MEMBER_COLORS[Math.floor(Math.random() * MEMBER_COLORS.length)];
}

function clampQuantity(value) {
  return Math.min(10, Math.max(1, Number(value) || 1));
}

function getAssignment(plan, channelId, dayIndex) {
  return plan.filter(
    (entry) => entry.channel_id === channelId && entry.day_of_week === dayIndex,
  );
}

function getCellTotal(plan, channelId, dayIndex) {
  return getAssignment(plan, channelId, dayIndex).reduce(
    (sum, entry) => sum + Number(entry.quantity || 0),
    0,
  );
}

function IconButton({ label, children, className = "", ...props }) {
  return (
    <button className={`icon-button ${className}`} aria-label={label} title={label} {...props}>
      {children}
    </button>
  );
}

function MemberDot({ member, small = false }) {
  return (
    <span
      className={small ? "member-dot member-dot-small" : "member-dot"}
      style={{ backgroundColor: member?.color || "#6b7280" }}
    />
  );
}

function SyncStatus({ status, onRefresh }) {
  const isOnline = status === "online";
  const isLoading = status === "loading";
  const label = isLoading
    ? "Загрузка данных"
    : isOnline
      ? "Синхронизировано"
      : status === "error"
        ? "Офлайн-кэш"
        : "Локальный режим";

  return (
    <div className={`sync-status ${isOnline ? "sync-online" : ""}`}>
      {isOnline ? <Cloud size={14} /> : isLoading ? <RefreshCw className="spin" size={14} /> : <CloudOff size={14} />}
      <span>{label}</span>
      {!isLoading && (
        <button className="sync-refresh" onClick={onRefresh} aria-label="Обновить данные">
          <RefreshCw size={12} />
        </button>
      )}
    </div>
  );
}

function nextLocalPlanId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return `local-plan-${crypto.randomUUID()}`;
  return `local-plan-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function Cell({ channel, dayIndex, plan, members, copied, onOpen, onCtrlClick }) {
  const assignments = getAssignment(plan, channel.id, dayIndex);
  const total = assignments.reduce((sum, entry) => sum + Number(entry.quantity || 0), 0);
  const doneCount = assignments
    .filter((entry) => normalizePlanStatus(entry.status) === "done")
    .reduce((sum, entry) => sum + Number(entry.quantity || 0), 0);
  const allDone = total > 0 && doneCount === total;

  return (
    <td className="plan-table-cell">
      <button
        className={`plan-cell ${assignments.length ? `plan-cell-filled${allDone ? " plan-cell-done" : ""}` : "plan-cell-empty"}${copied ? " plan-cell-copied" : ""}`}
        onClick={(event) => {
          if (event.ctrlKey || event.metaKey) {
            event.preventDefault();
            onCtrlClick(channel.id, dayIndex);
            return;
          }
          onOpen(channel.id, dayIndex);
        }}
        title="Обычный клик — открыть. Ctrl+клик — копировать ячейку, повторный Ctrl+клик по другому дню — вставить."
        aria-label={`Открыть ${channel.name}, ${DAYS[dayIndex].name}`}
      >
        {assignments.length ? (
          <span className="cell-assignment-list">
            {assignments.map((assignment) => {
              const member = members.find((item) => item.id === assignment.member_id);
              const stage = STAGE_BY_KEY[normalizePlanStatus(assignment.status)];
              const StageIcon = stage.icon;
              return (
                <span className={`assignment-badge badge-${stage.key}`} key={assignment.id || `${assignment.member_id}-${assignment.status}-${dayIndex}`}>
                  <MemberDot member={member} small />
                  <span>{member?.name || "Участник"}</span>
                  <StageIcon size={11} className={`stage-icon stage-icon-${stage.key}`} />
                  <strong>{assignment.quantity}</strong>
                </span>
              );
            })}
            <span className={`cell-total${allDone ? " cell-total-done" : ""}`}>
              {allDone ? "готово" : `${total} видео${doneCount ? ` · ${doneCount} готово` : ""}`}
            </span>
          </span>
        ) : (
          <span className="empty-cell-label"><Plus size={13} /> Добавить</span>
        )}
      </button>
    </td>
  );
}

function CellModal({ channel, dayIndex, assignments, members, onClose, onSave, onDelete }) {
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [newQuantity, setNewQuantity] = useState("1");

  useEffect(() => {
    if (!selectedMemberId && members[0]) setSelectedMemberId(members[0].id);
  }, [selectedMemberId, members]);

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function addAssignment(event) {
    event.preventDefault();
    if (!selectedMemberId) return;
    onSave({ memberId: selectedMemberId, quantity: clampQuantity(newQuantity) });
    setNewQuantity("1");
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="cell-modal modal-panel" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <span className="modal-kicker">Назначения</span>
            <h2>{channel.name} <span>/</span> {DAYS[dayIndex].name}</h2>
          </div>
          <IconButton label="Закрыть" onClick={onClose}><X size={18} /></IconButton>
        </div>

        <div className="modal-assignment-list">
          {assignments.length ? assignments.map((assignment) => {
            const member = members.find((item) => item.id === assignment.member_id);
            const currentStage = normalizePlanStatus(assignment.status);
            return (
              <div className="modal-assignment" key={assignment.id || `${assignment.member_id}-${assignment.status}`}>
                <div className="assignment-top">
                  <div className="modal-member-name">
                    <MemberDot member={member} />
                    <span>{member?.name || "Участник"}</span>
                    {member?.is_owner && <span className="owner-tag">owner</span>}
                  </div>
                  <label className="quantity-control">
                    <DraftNumberInput
                      min="1"
                      max="10"
                      value={assignment.quantity}
                      onCommit={(quantity) => onSave({ assignment, quantity: clampQuantity(quantity) })}
                      aria-label={`Количество видео для ${member?.name || "участника"}`}
                    />
                    <span>видео</span>
                  </label>
                  <IconButton label={`Удалить ${member?.name || "участника"}`} onClick={() => onDelete(assignment)}>
                    <Trash2 size={16} />
                  </IconButton>
                </div>
                <div className="stage-control" role="group" aria-label="Стадия выполнения">
                  {STAGES.map((stage) => {
                    const StageIcon = stage.icon;
                    return (
                      <button
                        key={stage.key}
                        type="button"
                        data-stage={stage.key}
                        className={`stage-btn${stage.key === currentStage ? " active" : ""}`}
                        title={stage.label}
                        onClick={() => onSave({ assignment, status: stage.key })}
                      >
                        <StageIcon size={12} />
                        <span>{stage.short}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }) : (
            <div className="modal-empty-state">
              <div className="empty-state-icon"><CalendarDays size={19} /></div>
              <div><strong>Пока пусто</strong><span>Добавьте первого исполнителя на этот день.</span></div>
            </div>
          )}
        </div>

        <form className="add-assignment-form" onSubmit={addAssignment}>
          <div className="form-label">Добавить исполнителя</div>
          <div className="add-assignment-fields">
            <select value={selectedMemberId} onChange={(event) => setSelectedMemberId(event.target.value)} disabled={!members.length}>
              {!members.length && <option value="">Нет участников</option>}
              {members.map((member) => <option value={member.id} key={member.id}>{member.name}</option>)}
            </select>
            <label className="quantity-control quantity-control-add">
              <input type="number" min="1" max="10" value={newQuantity} onChange={(event) => setNewQuantity(event.target.value)} />
              <span>шт.</span>
            </label>
            <button className="button button-primary" type="submit" disabled={!members.length}>
              <Plus size={15} /> Добавить
            </button>
          </div>
          <span className="helper-text">Одного исполнителя можно добавить несколько раз — у каждой пачки своя стадия (озвучка / снимается / готов).</span>
        </form>
      </div>
    </div>
  );
}

function MembersModal({ members, onClose, onAdd, onRemove }) {
  const [name, setName] = useState("");

  useEffect(() => {
    function onKey(event) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function submit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd(trimmed);
    setName("");
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="members-modal modal-panel" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-heading">
          <div>
            <span className="modal-kicker">Команда</span>
            <h2>Участники <span className="heading-count">{members.length}</span></h2>
          </div>
          <IconButton label="Закрыть" onClick={onClose}><X size={18} /></IconButton>
        </div>
        <div className="members-modal-list">
          {members.map((member) => (
            <div className="member-management-row" key={member.id}>
              <div className="member-management-name"><MemberDot member={member} /><span>{member.name}</span>{member.is_owner && <span className="owner-tag">owner</span>}</div>
              {member.is_owner ? <ShieldCheck className="owner-icon" size={17} /> : <IconButton label={`Удалить ${member.name}`} onClick={() => onRemove(member)}><Trash2 size={16} /></IconButton>}
            </div>
          ))}
        </div>
        <form className="member-add-form" onSubmit={submit}>
          <div className="form-label">Новый участник</div>
          <div className="member-add-fields">
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Имя участника" maxLength="32" />
            <button className="button button-primary" type="submit"><UserPlus size={15} /> Добавить</button>
          </div>
          <span className="helper-text">Цвет назначится автоматически. Иглобрюх всегда остается владельцем.</span>
        </form>
      </div>
    </div>
  );
}

function ChannelRow({ channel, index, onCommitName, onDelete, disableDelete }) {
  const [draft, setDraft] = useState(channel.name);
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(channel.name);
  }, [channel.name]);

  return (
    <div className="channel-item">
      <span className="channel-index">{channelIndexLabel(index)}</span>
      <input
        value={draft}
        onFocus={() => {
          focused.current = true;
        }}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          focused.current = false;
          onCommitName(channel.id, draft.trim() || `Канал ${index + 1}`);
        }}
        aria-label={`Название ${channel.name}`}
      />
      <IconButton label={`Удалить ${channel.name}`} onClick={() => onDelete(channel)} disabled={disableDelete}><Trash2 size={15} /></IconButton>
    </div>
  );
}

function ChannelManager({ channels, onAdd, onDelete, onRename }) {
  const [newChannelName, setNewChannelName] = useState("");

  function submit(event) {
    event.preventDefault();
    const name = newChannelName.trim();
    if (!name) return;
    onAdd(name);
    setNewChannelName("");
  }

  return (
    <div className="channel-manager">
      <div className="channel-manager-heading">
        <div><span className="section-label">Структура</span><h3>Каналы</h3></div>
        <span className="muted-count">{channels.length} активных</span>
      </div>
      <div className="channel-list">
        {channels.map((channel, index) => (
          <ChannelRow
            key={channel.id}
            channel={channel}
            index={index}
            onCommitName={onRename}
            onDelete={onDelete}
            disableDelete={channels.length <= 1}
          />
        ))}
      </div>
      <form className="channel-add-form" onSubmit={submit}>
        <input value={newChannelName} onChange={(event) => setNewChannelName(event.target.value)} placeholder="Новый канал" maxLength="40" />
        <button className="button button-quiet" type="submit"><Plus size={15} /> Канал</button>
      </form>
    </div>
  );
}

function App() {
  const [weekStart, setWeekStart] = useState(() => getMondayIso());
  const { workspace, syncStatus, reload } = useSupabase(weekStart);
  const [members, setMembers] = useState([]);
  const [channels, setChannels] = useState([]);
  const [plan, setPlan] = useState([]);
  const [views, setViews] = useState([]);
  const [videos, setVideos] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [activeCell, setActiveCell] = useState(null);
  const [planClipboard, setPlanClipboard] = useState(null);
  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [activePage, setActivePage] = useState("home");
  const [toast, setToast] = useState(null);
  const [theme, setTheme] = useState(readStoredTheme);
  const initializedWeek = useRef(null);
  const toastTimer = useRef(null);

  const cloudReady = syncStatus === "online";

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", getTheme(theme).swatches[0]);
    storeTheme(theme);
  }, [theme]);

  useEffect(() => {
    try {
      const storedPage = window.sessionStorage.getItem("weekflow-page");
      if (storedPage === "videos" || storedPage === "income" || storedPage === "themes") {
        setActivePage(storedPage);
      }
    } catch {
      // приватный режим — останемся на главной
    }
  }, []);

  useEffect(() => {
    if (!workspace || workspace.weekStart !== weekStart) return;
    setMembers(workspace.members || []);
    setChannels(workspace.channels || []);
    setPlan(workspace.plan || []);
    setViews(workspace.views || []);
    setVideos(workspace.videos || []);
    setSettings({ ...DEFAULT_SETTINGS, ...(workspace.settings || {}) });
    initializedWeek.current = weekStart;
  }, [workspace, weekStart]);

  useEffect(() => {
    if (initializedWeek.current !== weekStart) return;
    writeCachedWorkspace({ weekStart, members, channels, plan, views, videos, settings });
  }, [weekStart, members, channels, plan, views, videos, settings]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem("weekflow-page", activePage);
    } catch {
      // приватный режим — просто не запоминаем
    }
  }, [activePage]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  function notify(message, type = "success") {
    setToast({ message, type });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  }

  function changeWeek(offset) {
    setWeekStart(shiftWeekStart(weekStart, offset * 7));
    setActiveCell(null);
    setPlanClipboard(null);
  }

  function goToToday() {
    setWeekStart(getMondayIso());
    setActiveCell(null);
    setPlanClipboard(null);
  }

  async function handleAddMember(name) {
    const color = pickMemberColor(members.length - 1);
    const localMember = createLocalMember(name, color);
    let member = localMember;

    if (cloudReady) {
      const result = await supabase.from("members").insert({ name, color, is_owner: false }).select().single();
      if (result.error) {
        notify("Не удалось добавить участника", "error");
        return;
      }
      member = result.data;
    }

    setMembers((current) => [...current, member]);
    notify(`${name} добавлен в команду`);
  }

  async function handleRemoveMember(member) {
    if (member.is_owner) return;
    if (!window.confirm(`Удалить участника «${member.name}»? Его назначения будут удалены, ролики останутся.`)) return;
    if (cloudReady) {
      const result = await supabase.from("members").delete().eq("id", member.id);
      if (result.error) {
        notify("Не удалось удалить участника", "error");
        return;
      }
    }
    setMembers((current) => current.filter((item) => item.id !== member.id));
    setPlan((current) => current.filter((item) => item.member_id !== member.id));
    setViews((current) => current.filter((item) => item.member_id !== member.id));
    notify(`${member.name} удален`);
  }

  async function handleAddChannel(name) {
    const localChannel = createLocalChannel(name);
    let channel = localChannel;
    if (cloudReady) {
      const result = await supabase.from("channels").insert({ name }).select().single();
      if (result.error) {
        notify("Не удалось добавить канал", "error");
        return;
      }
      channel = result.data;
    }
    setChannels((current) => [...current, channel]);
    notify(`${name} добавлен`);
  }

  async function handleDeleteChannel(channel) {
    if (channels.length <= 1) return;
    if (!window.confirm(`Удалить «${channel.name}» и его план?`)) return;
    if (cloudReady) {
      const result = await supabase.from("channels").delete().eq("id", channel.id);
      if (result.error) {
        notify("Не удалось удалить канал", "error");
        return;
      }
    }
    setChannels((current) => current.filter((item) => item.id !== channel.id));
    setPlan((current) => current.filter((item) => item.channel_id !== channel.id));
    notify(`${channel.name} удален`);
  }

  async function handleRenameChannel(id, name) {
    const nextName = name.trim();
    if (!nextName) return;
    const currentName = channels.find((channel) => channel.id === id)?.name;
    if (currentName === nextName) return;
    setChannels((current) => current.map((channel) => channel.id === id ? { ...channel, name: nextName } : channel));
    if (cloudReady) {
      const result = await supabase.from("channels").update({ name: nextName }).eq("id", id);
      if (result.error) notify("Название сохранено только локально", "error");
    }
  }

  async function persistPlanEntry({ channelId, dayIndex, memberId, quantity, status, assignmentId }) {
    const nextQuantity = clampQuantity(quantity);
    const nextStatus = status || "voiceover";
    const hasStoredId = assignmentId && !String(assignmentId).startsWith("local-plan-");
    const localId = assignmentId || nextLocalPlanId();

    setPlan((current) => {
      if (assignmentId) {
        const match = current.findIndex((entry) => entry.id === assignmentId);
        if (match >= 0) {
          return current.map((entry, index) => index === match ? { ...entry, quantity: nextQuantity, status: nextStatus } : entry);
        }
      }
      return [...current, { id: localId, channel_id: channelId, day_of_week: dayIndex, member_id: memberId, quantity: nextQuantity, status: nextStatus, week_start: weekStart }];
    });

    if (cloudReady) {
      if (hasStoredId) {
        const result = await supabase
          .from("week_plan")
          .update({ quantity: nextQuantity, status: nextStatus })
          .eq("id", assignmentId);
        if (result.error) notify("План сохранен локально", "error");
        return;
      }

      if (assignmentId && String(assignmentId).startsWith("local-plan-")) {
        return;
      }

      const result = await supabase
        .from("week_plan")
        .insert({
          channel_id: channelId,
          day_of_week: dayIndex,
          member_id: memberId,
          quantity: nextQuantity,
          status: nextStatus,
          week_start: weekStart,
          video_type: "vertical",
        })
        .select()
        .single();
      if (result.error) {
        notify("План сохранен локально", "error");
        return;
      }
      if (result.data?.id) {
        let latest;
        setPlan((current) => {
          latest = current.find((entry) => entry.id === localId);
          const merged = {
            ...result.data,
            quantity: latest?.quantity ?? result.data.quantity,
            status: latest?.status ?? result.data.status,
          };
          return current.map((entry) => entry.id === localId ? merged : entry);
        });
        if (
          latest
          && (normalizePlanStatus(latest.status) !== normalizePlanStatus(result.data.status)
            || Number(latest.quantity) !== Number(result.data.quantity))
        ) {
          await supabase
            .from("week_plan")
            .update({ quantity: latest.quantity, status: normalizePlanStatus(latest.status) })
            .eq("id", result.data.id);
        }
      }
    }
  }

  async function deletePlanEntry(assignment) {
    setPlan((current) => current.filter((entry) => entry.id !== assignment.id));
    if (cloudReady && assignment.id && !String(assignment.id).startsWith("local-plan-")) {
      const result = await supabase.from("week_plan").delete().eq("id", assignment.id);
      if (result.error) notify("Удаление сохранено локально", "error");
    }
  }

  function cloneAssignment(entry, dayIndex, channelId = entry.channel_id) {
    return {
      id: nextLocalPlanId(),
      channel_id: channelId,
      day_of_week: dayIndex,
      member_id: entry.member_id,
      quantity: entry.quantity,
      status: normalizePlanStatus(entry.status),
      week_start: weekStart,
      video_type: entry.video_type || "vertical",
    };
  }

  async function insertPlanCopies(copies) {
    if (!copies.length) return copies;
    if (!cloudReady) return copies;
    const result = await supabase
      .from("week_plan")
      .insert(copies.map((entry) => ({
        channel_id: entry.channel_id,
        day_of_week: entry.day_of_week,
        member_id: entry.member_id,
        quantity: entry.quantity,
        status: entry.status,
        week_start: weekStart,
        video_type: entry.video_type || "vertical",
      })))
      .select();
    if (result.error) {
      notify("План скопирован локально", "error");
      return copies;
    }
    const saved = result.data || [];
    return copies.map((entry, index) => saved[index] ? { ...entry, ...saved[index] } : entry);
  }

  async function duplicateDay(fromDay, toDay) {
    const source = plan.filter((entry) => entry.day_of_week === fromDay);
    if (!source.length) {
      notify("На этом дне нечего копировать", "error");
      return;
    }
    const copies = source.map((entry) => cloneAssignment(entry, toDay));
    setPlan((current) => [...current.filter((entry) => entry.day_of_week !== toDay), ...copies]);
    if (cloudReady) {
      await supabase.from("week_plan").delete().eq("week_start", weekStart).eq("day_of_week", toDay);
      const saved = await insertPlanCopies(copies);
      setPlan((current) => [
        ...current.filter((entry) => entry.day_of_week !== toDay),
        ...saved,
      ]);
    }
    notify(`График «${DAYS[fromDay].name}» вставлен на ${DAYS[toDay].name.toLowerCase()}`);
  }

  async function duplicateCell(fromChannelId, fromDay, toChannelId, toDay) {
    const source = getAssignment(plan, fromChannelId, fromDay);
    if (!source.length) {
      notify("В ячейке нечего копировать", "error");
      return;
    }
    const copies = source.map((entry) => cloneAssignment(entry, toDay, toChannelId));
    setPlan((current) => [
      ...current.filter((entry) => !(entry.channel_id === toChannelId && entry.day_of_week === toDay)),
      ...copies,
    ]);
    if (cloudReady) {
      await supabase.from("week_plan").delete().eq("week_start", weekStart).eq("day_of_week", toDay).eq("channel_id", toChannelId);
      const saved = await insertPlanCopies(copies);
      setPlan((current) => [
        ...current.filter((entry) => !(entry.channel_id === toChannelId && entry.day_of_week === toDay)),
        ...saved,
      ]);
    }
    notify(`Ячейка скопирована на ${DAYS[toDay].name.toLowerCase()}`);
  }

  function handleDayCtrlClick(dayIndex) {
    if (!planClipboard || planClipboard.type !== "day") {
      setPlanClipboard({ type: "day", dayIndex });
      notify(`Скопирован график: ${DAYS[dayIndex].name}. Ctrl+клик по другим дням — вставить.`);
      return;
    }
    if (planClipboard.dayIndex === dayIndex) return;
    duplicateDay(planClipboard.dayIndex, dayIndex);
  }

  function handleCellCtrlClick(channelId, dayIndex) {
    if (!planClipboard || planClipboard.type !== "cell") {
      if (!getAssignment(plan, channelId, dayIndex).length) {
        notify("В ячейке нечего копировать", "error");
        return;
      }
      setPlanClipboard({ type: "cell", channelId, dayIndex });
      notify("Ячейка скопирована. Ctrl+клик по другим дням — вставить.");
      return;
    }
    if (planClipboard.channelId === channelId && planClipboard.dayIndex === dayIndex) return;
    duplicateCell(planClipboard.channelId, planClipboard.dayIndex, channelId, dayIndex);
  }

  function saveAssignmentFromModal(payload) {
    if (payload.assignment) {
      persistPlanEntry({
        channelId: activeCell.channelId,
        dayIndex: activeCell.dayIndex,
        memberId: payload.assignment.member_id,
        quantity: payload.quantity ?? payload.assignment.quantity,
        status: payload.status ?? normalizePlanStatus(payload.assignment.status),
        assignmentId: payload.assignment.id,
      });
    } else {
      persistPlanEntry({ channelId: activeCell.channelId, dayIndex: activeCell.dayIndex, memberId: payload.memberId, quantity: payload.quantity, status: "voiceover" });
    }
  }

  async function handleSettingsChange(key, rawValue, min, max) {
    let value = Number(rawValue);
    if (Number.isNaN(value)) value = Number(min);
    value = Math.max(Number(min), value);
    if (max != null) value = Math.min(Number(max), value);
    const next = { ...settings, [key]: value };
    setSettings(next);
    if (cloudReady && settings.id && settings.id !== "local-settings") {
      const field = { [key]: value, updated_at: new Date().toISOString() };
      const result = await supabase.from("settings").update(field).eq("id", settings.id);
      if (result.error) notify("Настройка сохранена локально", "error");
    }
  }

  async function handleAddVideo({ url, memberId, title, views, channel, thumbnail, duration }) {
    const normalizedUrl = canonicalVideoUrl(url);
    if (videos.some((video) => canonicalVideoUrl(video.url) === normalizedUrl)) {
      notify("Ролик уже добавлен", "error");
      return;
    }
    const localId = `local-video-${Date.now()}`;
    const localVideo = {
      id: localId,
      url: normalizedUrl,
      title,
      channel_name: channel || "",
      thumbnail_url: thumbnail || null,
      duration: duration || null,
      member_id: memberId,
      views_count: views,
      week_start: weekStart,
      created_at: new Date().toISOString(),
    };
    setVideos((current) => [...current, localVideo]);

    if (cloudReady) {
      const result = await supabase
        .from("videos")
        .insert({
          url: normalizedUrl,
          title,
          channel_name: channel || "",
          thumbnail_url: thumbnail || null,
          duration: duration || null,
          member_id: memberId,
          views_count: views,
          week_start: weekStart,
        })
        .select()
        .single();
      if (result.error) {
        setVideos((current) => current.filter((item) => item.id !== localId));
        const duplicate = /duplicate|unique|videos_url_key/i.test(result.error.message || "");
        notify(duplicate ? "Ролик уже добавлен" : "Ролик сохранен локально — выполните обновленный schema.sql в Supabase", "error");
        return;
      }
      setVideos((current) => current.map((item) => (item.id === localId ? result.data : item)));
    }
    notify("Ролик добавлен");
  }

  async function handleUpdateVideo(video, payload) {
    const next =
      payload.views != null
        ? { views_count: payload.views }
        : { title: payload.title };
    setVideos((current) => current.map((item) => (item.id === video.id ? { ...item, ...next } : item)));
    if (cloudReady) {
      const result = await supabase.from("videos").update(next).eq("id", video.id);
      if (result.error) notify("Изменение сохранено локально", "error");
    }
  }

  async function handleDeleteVideo(video) {
    if (!window.confirm("Удалить ролик из списка?")) return;
    setVideos((current) => current.filter((item) => item.id !== video.id));
    if (cloudReady && video.id && !String(video.id).startsWith("local-video-")) {
      const result = await supabase.from("videos").delete().eq("id", video.id);
      if (result.error) {
        notify("Удаление сохранено локально", "error");
        return;
      }
    }
    notify("Ролик удален");
  }

  const dayTotals = useMemo(() => DAYS.map((_, dayIndex) => channels.reduce((total, channel) => total + getCellTotal(plan, channel.id, dayIndex), 0)), [channels, plan]);
  const channelTotals = useMemo(() => channels.map((channel) => DAYS.reduce((total, _, dayIndex) => total + getCellTotal(plan, channel.id, dayIndex), 0)), [channels, plan]);
  const stageStats = useMemo(() => {
    const stats = { voiceover: 0, waiting: 0, done: 0, total: 0 };
    plan.forEach((entry) => {
      const quantity = Number(entry.quantity || 0);
      stats[normalizePlanStatus(entry.status)] += quantity;
      stats.total += quantity;
    });
    return stats;
  }, [plan]);
  const channelStageProgress = useMemo(() => {
    const progress = {};
    channels.forEach((channel) => {
      let done = 0;
      let total = 0;
      plan.forEach((entry) => {
        if (entry.channel_id !== channel.id) return;
        const quantity = Number(entry.quantity || 0);
        total += quantity;
        if (normalizePlanStatus(entry.status) === "done") done += quantity;
      });
      progress[channel.id] = { done, total };
    });
    return progress;
  }, [channels, plan]);
  const totalVideos = dayTotals.reduce((sum, total) => sum + total, 0);
  const plannedByDay = dayTotals;
  const activeChannel = channels.find((channel) => channel.id === activeCell?.channelId);
  const activeAssignments = activeCell ? getAssignment(plan, activeCell.channelId, activeCell.dayIndex) : [];
  const seededDefaults = members.filter((member) => DEFAULT_NAMES.includes(member.name));

  if (!workspace) {
    return <div className={`${shellStyles.appShell} loading-screen`}><div className="loading-mark"><RefreshCw className="spin" size={20} /></div><strong>Поднимаем рабочее пространство</strong><span>Проверяем облачную синхронизацию...</span></div>;
  }

  return (
    <div className={`${shellStyles.appShell} app-shell-glow`}>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-lockup"><div className="brand-mark"><span>W</span><i /></div><div className="brand-copy"><strong>WEEKFLOW</strong><span>video operations</span></div></div>
          <nav className="topbar-nav" aria-label="Разделы">
            <button
              className={`nav-tab${activePage === "home" ? " active" : ""}`}
              onClick={() => setActivePage("home")}
            >
              <Home size={13} /> <span>Главная</span>
            </button>
            <button
              className={`nav-tab${activePage === "videos" ? " active" : ""}`}
              onClick={() => setActivePage("videos")}
            >
              <Film size={13} /> <span>Видеоролики</span>
              {videos.length > 0 && <b>{videos.length}</b>}
            </button>
            <button
              className={`nav-tab${activePage === "income" ? " active" : ""}`}
              onClick={() => setActivePage("income")}
            >
              <CircleDollarSign size={13} /> <span>Доход</span>
            </button>
            <button
              className={`nav-tab${activePage === "themes" ? " active" : ""}`}
              onClick={() => setActivePage("themes")}
            >
              <Palette size={13} /> <span>Темы</span>
            </button>
          </nav>
          <div className="topbar-actions">
            <SyncStatus status={syncStatus} onRefresh={reload} />
            <button className="button button-outline team-button" onClick={() => setMembersModalOpen(true)}><Users size={16} /><span>Участники</span><b>{members.length}</b></button>
            <IconButton label="Еще действия" className="desktop-more"><MoreHorizontal size={18} /></IconButton>
          </div>
        </div>
      </header>

      {activePage === "videos" ? (
        <VideosPage
          weekStart={weekStart}
          videos={videos}
          members={members}
          settings={settings}
          onAddVideo={handleAddVideo}
          onUpdateVideo={handleUpdateVideo}
          onDeleteVideo={handleDeleteVideo}
          onPrevWeek={() => changeWeek(-1)}
          onNextWeek={() => changeWeek(1)}
          onGoToday={goToToday}
        />
      ) : activePage === "income" ? (
        <IncomePage
          weekStart={weekStart}
          members={members}
          videos={videos}
          settings={settings}
          onSettingsChange={handleSettingsChange}
          plannedByDay={plannedByDay}
          theme={theme}
          onPrevWeek={() => changeWeek(-1)}
          onNextWeek={() => changeWeek(1)}
          onGoToday={goToToday}
        />
      ) : activePage === "themes" ? (
        <ThemesPage activeTheme={theme} onSelectTheme={setTheme} />
      ) : (
      <main className="page-container">
        <section className="page-intro">
          <div className="intro-copy"><div className="eyebrow"><span className="eyebrow-line" />Рабочая неделя <span>/</span> контент-план</div><h1>План публикаций</h1><p>Один экран для команды: назначения, объемы и прогноз дохода синхронизированы в реальном времени.</p></div>
          <div className="week-navigator">
            <div className="week-navigator-label"><CalendarDays size={16} /><span>Текущая неделя</span><strong>{formatWeekLabel(weekStart)}</strong></div>
            <div className="week-navigator-buttons"><button className="button button-quiet" onClick={goToToday}>Сегодня</button><IconButton label="Предыдущая неделя" onClick={() => changeWeek(-1)}><ChevronLeft size={17} /></IconButton><IconButton label="Следующая неделя" onClick={() => changeWeek(1)}><ChevronRight size={17} /></IconButton></div>
          </div>
        </section>

        <div className="content-grid">
          <div className="main-column">
            <section className="planner-section section-panel">
              <div className="section-heading planner-heading"><div><span className="section-label">Операционный план</span><h2>Неделя в работе</h2><p>Назначайте исполнителей, задавайте объемы и двигайте видео по стадиям: озвучка → съемка → готово.</p></div><div className="planner-total"><span>Всего видео</span><strong>{String(totalVideos).padStart(2, "0")}</strong><small>{stageStats.total ? `${stageStats.done} готово к публикации` : "на этой неделе"}</small></div></div>
              <div className="table-scroll"><table className="planner-table"><thead><tr><th className="channel-column">Канал</th>{DAYS.map((day, index) => <th key={day.short} className={planClipboard?.type === "day" && planClipboard.dayIndex === index ? "day-copied" : ""}><button type="button" className="day-header-btn" title="Ctrl+клик — копировать график дня, затем Ctrl+клик по другим дням — вставить" onClick={(event) => { if (event.ctrlKey || event.metaKey) { event.preventDefault(); handleDayCtrlClick(index); } }}><span>{day.short}</span><small>{formatShortDate(weekDate(weekStart, index))}</small></button></th>)}<th className="total-column">Итого</th></tr></thead><tbody>{channels.map((channel, channelIndex) => <tr key={channel.id}><th className="channel-name-cell"><span className="channel-number">{channelIndexLabel(channelIndex)}</span><span>{channel.name}</span></th>{DAYS.map((day, dayIndex) => <Cell key={`${channel.id}-${day.short}`} channel={channel} dayIndex={dayIndex} plan={plan} members={members} copied={planClipboard?.type === "cell" && planClipboard.channelId === channel.id && planClipboard.dayIndex === dayIndex} onOpen={(channelId, index) => setActiveCell({ channelId, dayIndex: index })} onCtrlClick={handleCellCtrlClick} />)}<td className="row-total-cell"><strong>{channelTotals[channelIndex]}</strong><span>видео</span>{channelTotals[channelIndex] > 0 && <div className="row-progress" title={`${channelStageProgress[channel.id].done} из ${channelTotals[channelIndex]} готово`}><span style={{ width: `${Math.round((channelStageProgress[channel.id].done / channelTotals[channelIndex]) * 100)}%` }} /></div>}</td></tr>)}</tbody><tfoot><tr><th>Всего</th>{dayTotals.map((total, index) => <td className={total < 2 ? "low-total" : ""} key={DAYS[index].short}><strong>{total}</strong><span>{total === 1 ? "видео" : "видео"}</span></td>)}<td className="grand-total"><strong>{totalVideos}</strong><span>видео</span></td></tr></tfoot></table></div>
              <div className="planner-footnote"><span><span className="legend-dot purple-dot" />Иглобрюх — владелец</span><span className="legend-stage"><Mic size={11} className="stage-tone-voiceover" /><Clapperboard size={11} className="stage-tone-waiting" /><CheckCircle2 size={11} className="stage-tone-done" /><i>стадии в бейджах</i></span><span className="autosave-note">Ctrl+клик по дню или ячейке — копировать, повторно по другим дням — вставить</span>{syncStatus === "online" && <span className="autosave-note"><Check size={13} /> изменения сохраняются автоматически</span>}</div>
            </section>

            <section className="channel-panel section-panel"><ChannelManager channels={channels} onAdd={handleAddChannel} onDelete={handleDeleteChannel} onRename={handleRenameChannel} /></section>
          </div>

          <aside className="side-column">
            <section className="side-panel week-pulse"><div className="side-panel-heading"><div><span className="section-label">Сводка</span><h3>Пульс недели</h3></div><Activity size={17} /></div><div className="pulse-main"><strong>{totalVideos}</strong><span>видео в плане</span></div><div className="pulse-bars">{dayTotals.map((total, index) => <div className="pulse-bar-item" key={DAYS[index].short}><div className="pulse-bar-track"><span style={{ height: `${Math.min(100, Math.max(8, total * 15))}%` }} /></div><small>{DAYS[index].short}</small></div>)}</div><div className="pulse-meta"><span><b>{dayTotals.filter((total) => total >= 2).length}</b> продуктивных дней</span><span><b>{channels.length}</b> каналов</span></div></section>
            <section className="side-panel progress-panel">
              <div className="side-panel-heading">
                <div><span className="section-label">Статусы</span><h3>Прогресс недели</h3></div>
                <span className="progress-pct">{stageStats.total ? Math.round((stageStats.done / stageStats.total) * 100) : 0}%</span>
              </div>
              {stageStats.total ? (
                <>
                  <div className="stage-stack">
                    <span className="stack-voiceover" style={{ width: `${(stageStats.voiceover / stageStats.total) * 100}%` }} />
                    <span className="stack-waiting" style={{ width: `${(stageStats.waiting / stageStats.total) * 100}%` }} />
                    <span className="stack-done" style={{ width: `${(stageStats.done / stageStats.total) * 100}%` }} />
                  </div>
                  <div className="stage-legend">
                    {STAGES.map((stage) => {
                      const StageIcon = stage.icon;
                      return (
                        <div className="stage-legend-row" key={stage.key}>
                          <StageIcon size={13} className={`stage-tone-${stage.key}`} />
                          <span>{stage.label}</span>
                          <b>{stageStats[stage.key]}</b>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="progress-empty">Добавьте видео в план — здесь появится продвижение по стадиям.</p>
              )}
            </section>
            <section className="side-panel team-panel"><div className="side-panel-heading"><div><span className="section-label">Команда</span><h3>Исполнители</h3></div><button className="text-button" onClick={() => setMembersModalOpen(true)}>Настроить <ChevronRight size={14} /></button></div><div className="side-team-list">{members.map((member) => <div className="side-member" key={member.id}><MemberDot member={member} /><span>{member.name}</span>{member.is_owner && <ShieldCheck size={14} />}</div>)}</div><button className="button button-outline full-button" onClick={() => setMembersModalOpen(true)}><UserPlus size={15} /> Добавить участника</button></section>
            <section className="side-panel cloud-panel"><div className="cloud-icon"><Database size={17} /></div><div><strong>{syncStatus === "online" ? "Облако подключено" : "Работаем без облака"}</strong><p>{syncStatus === "online" ? "Supabase realtime активен. Команда видит изменения сразу." : "Добавьте ключи Supabase в .env, чтобы включить общую работу."}</p></div></section>
            {seededDefaults.length === 0 && <div className="side-tip"><Copy size={15} /><span>Добавьте Антона, Бориса или Самика, чтобы быстро собрать стартовую команду.</span></div>}
          </aside>
        </div>
      </main>
      )}

      {activeCell && activeChannel && <CellModal channel={activeChannel} dayIndex={activeCell.dayIndex} assignments={activeAssignments} members={members} onClose={() => setActiveCell(null)} onSave={saveAssignmentFromModal} onDelete={deletePlanEntry} />}
      {membersModalOpen && <MembersModal members={members} onClose={() => setMembersModalOpen(false)} onAdd={handleAddMember} onRemove={handleRemoveMember} />}
      {toast && <div className={`toast toast-${toast.type}`}><span className="toast-icon">{toast.type === "error" ? <CloudOff size={15} /> : <Check size={15} />}</span>{toast.message}</div>}
    </div>
  );
}

export default App;