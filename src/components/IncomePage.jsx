import {
  Activity,
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  LineChart,
  Settings2,
} from "lucide-react";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { formatDollars, formatNumber, formatRate, formatRubles, formatWeekLabel } from "../lib/format";
import { aggregateIncome, clampShare } from "../lib/money";
import { getTheme } from "../lib/themes";
import DraftNumberInput from "./DraftNumberInput.jsx";

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
);

const DAYS = [
  { short: "ПН" },
  { short: "ВТ" },
  { short: "СР" },
  { short: "ЧТ" },
  { short: "ПТ" },
  { short: "СБ" },
  { short: "ВС" },
];

function MemberDot({ member }) {
  return <span className="member-dot" style={{ backgroundColor: member?.color || "#6b7280" }} />;
}

function RevenueSettings({ settings, onChange }) {
  const executorSharePct = clampShare(settings.executor_share);
  const ownerSharePct = 100 - executorSharePct;
  const fields = [
    { key: "cpm", label: "CPM", description: "YouTube", suffix: "$ / 1 000", step: "0.01", min: "0.01" },
    { key: "rpm", label: "RPM", description: "Плашечка", suffix: "₽ / 1 000", step: "0.1", min: "0" },
    { key: "usd_rate", label: "Курс USD", description: "рубль за доллар", suffix: "₽ / 1 $", step: "0.1", min: "0.1" },
    { key: "executor_share", label: "Доля исполнителя", description: "от дохода ролика", suffix: "%", step: "1", min: "0", max: "100" },
  ];

  return (
    <div className="revenue-settings">
      <div className="subsection-heading">
        <div><Settings2 size={17} /><span>Настройки монетизации</span></div>
        <span className="settings-note">Сохраняется после ввода</span>
      </div>
      <div className="settings-grid">
        {fields.map((field) => (
          <label className="setting-field" key={field.key}>
            <span className="setting-label"><strong>{field.label}</strong><small>{field.description}</small></span>
            <span className="setting-input-wrap">
              <DraftNumberInput
                min={field.min}
                max={field.max}
                step={field.step}
                value={settings[field.key]}
                onCommit={(value) => onChange(field.key, value, field.min, field.max)}
              />
              <span>{field.suffix}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="formula-bar">
        <span className="formula-dot" />
        <span>Эффективная ставка</span>
        <strong>{formatRubles(Number(settings.cpm) * Number(settings.usd_rate) + Number(settings.rpm))}</strong>
        <span>на 1 000 просмотров</span>
        <span className="formula-equation">{formatDollars(settings.cpm)} × {formatRate(settings.usd_rate)} ₽ + {formatRubles(settings.rpm)}</span>
      </div>
      <div className="formula-bar share-bar">
        <span className="formula-dot purple-dot" />
        <span>Распределение дохода</span>
        <strong className="share-owner">Иглобрюх · {ownerSharePct}%</strong>
        <span className="share-sep">/</span>
        <strong className="share-executor">Исполнитель · {executorSharePct}%</strong>
        <span className="settings-note">если исполнитель — владелец, ему 100%</span>
      </div>
    </div>
  );
}

function RevenueTable({ rows, totalViews, totalCpm, totalRpm, totalRevenue, totalOwnerShare, totalExecutorShare }) {
  return (
    <div className="revenue-table-wrap">
      <table className="revenue-table">
        <thead>
          <tr>
            <th>Исполнитель</th>
            <th>Просмотры</th>
            <th>CPM, $</th>
            <th>RPM, ₽</th>
            <th>Доход, ₽</th>
            <th>Иглобрюх</th>
            <th>Исполнитель</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.member.id}>
              <td>
                <div className="revenue-member">
                  <MemberDot member={row.member} />
                  <span>{row.member.name}</span>
                  {row.member.is_owner && <span className="owner-tag">owner</span>}
                </div>
              </td>
              <td className="number-cell">{formatNumber(row.views)}</td>
              <td className="number-cell muted-number">{formatDollars(row.cpmAmount)}</td>
              <td className="number-cell muted-number">{formatRubles(row.rpmAmount)}</td>
              <td className="number-cell strong-number">{formatRubles(row.revenue)}</td>
              <td className="number-cell owner-number">{formatRubles(row.ownerShare)}</td>
              <td className="number-cell executor-number">{formatRubles(row.executorShare)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Итого</td>
            <td>{formatNumber(totalViews)}</td>
            <td>{formatDollars(totalCpm)}</td>
            <td>{formatRubles(totalRpm)}</td>
            <td>{formatRubles(totalRevenue)}</td>
            <td>{formatRubles(totalOwnerShare)}</td>
            <td>{formatRubles(totalExecutorShare)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function RevenueCharts({ rows, totalOwnerShare, totalExecutorShare, plannedByDay, palette }) {
  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: palette.tooltipBg,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        titleColor: palette.tooltipTitle,
        bodyColor: palette.tooltipBody,
        padding: 10,
      },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: palette.text, font: { size: 10 } } },
      y: { grid: { color: palette.grid }, ticks: { color: palette.text, font: { size: 10 } }, border: { display: false } },
    },
  };

  const doughnutData = {
    labels: ["Иглобрюх", "Команда"],
    datasets: [{
      data: [totalOwnerShare, totalExecutorShare],
      backgroundColor: [palette.purple, palette.slate],
      borderColor: palette.surface,
      borderWidth: 2,
      hoverOffset: 5,
    }],
  };
  const barData = {
    labels: rows.map((row) => row.member.name),
    datasets: [{
      data: rows.map((row) => row.member.is_owner ? row.revenue : row.executorShare),
      backgroundColor: rows.map((row) => row.member.color),
      borderRadius: 5,
      barThickness: 18,
    }],
  };
  const totalViews = rows.reduce((sum, row) => sum + row.views, 0);
  const totalPlanned = plannedByDay.reduce((sum, value) => sum + value, 0);
  const averageViewsPerVideo = totalPlanned ? totalViews / totalPlanned : 0;
  const dailyViews = plannedByDay.map((value) => Math.round(value * averageViewsPerVideo));
  const lineData = { labels: DAYS.map((day) => day.short), datasets: [{ label: "Просмотры", data: dailyViews, borderColor: palette.accent, backgroundColor: palette.accentFill, fill: true, tension: 0.35, pointRadius: 3, pointBackgroundColor: palette.accent, pointBorderColor: palette.surface, pointBorderWidth: 2 }] };

  return (
    <div className="charts-grid">
      <div className="chart-block chart-doughnut">
        <div className="chart-heading"><div><span className="chart-label">Распределение</span><h3>Доли дохода</h3></div><CircleDollarSign size={17} /></div>
        <div className="doughnut-wrap">
          <Doughnut data={doughnutData} options={{ ...chartOptions, cutout: "74%" }} />
          <div className="doughnut-center"><strong>{formatRubles(totalOwnerShare + totalExecutorShare)}</strong><span>общий доход</span></div>
        </div>
        <div className="chart-legend">
          <span><i className="legend-swatch purple" />Иглобрюх <b>{formatRubles(totalOwnerShare)}</b></span>
          <span><i className="legend-swatch slate" />Команда <b>{formatRubles(totalExecutorShare)}</b></span>
        </div>
      </div>
      <div className="chart-block">
        <div className="chart-heading"><div><span className="chart-label">По исполнителям</span><h3>Доход команды</h3></div><BarChart3 size={17} /></div>
        <div className="chart-canvas"><Bar data={barData} options={chartOptions} /></div>
      </div>
      <div className="chart-block chart-wide">
        <div className="chart-heading"><div><span className="chart-label">Прогноз по плану</span><h3>Динамика просмотров по дням</h3></div><LineChart size={17} /></div>
        <div className="chart-canvas chart-line"><Line data={lineData} options={chartOptions} /></div>
      </div>
    </div>
  );
}

export default function IncomePage({
  weekStart,
  members,
  videos,
  settings,
  onSettingsChange,
  plannedByDay,
  theme,
  onPrevWeek,
  onNextWeek,
  onGoToday,
}) {
  const executorSharePct = clampShare(settings.executor_share);
  const ownerSharePct = 100 - executorSharePct;
  const activeTheme = getTheme(theme);
  const palette = {
    ...activeTheme.chart,
    accent: activeTheme.swatches[2],
    accentFill: activeTheme.mode === "light"
      ? "rgba(9, 105, 218, 0.1)"
      : "rgba(138, 180, 248, 0.12)",
    purple: activeTheme.mode === "light" ? "#8250df" : "#8b5cf6",
    slate: activeTheme.mode === "light" ? "#c9d1d9" : "#334155",
    surface: activeTheme.mode === "light" ? "#ffffff" : "#11161e",
  };

  const { rows, totals } = aggregateIncome(videos, members, settings);

  return (
    <main className="page-container">
      <section className="page-intro">
        <div className="intro-copy">
          <div className="eyebrow"><span className="eyebrow-line" />Финансы <span>/</span> аналитика</div>
          <h1>Доход и монетизация</h1>
          <p>Доход считается по роликам недели. Доля исполнителя настраивается; если исполнитель — владелец, с ролика ему 100%.</p>
        </div>
        <div className="week-navigator">
          <div className="week-navigator-label"><CalendarDays size={16} /><span>Период расчета</span><strong>{formatWeekLabel(weekStart)}</strong></div>
          <div className="week-navigator-buttons">
            <button className="button button-quiet" onClick={onGoToday}>Сегодня</button>
            <button className="icon-button" aria-label="Предыдущая неделя" onClick={onPrevWeek}><ChevronLeft size={17} /></button>
            <button className="icon-button" aria-label="Следующая неделя" onClick={onNextWeek}><ChevronRight size={17} /></button>
          </div>
        </div>
      </section>

      <section className="revenue-section section-panel">
        <div className="section-heading revenue-heading">
          <div>
            <span className="section-label">Финансовый контур</span>
            <h2>Расчет по роликам</h2>
            <p>Просмотры берутся со вкладки «Видеоролики». С ролика владельца-исполнителя ему 100%.</p>
          </div>
          <div className="total-revenue">
            <span>Итого за неделю</span>
            <strong>{formatRubles(totals.revenue)}</strong>
            <small><Activity size={12} /> Иглобрюх {ownerSharePct}% / исполнитель {executorSharePct}%</small>
          </div>
        </div>
        <RevenueSettings settings={settings} onChange={onSettingsChange} />
        {videos.length ? (
          <>
            <RevenueTable
              rows={rows}
              totalViews={totals.views}
              totalCpm={totals.cpm}
              totalRpm={totals.rpm}
              totalRevenue={totals.revenue}
              totalOwnerShare={totals.ownerShare}
              totalExecutorShare={totals.executorShare}
            />
            <RevenueCharts
              rows={rows}
              totalOwnerShare={totals.ownerShare}
              totalExecutorShare={totals.executorShare}
              plannedByDay={plannedByDay}
              palette={palette}
            />
          </>
        ) : (
          <div className="videos-empty">
            <div>
              <strong>Пока нет роликов за эту неделю</strong>
              <span>Добавьте публикации на вкладке «Видеоролики» — доход появится здесь.</span>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
