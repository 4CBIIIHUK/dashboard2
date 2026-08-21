# Аудит Weekflow (youtubeCRM)

Дата: 2026-08-21  
Стек: React 19, Vite 7, Supabase, Chart.js  
Объект: `D:\Project\youtubeCRM`

---

## Итог

Кросс-сессионная память Grok выключена — смотреть было нечего. Аудит ниже по самому приложению: кэш, облако, деньги, парсер, безопасность.

Самые опасные места:

1. Два несвязанных учёта дохода.
2. Потеря локальных данных при любом успешном reconnect.
3. Доля исполнителя `0%` считается как `20%`.
4. Парсер принимает лайки за просмотры и ломает русские «тыс/млн».
5. RLS открыт всем, у кого есть anon-ключ.

---

## Память Grok

| Проверка | Результат |
|---|---|
| `[memory] enabled` в `~/.grok/config.toml` | нет секции, память выключена по умолчанию |
| `GROK_MEMORY` | не задан |
| `~/.grok/memory/` | каталога нет |
| `memory_enabled` в сессии | `false` |
| `~/.grok/implement-memory/` | нет |

Вывод: сохранённого контекста по проекту нет. Дальше — только код Weekflow.

---

## Критичные баги

### 1. Два независимых учёта просмотров и денег

Страница **Доход** считает по таблице `views` (ручной ввод на исполнителя).  
Страница **Видеоролики** — по `videos.views_count`.

Они не синхронизируются. На «Доходе» может быть ₽0 при заполненных роликах, или наоборот. Команда будет спорить, какая цифра правильная.

| Источник | Файл | Что считает |
|---|---|---|
| `views.views_count` | `src/components/IncomePage.jsx` | доход по исполнителям |
| `videos.views_count` | `src/components/VideosPage.jsx` | доход по роликам |

Формула одна и та же:

```text
revenue = (views / 1000) * (cpm * usd_rate + rpm)
```

входные данные разные.

---

### 2. Облако затирает офлайн-работу и кэш роликов

Любая успешная загрузка из Supabase полностью подменяет React-state и сразу пишется в `localStorage`. Слияния нет.

Сценарий потери данных:

1. Сеть недоступна → `syncStatus === "error"` / `"offline"`.
2. Пользователь добавляет участников, план, ролики.
3. `writeCachedWorkspace` пишет в `localStorage`.
4. Сеть появляется / realtime / кнопка «Обновить».
5. Fetch успешен → кэш перезаписывается облаком.

Локальные id (`local-plan-*`, `local-video-*`, `local-view-*`) в облако **никогда не пушатся**. Очереди синка нет. Это не офлайн-режим, а потеря данных.

Если таблица `videos` ещё не создана, запрос падает, в workspace всё равно уходит `[]`, и кэш недели **обнуляется**:

```40:44:src/hooks/useSupabase.js
  if (videosResult.error) {
    console.warn("Таблица videos недоступна, выполните supabase/schema.sql:", videosResult.error.message);
  } else {
    videosData = videosResult.data || [];
  }
```

В return берётся `videosResult.data || []`, а не `videosData`. Затем `writeCachedWorkspace` сохраняет пустой список.

Realtime на каждое своё же сохранение вызывает полный `reload()`. Пока пользователь печатает просмотры или количество — UI может откатиться к старому облачному снимку.

---

### 3. Доля исполнителя `0%` превращается в `20%`

```49:51:src/components/IncomePage.jsx
function clampShare(value) {
  return Math.min(100, Math.max(0, Number(value) || 20));
}
```

`Number(0) || 20` → `20`. То же в `src/components/VideosPage.jsx:82`.

Поле разрешает `min="0"`, `handleSettingsChange` сохранит `0`, а таблицы и графики считают 80/20.

Исправление:

```js
const n = Number(value);
return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 20;
```

---

### 4. Парсер записывает лайки как просмотры

Комментарий говорит про `videoViewCountRenderer`, код читает **лайк-кнопку**:

```223:228:src/lib/videoParser.js
                  const st = button?.segmentedLikeDislikeButtonViewModel
                    ?.likeButton?.likedLabel?.simpleText;
                  if (st) {
                    const parsed = parseHumanizedCount(st);
                    if (parsed != null) { views = parsed; break; }
```

Доход по такому ролику будет неверным (лайки ≪ просмотры).

---

### 5. Русские сокращения просмотров считаются неправильно

`parseHumanizedCount` сначала вырезает только цифры и сразу возвращает их. Суффиксы `тыс` / `млн` почти никогда не применяются.

| Вход | Сейчас | Должно быть |
|---|---|---|
| `15 тыс` | 15 | 15 000 |
| `1,5 млн` | 15 | 1 500 000 |
| `12 тыс. просмотров` | 12 | 12 000 |
| `10к` | 10 | 10 000 |

Innertube запрашивает `hl: "en"`, HTML через прокси часто приходит на русском — fallback как раз сюда и попадает. Доход с ролика может быть занижен на три порядка.

---

## Серьёзные ошибки

### Удаление участника не чистит ролики локально

`handleRemoveMember` фильтрует план и `views`, `videos` — нет. В облаке сработает `ON DELETE CASCADE`, в кэше останутся сироты с «—» вместо имени.

`writeCachedWorkspace` обновляет только **текущую** неделю. План/views/videos удалённого участника в других ключах `weeks` остаются.

### Владелец считается как исполнитель

У строки Иглобрюха тоже режется доля «исполнителю». В бублике «Команда» попадает процент с роликов самого владельца — его фактический доход занижен.

### Превью ролика не показывает суммы

Подписи «Иглобрюх · 80%» и «Исполнитель · 20%» есть, значения пустые:

```120:127:src/components/VideoPreview.jsx
            <div className="preview-sheet">
              <span>Иглобрюх · {ownerSharePct}%</span>
              <strong />
            </div>
            <div className="preview-sheet">
              <span>{member?.name || "Исполнитель"} · {memberSharePct}%</span>
              <strong />
            </div>
```

### Повторный прогон `schema.sql` сбрасывает настройки

Если пользователь сознательно оставил старые дефолты, миграция их перезапишет:

```sql
update public.settings set cpm = 0.04 where cpm = 0.05;
update public.settings set rpm = 4.5 where rpm = 50;
update public.settings set usd_rate = 84 where usd_rate = 90;
```

README предлагает выполнять `schema.sql` повторно — это разрушительно.

### Посев данных гоняется

`src/main.jsx` рендерит приложение в `<StrictMode>`. В dev эффект загрузки запускается дважды; оба вызова `loadCloudWorkspace` видят пустые таблицы и вставляют:

- ещё одного «Иглобрюх» — уникальности `is_owner` нет;
- ещё три канала;
- ещё одну строку `settings`.

`settings` читается через `.limit(1).maybeSingle()`. Две строки → ошибка PostgREST `multiple rows` → весь workspace падает в «Офлайн-кэш». То же при гонке двух браузеров при первом заходе.

Сиды уже есть в SQL (`schema.sql:86-97`). На клиенте они лишние.

### Неделя = локальный понедельник браузера

`getMonday()` берёт timezone клиента. Участник в другом часовом поясе в воскресенье/понедельник откроет другую `week_start` и другой план.

### Обновление настроек по `settings.id`

В офлайне id = `"local-settings"`. Если статус внезапно станет `online`, `.eq("id", "local-settings")` обновит 0 строк. UI солжёт, что сохранилось.

### Гонка insert плана

`persistPlanEntry`: select → если нет — insert. Два быстрых `onChange` или два клиента:

оба не находят строку → оба insert → unique `week_plan_assignment_key` → второй insert error → тост «План сохранен локально», облако и UI расходятся.

После insert локальный id так и остаётся `local-plan-${Date.now()}`. UUID с сервера не подставляется (у видео — подставляется).

### Двойной toast скрывает ошибку удаления ролика

```697:707:src/App.jsx
    if (cloudReady) {
      ...
      if (result.error) notify("Удаление сохранено локально", "error");
    }
    notify("Ролик удален");
```

Второй `notify` сразу затирает первый. Пользователь всегда видит успех.

### Realtime для `videos` может не включиться

```sql
alter publication supabase_realtime
  add table public.members, public.channels, public.week_plan,
            public.views, public.videos, public.settings;
exception when duplicate_object then null;
```

Если `members` уже в publication, а `videos` ещё нет — весь `ADD TABLE` падает, исключение глотается. Ролики у коллег не появятся, пока не нажмут «Обновить».

### Realtime `reload()` затирает ввод

Подписка на любое изменение вызывает полный refetch. Переименование канала идёт **на каждый символ** → `update` в Supabase → postgres_changes → `reload` → курсор сбрасывается. То же для quantity, views, CPM/RPM.

`handleRenameChannel` при `name.trim() === ""` делает `return` **без** отката state. Стереть имя целиком нельзя.

### Невалидная тема из localStorage ломает CSS

```85:88:src/lib/themes.js
    const stored = window.localStorage.getItem("weekflow-theme");
    if (stored && getTheme(stored)) return stored;
```

`getTheme` всегда возвращает объект (`|| THEMES[0]`), поэтому любая непустая строка считается валидной. После удаления темы в апдейте `data-theme="old-id"` остаётся без переменных.

В `index.html` список тем проверяется, в React — нет.

---

## Безопасность

| Проблема | Где | Риск |
|---|---|---|
| RLS `using (true) with check (true)` | `supabase/schema.sql` | Любой с anon-ключом читает и пишет всю CRM |
| Ключ в `VITE_*` + `vite-plugin-singlefile` | клиентский бандл | Ключ всегда публичный, вшит в один HTML |
| CORS-прокси | `allorigins`, `codetabs`, `corsproxy` | Ссылки команды уходят третьим лицам; прокси может подменить HTML |
| Захардкоженный InnerTube-ключ | `src/lib/videoParser.js` | Мёртвый путь из браузера (CORS), ключ в репозитории |
| `href={video.url}` без `normalizeUrl` | `VideoPreview.jsx` | При открытом RLS в `url` можно записать `javascript:…` — XSS |
| `decodeEntities` через `textarea.innerHTML` | `videoParser.js` | Сейчас React экранирует title; если вставить как HTML — XSS из прокси |
| Нет `.gitignore`, не git-репозиторий | корень | Легко закоммитить `.env` / `node_modules` |
| Нет auth | весь клиент | Один workspace на всех, кто знает URL приложения |

Это не «командный инструмент с облаком», а общая открытая база. Для внутренней команды из трёх человек может быть приемлемо, для публикации — нет.

---

## Средние / UX

- Подпись недели через границу месяца: «28 - 3 сентября» вместо «28 августа – 3 сентября» (`formatWeekLabel` берёт месяц только у воскресенья).
- `formatNumber` округляет курс: в формуле `× 85 ₽`, в расчёте `84.5`.
- Номер канала `` `0${index + 1}` `` → у 10-го канала «010».
- Кнопка «Ещё действия» ничего не делает.
- Number-инпуты на каждом `onChange` форсят минимум: нельзя стереть поле и ввести «12».
- Переименование канала бьёт в Supabase на каждую букву.
- Нет уникальности `(url, week_start)` — один ролик добавляется сколько угодно раз; удаление по URL может снести соседнюю копию.
- План и опубликованные ролики не связаны: из ячейки недели нельзя «закрыть» назначение роликом.
- `video_type` в схеме — мёртвое поле.
- Подсказка «добавьте Антона, Бориса или Самика» — остаток старого сида, они больше не создаются.
- В превью youtu.be id ищется regex `{11}` по всей строке — можно схватить случайный кусок URL.
- Подписка realtime не обрабатывает `CHANNEL_ERROR` / timeout: статус остаётся «Синхронизировано», обновления тихо пропадают.
- График «Динамика просмотров по дням» — не факт, а пропорциональный вымысел (`план_дня * средние_просмотры`), без подписи что это прогноз.
- `channel_id` / `member_id` в `week_plan` nullable, нет `NOT NULL`.
- `numeric(10,2)` для денег: копеечные ошибки округления, лучше integer (копейки).
- Парс «Спарсить» легко висит ~40 с: несколько прокси подряд с таймаутами 12–13 с.
- Автосейв-сноска «изменения сохраняются автоматически» показывается даже в офлайне.
- `createDefaultWorkspace` не содержит `videos` (спасает только `|| []` в App).

---

## Схема vs код

| Область | Схема | JS | Проблема |
|---|---|---|---|
| `videos` | `channel_name`, `thumbnail_url`, `duration` | те же поля | Совпадает, **если** SQL уже мигрирован |
| `week_plan.video_type` | `not null default 'vertical'` | только на insert | Мёртвое поле, в UI нет |
| `settings` | нет UNIQUE, `id uuid` | `maybeSingle()` | Две строки валят весь workspace |
| `settings.id` | uuid | `"local-settings"` офлайн | Обновление 0 строк |
| `members.id` / `channels.id` | uuid | `localId()` без UUID | Локальные id не валидны как FK |
| `views` | UNIQUE `(member_id, week_start)` | upsert-by-select | Совпадает |
| `videos` | нет unique на URL | delete-by-url fallback | Дубли и коллатеральные удаления |
| `week_plan` статус | check `voiceover\|waiting\|done` | `normalizePlanStatus` | Совпадает; `'planned'` мигрируется в SQL |
| Поиск плана в state | unique включает `week_start` | матч без `week_start` | Ок, пока state — одна неделя |

Имена колонок кода и schema в целом совпадают. `getMonday` + `T12:00:00` в `weekDate` сдвига UTC-дня не дают.

---

## Что улучшить

### P0 — деньги и данные (делать первым)

1. **Один источник просмотров.** Либо доход только из роликов (сумма `videos.views_count` по `member_id`), либо `views` автоматически пересчитывается из роликов. Вручную на «Доходе» оставить только корректировку.
2. **Не затирать кэш.** При ошибке `videos` оставлять кэш недели. При reconnect — merge (local newer wins) или явный баннер «есть несохранённые локальные изменения».
3. **`Number.isFinite` вместо `|| 20`.** Ноль должен оставаться нулём. Вынести формулу в `src/lib/money.js`.
4. **Парсер:** брать `videoViewCountRenderer` / `"viewCount":"123"`, не like-label. Считать суффиксы `тыс/млн/к` по всей строке, не обрезать token до пробела.
5. **Превью:** подставить `formatRubles(revenue * pct / 100)` вместо пустых `<strong />`.
6. При удалении участника чистить и `videos`, и все недели в кэше.
7. Для `is_owner` — уникальный частичный индекс; settings — одна строка. Убрать клиентский seed.
8. Не гонять destructive `UPDATE settings WHERE cpm = 0.05` в `schema.sql`.

### P1 — синк и гонки

9. **Очередь мутаций** (или хотя бы `upsert` + возврат UUID в локальный стейт). Offline: помечать dirty, при `online` пушить, не затирать кэш облаком вслепую.
10. `persistPlanEntry` → `upsert` on `week_plan_assignment_key`. После ответа писать `id` с сервера. То же для `views`.
11. Realtime: патчить строки, не `reload()` весь workspace. Игнорировать echo своих update.
12. Rename канала и settings — только `onBlur` + debounce 300–500 мс.
13. Publication: добавлять таблицы по одной (`add table videos`), не пачкой.
14. Двойной toast при удалении ролика: не вызывать успех, если была ошибка.
15. Фиксированный timezone команды (`Europe/Moscow`) для `week_start`.

### P2 — безопасность

16. RLS: хотя бы общий `workspace_id` + magic-link, не `using (true)`. Пока этого нет — не деплоить singlefile с ключом на публичный URL.
17. Парсинг просмотров — через свой Edge Function, без чужих CORS-прокси.
18. `normalizeUrl` + allowlist `https?:` перед любым `href` / `img src`. Отбрасывать `javascript:`, `data:`.
19. `readStoredTheme`: `THEMES.some(t => t.id === stored) ? stored : DEFAULT_THEME`.
20. `.gitignore` (`node_modules`, `.env`, `dist`).

### P3 — продукт и UX

21. Связать план и публикации: статус «Готов» + ссылка на ролик в той же ячейке.
22. Владельцу не резать «долю исполнителя» с его собственных просмотров (или явно показать «налог на свои ролики»).
23. `formatWeekLabel`: если месяцы разные — оба; не `Math.round` курс в формуле.
24. Индексы каналов: `String(index + 1).padStart(2, "0")`.
25. Empty/error: при `syncStatus === "error"` баннер «показан кэш, облако недоступно», не зелёное «изменения сохраняются автоматически».
26. Unique/soft-warn на URL ролика за неделю, confirm перед дублем.
27. Убрать мёртвое: кнопка «Ещё», `video_type`, подсказка про Антона/Бориса/Самика, неиспользуемый `src/utils/cn.ts`.
28. Тесты на формулу дохода и `parseHumanizedCount`.

---

## Рекомендуемый первый PR

Три правки с максимальным эффектом и небольшим риском:

1. Формула доли (`|| 20` → `Number.isFinite`).
2. Парсер просмотров (лайки + русские суффиксы).
3. Защита кэша: не писать `videos: []` при ошибке таблицы; не затирать dirty-стейт облаком вслепую.

После этого — upsert плана, каскад при удалении участника, починка превью и двойного тоста.

---

## Что проверено и не баг

- `getMonday` + `T12:00:00` в `weekDate` — нет классического сдвига `YYYY-MM-DD` в UTC.
- Стадии `planned` → `voiceover` в schema согласованы с `normalizePlanStatus`.
- Имена колонок кода и schema (`channel_name`, `thumbnail_url`, `views_count`, `executor_share`) совпадают.
- Theme FOUC-скрипт в `index.html` согласован со списком тем в `themes.js` (в отличие от React-чтения).
- `videosData` в `useSupabase.js` не используется — косметика относительно `videosResult.data || []` при ошибке (оба дают `[]`), но запись пустого кэша — уже баг, см. выше.
