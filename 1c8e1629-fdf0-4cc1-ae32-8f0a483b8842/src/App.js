import React, { useEffect, useMemo, useState } from "react";

const initialChannels = [
  { id: 1, name: "Баннер", duration: 7, status: "active" },
  { id: 2, name: "ВН", duration: 5, status: "active" },
  { id: 3, name: "Попап", duration: 5, status: "active" },
  { id: 4, name: "Сплэш", duration: 5, status: "active" },
  { id: 5, name: "Пуш", duration: 2, status: "active" },
];

const initialLaunches = [
  {
    id: 1,
    name: "Весенняя акция",
    channel: "Баннер",
    startDate: "2026-03-20",
    platform: "iOS",
    appVersion: "6.12.0",
    audience: "Все",
    segments: "Новые; Москва",
    priority: "Средний",
    planningStatus: "Запланирован",
    comment: "",
  },
  {
    id: 2,
    name: "Апселл",
    channel: "Попап",
    startDate: "2026-03-22",
    platform: "Android",
    appVersion: "6.10.0",
    audience: "Сегмент A",
    segments: "Активные; Premium",
    priority: "Высокий",
    planningStatus: "Запланирован",
    comment: "",
  },
];

const FREQUENCY_LIMIT = 2;
const FREQUENCY_WINDOW_DAYS = 7;

function addDays(dateString, days) {
  if (!dateString || days === "" || days === null || days === undefined)
    return "";
  const date = new Date(dateString + "T00:00:00");
  date.setDate(date.getDate() + Number(days));
  return date.toISOString().slice(0, 10);
}

function addDaysToDateObject(dateObj, days) {
  const date = new Date(dateObj);
  date.setDate(date.getDate() + days);
  return date;
}

function dateToISO(dateObj) {
  const local = new Date(dateObj);
  local.setMinutes(local.getMinutes() - local.getTimezoneOffset());
  return local.toISOString().slice(0, 10);
}

function formatDate(dateString) {
  if (!dateString) return "—";
  const date = new Date(dateString + "T00:00:00");
  return date.toLocaleDateString("ru-RU");
}

function formatShortDate(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString + "T00:00:00");
  return date.toLocaleDateString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
  });
}

function formatWeekday(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString + "T00:00:00");
  return date.toLocaleDateString("ru-RU", {
    weekday: "short",
  });
}

function datesOverlap(startA, endA, startB, endB) {
  if (!startA || !endA || !startB || !endB) return false;
  return startA < endB && endA > startB;
}

function getChannelDuration(channelName, channels) {
  const channel = channels.find((c) => c.name === channelName);
  return channel ? Number(channel.duration) : 0;
}

function normalizeValue(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function platformMatches(a, b) {
  const x = normalizeValue(a);
  const y = normalizeValue(b);
  if (!x || !y) return false;
  return x === "all" || y === "all" || x === y;
}

function versionMatches(a, b) {
  const x = normalizeValue(a);
  const y = normalizeValue(b);
  if (!x || !y) return false;
  return x === "all" || y === "all" || x === y;
}

function audienceMatches(a, b) {
  const x = normalizeValue(a);
  const y = normalizeValue(b);
  return !!x && !!y && x === y;
}

function isArchivedLaunch(launch) {
  return launch.planningStatus === "Архив";
}

function getLaunchEndDate(launch, channels) {
  const duration = getChannelDuration(launch.channel, channels);
  return addDays(launch.startDate, duration);
}

function getPriorityColor(priority) {
  if (priority === "Высокий") return "#fecaca";
  if (priority === "Средний") return "#fde68a";
  return "#bfdbfe";
}

function getPlatformColor(platform) {
  if (platform === "iOS") return "#c7d2fe";
  if (platform === "Android") return "#bbf7d0";
  if (platform === "Web") return "#fde68a";
  return "#e5e7eb";
}

function getCalendarDays(startDateISO, daysCount) {
  const startDate = new Date(startDateISO + "T00:00:00");
  return Array.from({ length: daysCount }, (_, index) =>
    dateToISO(addDaysToDateObject(startDate, index))
  );
}

function getConflictsForCandidate(
  launch,
  launches,
  channels,
  candidateStartDate
) {
  if (!launch.channel || !candidateStartDate) return [];

  const duration = getChannelDuration(launch.channel, channels);
  const candidateEndDate = addDays(candidateStartDate, duration);

  return launches.filter((other) => {
    if (other.id === launch.id) return false;
    if (isArchivedLaunch(other)) return false;
    if (!other.startDate) return false;

    const otherEndDate = getLaunchEndDate(other, channels);
    const overlap = datesOverlap(
      candidateStartDate,
      candidateEndDate,
      other.startDate,
      otherEndDate
    );

    if (!overlap) return false;

    const samePlatformContext = platformMatches(
      launch.platform,
      other.platform
    );
    const sameVersionContext = versionMatches(
      launch.appVersion,
      other.appVersion
    );

    const channelConflict =
      launch.channel === other.channel &&
      samePlatformContext &&
      sameVersionContext;

    const audienceConflict =
      audienceMatches(launch.audience, other.audience) &&
      samePlatformContext &&
      sameVersionContext;

    return channelConflict || audienceConflict;
  });
}

function getFrequencyConflictsForCandidate(
  launch,
  launches,
  candidateStartDate
) {
  if (!candidateStartDate || !launch.audience) return [];

  const candidateDate = new Date(candidateStartDate + "T00:00:00");
  const windowStart = addDaysToDateObject(
    candidateDate,
    -(FREQUENCY_WINDOW_DAYS - 1)
  );
  const windowEnd = addDaysToDateObject(
    candidateDate,
    FREQUENCY_WINDOW_DAYS - 1
  );

  return launches.filter((other) => {
    if (other.id === launch.id) return false;
    if (isArchivedLaunch(other)) return false;
    if (!other.startDate) return false;

    const otherDate = new Date(other.startDate + "T00:00:00");

    const withinWindow = otherDate >= windowStart && otherDate <= windowEnd;
    if (!withinWindow) return false;

    const sameAudienceContext = audienceMatches(
      launch.audience,
      other.audience
    );
    const samePlatformContext = platformMatches(
      launch.platform,
      other.platform
    );
    const sameVersionContext = versionMatches(
      launch.appVersion,
      other.appVersion
    );

    return sameAudienceContext && samePlatformContext && sameVersionContext;
  });
}

function getSuggestedStartDate(launch, launches, channels) {
  if (!launch.channel || !launch.startDate) return "";

  const duration = getChannelDuration(launch.channel, channels);
  if (!duration) return "";

  let candidate = launch.startDate;
  let guard = 0;

  while (guard < 365) {
    const directConflicts = getConflictsForCandidate(
      launch,
      launches,
      channels,
      candidate
    );
    const frequencyConflicts = getFrequencyConflictsForCandidate(
      { ...launch, startDate: candidate },
      launches,
      candidate
    );

    const hasFrequencyIssue = frequencyConflicts.length >= FREQUENCY_LIMIT;

    if (directConflicts.length === 0 && !hasFrequencyIssue) {
      return candidate;
    }

    let nextJumpSource = candidate;

    directConflicts.forEach((conflictLaunch) => {
      const conflictEnd = getLaunchEndDate(conflictLaunch, channels);
      if (conflictEnd > nextJumpSource) {
        nextJumpSource = conflictEnd;
      }
    });

    if (hasFrequencyIssue) {
      frequencyConflicts.forEach((conflictLaunch) => {
        if (conflictLaunch.startDate > nextJumpSource) {
          nextJumpSource = conflictLaunch.startDate;
        }
      });
    }

    const nextCandidate = new Date(nextJumpSource + "T00:00:00");
    nextCandidate.setDate(nextCandidate.getDate() + 1);
    candidate = nextCandidate.toISOString().slice(0, 10);
    guard += 1;
  }

  return candidate;
}

export default function App() {
  const [activeTab, setActiveTab] = useState("launches");

  const [channels, setChannels] = useState(() => {
    const saved = localStorage.getItem("crm_channels");
    return saved ? JSON.parse(saved) : initialChannels;
  });

  const [launches, setLaunches] = useState(() => {
    const saved = localStorage.getItem("crm_launches");
    return saved ? JSON.parse(saved) : initialLaunches;
  });

  const [search, setSearch] = useState("");
  const [channelFilter, setChannelFilter] = useState("Все");
  const [conflictFilter, setConflictFilter] = useState("Все");

  const todayISO = dateToISO(new Date());
  const [calendarStart, setCalendarStart] = useState(todayISO);
  const [calendarRange, setCalendarRange] = useState(14);

  useEffect(() => {
    localStorage.setItem("crm_channels", JSON.stringify(channels));
  }, [channels]);

  useEffect(() => {
    localStorage.setItem("crm_launches", JSON.stringify(launches));
  }, [launches]);

  const activeChannels = useMemo(
    () => channels.filter((channel) => channel.status === "active"),
    [channels]
  );

  const enrichedLaunches = useMemo(() => {
    return launches.map((launch) => {
      const duration = getChannelDuration(launch.channel, channels);
      const endDate = addDays(launch.startDate, duration);
      return {
        ...launch,
        duration,
        endDate,
      };
    });
  }, [launches, channels]);

  const diagnostics = useMemo(() => {
    const issuesById = {};

    enrichedLaunches.forEach((launch) => {
      issuesById[launch.id] = [];
    });

    for (let i = 0; i < enrichedLaunches.length; i += 1) {
      for (let j = i + 1; j < enrichedLaunches.length; j += 1) {
        const a = enrichedLaunches[i];
        const b = enrichedLaunches[j];

        if (isArchivedLaunch(a) || isArchivedLaunch(b)) continue;

        const overlap = datesOverlap(
          a.startDate,
          a.endDate,
          b.startDate,
          b.endDate
        );

        if (!overlap) continue;

        const samePlatformContext = platformMatches(a.platform, b.platform);
        const sameVersionContext = versionMatches(a.appVersion, b.appVersion);
        const sameAudienceContext = audienceMatches(a.audience, b.audience);
        const sameChannel = a.channel === b.channel;

        if (sameChannel && samePlatformContext && sameVersionContext) {
          issuesById[a.id].push(
            `Пересечение в канале «${a.channel}» с запуском «${
              b.name || "Без названия"
            }»`
          );
          issuesById[b.id].push(
            `Пересечение в канале «${b.channel}» с запуском «${
              a.name || "Без названия"
            }»`
          );
        }

        if (sameAudienceContext && samePlatformContext && sameVersionContext) {
          issuesById[a.id].push(
            `Пересечение по базе «${a.audience}» с запуском «${
              b.name || "Без названия"
            }»`
          );
          issuesById[b.id].push(
            `Пересечение по базе «${b.audience}» с запуском «${
              a.name || "Без названия"
            }»`
          );
        }
      }
    }

    const groupedByContext = {};

    enrichedLaunches.forEach((launch) => {
      if (isArchivedLaunch(launch)) return;
      if (!launch.startDate || !launch.audience) return;

      const key = [
        normalizeValue(launch.audience),
        normalizeValue(launch.platform),
        normalizeValue(launch.appVersion),
      ].join("|");

      if (!groupedByContext[key]) groupedByContext[key] = [];
      groupedByContext[key].push(launch);
    });

    Object.values(groupedByContext).forEach((group) => {
      group.sort((a, b) => a.startDate.localeCompare(b.startDate));

      group.forEach((launch) => {
        const launchDate = new Date(launch.startDate + "T00:00:00");
        const windowStart = addDaysToDateObject(
          launchDate,
          -(FREQUENCY_WINDOW_DAYS - 1)
        );
        const windowEnd = addDaysToDateObject(
          launchDate,
          FREQUENCY_WINDOW_DAYS - 1
        );

        const closeLaunches = group.filter((other) => {
          if (other.id === launch.id) return false;
          const otherDate = new Date(other.startDate + "T00:00:00");
          return otherDate >= windowStart && otherDate <= windowEnd;
        });

        if (closeLaunches.length + 1 > FREQUENCY_LIMIT) {
          issuesById[launch.id].push(
            `Превышение частоты: больше ${FREQUENCY_LIMIT} коммуникаций на базу «${launch.audience}» за ${FREQUENCY_WINDOW_DAYS} дней`
          );
        }
      });
    });

    return issuesById;
  }, [enrichedLaunches]);

  const launchesWithStatus = useMemo(() => {
    return enrichedLaunches.map((launch) => ({
      ...launch,
      issues: diagnostics[launch.id] || [],
      conflictStatus:
        (diagnostics[launch.id] || []).length > 0 ? "conflict" : "ok",
    }));
  }, [enrichedLaunches, diagnostics]);

  const filteredLaunches = useMemo(() => {
    return launchesWithStatus.filter((launch) => {
      const matchesSearch =
        !search ||
        normalizeValue(launch.name).includes(normalizeValue(search)) ||
        normalizeValue(launch.audience).includes(normalizeValue(search)) ||
        normalizeValue(launch.segments).includes(normalizeValue(search)) ||
        normalizeValue(launch.appVersion).includes(normalizeValue(search));

      const matchesChannel =
        channelFilter === "Все" || launch.channel === channelFilter;

      const matchesConflict =
        conflictFilter === "Все" ||
        (conflictFilter === "С конфликтом" &&
          launch.conflictStatus === "conflict") ||
        (conflictFilter === "Без конфликта" && launch.conflictStatus === "ok");

      return matchesSearch && matchesChannel && matchesConflict;
    });
  }, [launchesWithStatus, search, channelFilter, conflictFilter]);

  const flatConflicts = useMemo(() => {
    return launchesWithStatus.flatMap((launch) =>
      launch.issues.map((issue, index) => ({
        id: `${launch.id}-${index}`,
        launchName: launch.name || "Без названия",
        issue,
        period: `${formatDate(launch.startDate)} — ${formatDate(
          launch.endDate
        )}`,
        channel: launch.channel,
        platform: launch.platform,
        appVersion: launch.appVersion,
      }))
    );
  }, [launchesWithStatus]);

  const stats = useMemo(() => {
    const total = launchesWithStatus.length;
    const conflicted = launchesWithStatus.filter(
      (launch) => launch.conflictStatus === "conflict"
    ).length;
    return {
      total,
      conflicted,
      clean: total - conflicted,
    };
  }, [launchesWithStatus]);

  const calendarDays = useMemo(
    () => getCalendarDays(calendarStart, calendarRange),
    [calendarStart, calendarRange]
  );

  const visibleCalendarLaunches = useMemo(() => {
    const calendarEndExclusive = addDays(calendarStart, calendarRange);

    return launchesWithStatus.filter((launch) => {
      if (isArchivedLaunch(launch)) return false;
      if (!launch.startDate || !launch.endDate) return false;
      return datesOverlap(
        launch.startDate,
        launch.endDate,
        calendarStart,
        calendarEndExclusive
      );
    });
  }, [launchesWithStatus, calendarStart, calendarRange]);

  const loadPerDay = useMemo(() => {
    const counts = {};
    calendarDays.forEach((day) => {
      counts[day] = 0;
    });

    visibleCalendarLaunches.forEach((launch) => {
      calendarDays.forEach((day) => {
        if (day >= launch.startDate && day < launch.endDate) {
          counts[day] += 1;
        }
      });
    });

    return counts;
  }, [calendarDays, visibleCalendarLaunches]);

  function updateLaunch(id, field, value) {
    setLaunches((prev) =>
      prev.map((launch) =>
        launch.id === id ? { ...launch, [field]: value } : launch
      )
    );
  }

  function moveLaunch(launchId, newDate) {
    setLaunches((prev) =>
      prev.map((launch) =>
        launch.id === launchId ? { ...launch, startDate: newDate } : launch
      )
    );
  }

  function addLaunch() {
    const nextId =
      launches.length > 0
        ? Math.max(...launches.map((launch) => launch.id)) + 1
        : 1;

    const defaultChannel =
      activeChannels.length > 0 ? activeChannels[0].name : "";

    setLaunches((prev) => [
      ...prev,
      {
        id: nextId,
        name: "",
        channel: defaultChannel,
        startDate: "",
        platform: "iOS",
        appVersion: "",
        audience: "",
        segments: "",
        priority: "Средний",
        planningStatus: "Запланирован",
        comment: "",
      },
    ]);
  }

  function removeLaunch(id) {
    const launch = launches.find((item) => item.id === id);
    const launchName = launch?.name?.trim() || "Без названия";
    const confirmed = window.confirm(
      `Удалить запуск «${launchName}»? Это действие нельзя отменить.`
    );
    if (!confirmed) return;

    setLaunches((prev) => prev.filter((launchItem) => launchItem.id !== id));
  }

  function duplicateLaunch(id) {
    const source = launches.find((launch) => launch.id === id);
    if (!source) return;

    const nextId =
      launches.length > 0
        ? Math.max(...launches.map((launch) => launch.id)) + 1
        : 1;

    setLaunches((prev) => [
      ...prev,
      {
        ...source,
        id: nextId,
        name: source.name ? `${source.name} (копия)` : "Копия запуска",
      },
    ]);
  }

  function suggestDateForLaunch(id) {
    const launch = launches.find((item) => item.id === id);
    if (!launch) return;

    if (!launch.startDate) {
      window.alert(
        "Сначала укажи дату старта, чтобы система нашла свободное окно."
      );
      return;
    }

    if (!launch.channel) {
      window.alert("Сначала выбери канал.");
      return;
    }

    const suggestedDate = getSuggestedStartDate(launch, launches, channels);

    if (!suggestedDate) {
      window.alert("Не удалось найти свободное окно.");
      return;
    }

    if (suggestedDate === launch.startDate) {
      window.alert("Текущий слот уже свободен — перенос не требуется.");
      return;
    }

    updateLaunch(id, "startDate", suggestedDate);

    window.alert(
      `Найдено ближайшее свободное окно: ${formatDate(suggestedDate)}`
    );
  }

  function autoResolveConflicts() {
    let updatedLaunches = [...launches]
      .sort((a, b) => {
        const aDate = a.startDate || "9999-12-31";
        const bDate = b.startDate || "9999-12-31";
        return aDate.localeCompare(bDate);
      })
      .map((item) => ({ ...item }));

    let changed = 0;

    for (let i = 0; i < updatedLaunches.length; i += 1) {
      const launch = updatedLaunches[i];
      if (isArchivedLaunch(launch)) continue;
      if (!launch.startDate || !launch.channel) continue;

      const suggested = getSuggestedStartDate(
        launch,
        updatedLaunches,
        channels
      );

      if (suggested && suggested !== launch.startDate) {
        updatedLaunches[i] = {
          ...launch,
          startDate: suggested,
        };
        changed += 1;
      }
    }

    setLaunches(updatedLaunches);

    window.alert(
      changed > 0
        ? `Готово. Автоматически перенесено запусков: ${changed}`
        : "Конфликтов для автоматического переноса не найдено."
    );
  }

  function addChannel() {
    const nextId =
      channels.length > 0
        ? Math.max(...channels.map((channel) => channel.id)) + 1
        : 1;

    setChannels((prev) => [
      ...prev,
      {
        id: nextId,
        name: `Новый канал ${nextId}`,
        duration: 5,
        status: "active",
      },
    ]);
  }

  function updateChannel(id, field, value) {
    const oldChannel = channels.find((channel) => channel.id === id);
    const oldName = oldChannel ? oldChannel.name : "";

    setChannels((prev) =>
      prev.map((channel) =>
        channel.id === id ? { ...channel, [field]: value } : channel
      )
    );

    if (field === "name" && oldName) {
      setLaunches((prev) =>
        prev.map((launch) =>
          launch.channel === oldName ? { ...launch, channel: value } : launch
        )
      );
    }
  }

  function archiveChannel(id) {
    setChannels((prev) =>
      prev.map((channel) =>
        channel.id === id ? { ...channel, status: "archived" } : channel
      )
    );
  }

  function restoreChannel(id) {
    setChannels((prev) =>
      prev.map((channel) =>
        channel.id === id ? { ...channel, status: "active" } : channel
      )
    );
  }

  function resetAllData() {
    const confirmed = window.confirm(
      "Сбросить все данные и вернуть стартовое состояние?"
    );
    if (!confirmed) return;

    localStorage.removeItem("crm_channels");
    localStorage.removeItem("crm_launches");
    setChannels(initialChannels);
    setLaunches(initialLaunches);
  }

  function exportLaunchesToCSV() {
    const headers = [
      "Название",
      "Канал",
      "Старт",
      "Конец",
      "Длительность",
      "Платформа",
      "Версия",
      "База",
      "Сегменты",
      "Приоритет",
      "Статус планирования",
      "Статус конфликта",
      "Комментарий",
    ];

    const rows = launchesWithStatus.map((launch) => [
      launch.name,
      launch.channel,
      launch.startDate,
      launch.endDate,
      launch.duration,
      launch.platform,
      launch.appVersion,
      launch.audience,
      launch.segments,
      launch.priority,
      launch.planningStatus,
      launch.conflictStatus === "conflict" ? "Есть конфликт" : "OK",
      launch.comment,
    ]);

    const csvContent = [headers, ...rows]
      .map((row) =>
        row
          .map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`)
          .join(";")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "crm_timing_planner.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  function moveCalendar(byDays) {
    const next = new Date(calendarStart + "T00:00:00");
    next.setDate(next.getDate() + byDays);
    setCalendarStart(next.toISOString().slice(0, 10));
  }

  function getHeatmapCellStyle(day) {
    const count = loadPerDay[day] || 0;

    if (count >= 6) {
      return { background: "#fecaca", color: "#7f1d1d" };
    }
    if (count >= 4) {
      return { background: "#fde68a", color: "#78350f" };
    }
    if (count >= 2) {
      return { background: "#dbeafe", color: "#1e3a8a" };
    }
    return { background: "#f8fafc", color: "#475569" };
  }

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <div style={styles.headerBlock}>
          <h1 style={styles.title}>CRM Timing Planner</h1>
          <p style={styles.subtitle}>
            Мини-инструмент для планирования CRM-коммуникаций без пересечений по
            времени, базе отправки, версии приложения и платформе.
          </p>
        </div>

        <div style={styles.tabRow}>
          <button
            style={activeTab === "launches" ? styles.tabActive : styles.tab}
            onClick={() => setActiveTab("launches")}
          >
            Запуски
          </button>
          <button
            style={activeTab === "channels" ? styles.tabActive : styles.tab}
            onClick={() => setActiveTab("channels")}
          >
            Каналы
          </button>
          <button
            style={activeTab === "conflicts" ? styles.tabActive : styles.tab}
            onClick={() => setActiveTab("conflicts")}
          >
            Конфликты
          </button>
          <button
            style={activeTab === "calendar" ? styles.tabActive : styles.tab}
            onClick={() => setActiveTab("calendar")}
          >
            Календарь
          </button>
        </div>

        <div style={styles.statsGrid}>
          <div style={styles.card}>
            <div style={styles.cardLabel}>Всего запусков</div>
            <div style={styles.cardValue}>{stats.total}</div>
          </div>
          <div style={styles.card}>
            <div style={styles.cardLabel}>Без конфликтов</div>
            <div style={styles.cardValue}>{stats.clean}</div>
          </div>
          <div style={styles.card}>
            <div style={styles.cardLabel}>С конфликтами</div>
            <div style={styles.cardValue}>{stats.conflicted}</div>
          </div>
        </div>

        {activeTab === "launches" && (
          <div style={styles.card}>
            <div style={styles.sectionHeader}>
              <h2 style={styles.sectionTitle}>План коммуникаций</h2>
              <div style={styles.headerButtons}>
                <button style={styles.primaryButton} onClick={addLaunch}>
                  + Добавить запуск
                </button>
                <button
                  style={styles.secondaryButton}
                  onClick={autoResolveConflicts}
                >
                  Auto resolve conflicts
                </button>
                <button
                  style={styles.secondaryButton}
                  onClick={exportLaunchesToCSV}
                >
                  Экспорт CSV
                </button>
                <button style={styles.secondaryButton} onClick={resetAllData}>
                  Сбросить данные
                </button>
              </div>
            </div>

            <div style={styles.filtersRow}>
              <input
                style={styles.input}
                placeholder="Поиск по названию, базе, сегменту, версии"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              <select
                style={styles.select}
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
              >
                <option value="Все">Все каналы</option>
                {channels.map((channel) => (
                  <option key={channel.id} value={channel.name}>
                    {channel.name}
                  </option>
                ))}
              </select>

              <select
                style={styles.select}
                value={conflictFilter}
                onChange={(e) => setConflictFilter(e.target.value)}
              >
                <option value="Все">Все статусы</option>
                <option value="С конфликтом">С конфликтом</option>
                <option value="Без конфликта">Без конфликта</option>
              </select>
            </div>

            <div style={styles.infoBar}>
              Ограничение частоты: не более <b>{FREQUENCY_LIMIT}</b>{" "}
              коммуникаций на одну базу за <b>{FREQUENCY_WINDOW_DAYS}</b> дней в
              одном контексте платформы/версии.
            </div>

            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Название</th>
                    <th style={styles.th}>Канал</th>
                    <th style={styles.th}>Старт</th>
                    <th style={styles.th}>Длительность</th>
                    <th style={styles.th}>Конец</th>
                    <th style={styles.th}>Платформа</th>
                    <th style={styles.th}>Версия</th>
                    <th style={styles.th}>База</th>
                    <th style={styles.th}>Сегменты</th>
                    <th style={styles.th}>Приоритет</th>
                    <th style={styles.th}>Статус планирования</th>
                    <th style={styles.th}>Комментарий</th>
                    <th style={styles.th}>Конфликт</th>
                    <th style={styles.th}>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLaunches.map((launch) => (
                    <tr key={launch.id}>
                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          value={launch.name}
                          onChange={(e) =>
                            updateLaunch(launch.id, "name", e.target.value)
                          }
                          placeholder="Название"
                        />
                      </td>

                      <td style={styles.td}>
                        <select
                          style={styles.select}
                          value={launch.channel}
                          onChange={(e) =>
                            updateLaunch(launch.id, "channel", e.target.value)
                          }
                        >
                          {activeChannels.map((channel) => (
                            <option key={channel.id} value={channel.name}>
                              {channel.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          type="date"
                          value={launch.startDate}
                          onChange={(e) =>
                            updateLaunch(launch.id, "startDate", e.target.value)
                          }
                        />
                      </td>

                      <td style={styles.td}>{launch.duration} дн.</td>
                      <td style={styles.td}>{formatDate(launch.endDate)}</td>

                      <td style={styles.td}>
                        <select
                          style={styles.select}
                          value={launch.platform}
                          onChange={(e) =>
                            updateLaunch(launch.id, "platform", e.target.value)
                          }
                        >
                          <option value="iOS">iOS</option>
                          <option value="Android">Android</option>
                          <option value="Web">Web</option>
                          <option value="All">All</option>
                        </select>
                      </td>

                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          value={launch.appVersion}
                          onChange={(e) =>
                            updateLaunch(
                              launch.id,
                              "appVersion",
                              e.target.value
                            )
                          }
                          placeholder="Например: 6.12.0"
                        />
                      </td>

                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          value={launch.audience}
                          onChange={(e) =>
                            updateLaunch(launch.id, "audience", e.target.value)
                          }
                          placeholder="База"
                        />
                      </td>

                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          value={launch.segments}
                          onChange={(e) =>
                            updateLaunch(launch.id, "segments", e.target.value)
                          }
                          placeholder="Через ;"
                        />
                      </td>

                      <td style={styles.td}>
                        <select
                          style={styles.select}
                          value={launch.priority}
                          onChange={(e) =>
                            updateLaunch(launch.id, "priority", e.target.value)
                          }
                        >
                          <option value="Низкий">Низкий</option>
                          <option value="Средний">Средний</option>
                          <option value="Высокий">Высокий</option>
                        </select>
                      </td>

                      <td style={styles.td}>
                        <select
                          style={styles.select}
                          value={launch.planningStatus}
                          onChange={(e) =>
                            updateLaunch(
                              launch.id,
                              "planningStatus",
                              e.target.value
                            )
                          }
                        >
                          <option value="Запланирован">Запланирован</option>
                          <option value="Активен">Активен</option>
                          <option value="Завершен">Завершен</option>
                          <option value="Архив">Архив</option>
                        </select>
                      </td>

                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          value={launch.comment}
                          onChange={(e) =>
                            updateLaunch(launch.id, "comment", e.target.value)
                          }
                          placeholder="Комментарий"
                        />
                      </td>

                      <td style={styles.td}>
                        {launch.issues.length > 0 ? (
                          <div style={styles.conflictBox}>
                            <div style={styles.conflictTitle}>
                              Есть конфликт
                            </div>
                            <ul style={styles.issueList}>
                              {launch.issues.map((issue, index) => (
                                <li key={index}>{issue}</li>
                              ))}
                            </ul>
                          </div>
                        ) : (
                          <div style={styles.okBox}>Всё ок</div>
                        )}
                      </td>

                      <td style={styles.td}>
                        <div style={styles.actionsCol}>
                          <button
                            style={styles.secondaryButton}
                            onClick={() => duplicateLaunch(launch.id)}
                          >
                            Дублировать
                          </button>
                          <button
                            style={styles.secondaryButton}
                            onClick={() => suggestDateForLaunch(launch.id)}
                          >
                            Найти окно
                          </button>
                          <button
                            style={styles.dangerButton}
                            onClick={() => removeLaunch(launch.id)}
                          >
                            Удалить
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredLaunches.length === 0 && (
                    <tr>
                      <td style={styles.emptyCell} colSpan={14}>
                        Ничего не найдено.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "channels" && (
          <div style={styles.card}>
            <div style={styles.sectionHeader}>
              <h2 style={styles.sectionTitle}>Справочник каналов</h2>
              <button style={styles.primaryButton} onClick={addChannel}>
                + Добавить канал
              </button>
            </div>

            <div style={styles.tableWrap}>
              <table style={styles.table}>
                <thead>
                  <tr>
                    <th style={styles.th}>Название канала</th>
                    <th style={styles.th}>Длительность</th>
                    <th style={styles.th}>Статус</th>
                    <th style={styles.th}>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {channels.map((channel) => (
                    <tr key={channel.id}>
                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          value={channel.name}
                          onChange={(e) =>
                            updateChannel(channel.id, "name", e.target.value)
                          }
                        />
                      </td>
                      <td style={styles.td}>
                        <input
                          style={styles.input}
                          type="number"
                          min="1"
                          value={channel.duration}
                          onChange={(e) =>
                            updateChannel(
                              channel.id,
                              "duration",
                              Number(e.target.value)
                            )
                          }
                        />
                      </td>
                      <td style={styles.td}>
                        <span
                          style={
                            channel.status === "active"
                              ? styles.badgeActive
                              : styles.badgeArchived
                          }
                        >
                          {channel.status === "active"
                            ? "Активный"
                            : "Архивный"}
                        </span>
                      </td>
                      <td style={styles.td}>
                        {channel.status === "active" ? (
                          <button
                            style={styles.secondaryButton}
                            onClick={() => archiveChannel(channel.id)}
                          >
                            Архивировать
                          </button>
                        ) : (
                          <button
                            style={styles.secondaryButton}
                            onClick={() => restoreChannel(channel.id)}
                          >
                            Восстановить
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "conflicts" && (
          <div style={styles.card}>
            <div style={styles.sectionHeader}>
              <h2 style={styles.sectionTitle}>Активные конфликты</h2>
            </div>

            {flatConflicts.length === 0 ? (
              <div style={styles.okLargeBox}>Сейчас конфликтов нет.</div>
            ) : (
              <div style={styles.conflictsList}>
                {flatConflicts.map((item) => (
                  <div key={item.id} style={styles.conflictItem}>
                    <div style={styles.conflictItemTitle}>
                      {item.launchName}
                    </div>
                    <div style={styles.conflictItemText}>{item.issue}</div>
                    <div style={styles.conflictItemMeta}>
                      {item.channel} • {item.platform} • {item.appVersion} •{" "}
                      {item.period}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "calendar" && (
          <div style={styles.card}>
            <div style={styles.sectionHeader}>
              <h2 style={styles.sectionTitle}>Календарный вид</h2>
              <div style={styles.headerButtons}>
                <button
                  style={styles.secondaryButton}
                  onClick={() => setCalendarStart(todayISO)}
                >
                  Сегодня
                </button>
                <button
                  style={styles.secondaryButton}
                  onClick={() => moveCalendar(-calendarRange)}
                >
                  ←
                </button>
                <button
                  style={styles.secondaryButton}
                  onClick={() => moveCalendar(calendarRange)}
                >
                  →
                </button>
                <select
                  style={styles.selectCompact}
                  value={calendarRange}
                  onChange={(e) => setCalendarRange(Number(e.target.value))}
                >
                  <option value={14}>2 недели</option>
                  <option value={30}>Месяц</option>
                </select>
                <button
                  style={styles.secondaryButton}
                  onClick={autoResolveConflicts}
                >
                  Auto resolve conflicts
                </button>
              </div>
            </div>

            <div style={styles.calendarLegend}>
              <div style={styles.legendItem}>
                <span
                  style={{ ...styles.legendColor, background: "#c7d2fe" }}
                />
                iOS
              </div>
              <div style={styles.legendItem}>
                <span
                  style={{ ...styles.legendColor, background: "#bbf7d0" }}
                />
                Android
              </div>
              <div style={styles.legendItem}>
                <span
                  style={{ ...styles.legendColor, background: "#fde68a" }}
                />
                Web
              </div>
              <div style={styles.legendItem}>
                <span
                  style={{
                    ...styles.legendColor,
                    background: "#ffffff",
                    border: "2px solid #ef4444",
                  }}
                />
                Есть конфликт
              </div>
            </div>

            <div style={styles.heatmapRow}>
              {calendarDays.map((day) => {
                const cellStyle = getHeatmapCellStyle(day);
                return (
                  <div
                    key={`heat-${day}`}
                    style={{ ...styles.heatmapCell, ...cellStyle }}
                    title={`Нагрузка: ${
                      loadPerDay[day] || 0
                    } активных запусков`}
                  >
                    <div style={styles.heatmapDate}>{formatShortDate(day)}</div>
                    <div style={styles.heatmapCount}>
                      {loadPerDay[day] || 0}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={styles.calendarWrap}>
              <div
                style={{
                  ...styles.calendarGrid,
                  gridTemplateColumns: `220px repeat(${calendarDays.length}, minmax(48px, 1fr))`,
                }}
              >
                <div style={styles.calendarHeaderCellSticky}>Канал</div>
                {calendarDays.map((day) => (
                  <div key={day} style={styles.calendarHeaderCell}>
                    <div style={styles.calendarHeaderTop}>
                      {formatShortDate(day)}
                    </div>
                    <div style={styles.calendarHeaderBottom}>
                      {formatWeekday(day)}
                    </div>
                  </div>
                ))}

                {activeChannels.map((channel) => {
                  const channelLaunches = visibleCalendarLaunches.filter(
                    (launch) => launch.channel === channel.name
                  );

                  return (
                    <React.Fragment key={channel.id}>
                      <div style={styles.calendarChannelCell}>
                        {channel.name}
                      </div>

                      {calendarDays.map((day) => {
                        const launchesOnDay = channelLaunches.filter(
                          (launch) =>
                            day >= launch.startDate && day < launch.endDate
                        );

                        const hasConflict = launchesOnDay.some(
                          (launch) => launch.conflictStatus === "conflict"
                        );

                        return (
                          <div
                            key={`${channel.id}-${day}`}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              const launchId = Number(
                                e.dataTransfer.getData("launchId")
                              );
                              moveLaunch(launchId, day);
                            }}
                            style={{
                              ...styles.calendarDayCell,
                              background: hasConflict ? "#fff1f2" : "#fff",
                            }}
                          >
                            {launchesOnDay.map((launch) => (
                              <div
                                key={`${launch.id}-${day}`}
                                draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.setData("launchId", launch.id);
                                }}
                                title={`${launch.name || "Без названия"} | ${
                                  launch.platform
                                } | ${launch.appVersion} | ${formatDate(
                                  launch.startDate
                                )}–${formatDate(launch.endDate)}`}
                                style={{
                                  ...styles.calendarLaunchPill,
                                  background: getPlatformColor(launch.platform),
                                  border:
                                    launch.conflictStatus === "conflict"
                                      ? "2px solid #ef4444"
                                      : "1px solid #d1d5db",
                                }}
                              >
                                <div style={styles.calendarLaunchName}>
                                  {launch.name || "Без названия"}
                                </div>
                                <div style={styles.calendarLaunchMeta}>
                                  {launch.priority}
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f4f6f8",
    padding: "24px",
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    color: "#1f2937",
  },
  container: {
    maxWidth: "1600px",
    margin: "0 auto",
  },
  headerBlock: {
    marginBottom: "20px",
  },
  title: {
    margin: 0,
    fontSize: "32px",
    fontWeight: 700,
  },
  subtitle: {
    marginTop: "8px",
    color: "#6b7280",
    fontSize: "14px",
    lineHeight: 1.5,
  },
  tabRow: {
    display: "flex",
    gap: "10px",
    marginBottom: "20px",
    flexWrap: "wrap",
  },
  tab: {
    padding: "10px 16px",
    borderRadius: "12px",
    border: "1px solid #d1d5db",
    background: "#fff",
    cursor: "pointer",
    fontWeight: 500,
  },
  tabActive: {
    padding: "10px 16px",
    borderRadius: "12px",
    border: "1px solid #111827",
    background: "#111827",
    color: "#fff",
    cursor: "pointer",
    fontWeight: 600,
  },
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "16px",
    marginBottom: "20px",
  },
  card: {
    background: "#fff",
    borderRadius: "20px",
    padding: "20px",
    boxShadow: "0 2px 10px rgba(0,0,0,0.05)",
    marginBottom: "20px",
  },
  cardLabel: {
    color: "#6b7280",
    fontSize: "14px",
    marginBottom: "8px",
  },
  cardValue: {
    fontSize: "30px",
    fontWeight: 700,
  },
  sectionHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    marginBottom: "16px",
    flexWrap: "wrap",
  },
  sectionTitle: {
    margin: 0,
    fontSize: "22px",
  },
  headerButtons: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
    alignItems: "center",
  },
  primaryButton: {
    padding: "10px 16px",
    borderRadius: "12px",
    border: "none",
    background: "#111827",
    color: "#fff",
    cursor: "pointer",
    fontWeight: 600,
  },
  secondaryButton: {
    padding: "8px 12px",
    borderRadius: "10px",
    border: "1px solid #d1d5db",
    background: "#fff",
    cursor: "pointer",
    fontSize: "13px",
  },
  dangerButton: {
    padding: "8px 12px",
    borderRadius: "10px",
    border: "1px solid #fecaca",
    background: "#fff1f2",
    color: "#b91c1c",
    cursor: "pointer",
    fontSize: "13px",
  },
  filtersRow: {
    display: "grid",
    gridTemplateColumns: "2fr 1fr 1fr",
    gap: "12px",
    marginBottom: "16px",
  },
  infoBar: {
    background: "#f8fafc",
    border: "1px solid #e2e8f0",
    color: "#475569",
    padding: "10px 12px",
    borderRadius: "12px",
    fontSize: "13px",
    marginBottom: "16px",
  },
  input: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: "10px",
    border: "1px solid #d1d5db",
    fontSize: "14px",
    boxSizing: "border-box",
  },
  select: {
    width: "100%",
    padding: "10px 12px",
    borderRadius: "10px",
    border: "1px solid #d1d5db",
    fontSize: "14px",
    background: "#fff",
    boxSizing: "border-box",
  },
  selectCompact: {
    padding: "8px 10px",
    borderRadius: "10px",
    border: "1px solid #d1d5db",
    fontSize: "13px",
    background: "#fff",
  },
  tableWrap: {
    overflowX: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    minWidth: "1600px",
  },
  th: {
    textAlign: "left",
    fontSize: "13px",
    color: "#6b7280",
    padding: "10px",
    borderBottom: "1px solid #e5e7eb",
    verticalAlign: "top",
  },
  td: {
    padding: "10px",
    borderBottom: "1px solid #f1f5f9",
    verticalAlign: "top",
  },
  actionsCol: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: "120px",
  },
  conflictBox: {
    background: "#fef2f2",
    border: "1px solid #fecaca",
    borderRadius: "12px",
    padding: "10px",
    minWidth: "220px",
  },
  conflictTitle: {
    fontWeight: 700,
    color: "#b91c1c",
    marginBottom: "6px",
  },
  issueList: {
    margin: 0,
    paddingLeft: "18px",
    color: "#991b1b",
    fontSize: "12px",
  },
  okBox: {
    background: "#ecfdf5",
    border: "1px solid #a7f3d0",
    borderRadius: "12px",
    padding: "10px",
    color: "#047857",
    fontWeight: 600,
    textAlign: "center",
    minWidth: "120px",
  },
  okLargeBox: {
    background: "#ecfdf5",
    border: "1px solid #a7f3d0",
    borderRadius: "14px",
    padding: "16px",
    color: "#047857",
    fontWeight: 600,
  },
  badgeActive: {
    display: "inline-block",
    padding: "6px 10px",
    borderRadius: "999px",
    background: "#d1fae5",
    color: "#047857",
    fontSize: "12px",
    fontWeight: 600,
  },
  badgeArchived: {
    display: "inline-block",
    padding: "6px 10px",
    borderRadius: "999px",
    background: "#e5e7eb",
    color: "#4b5563",
    fontSize: "12px",
    fontWeight: 600,
  },
  conflictsList: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
  },
  conflictItem: {
    background: "#fef2f2",
    border: "1px solid #fecaca",
    borderRadius: "14px",
    padding: "14px",
  },
  conflictItemTitle: {
    fontWeight: 700,
    color: "#991b1b",
    marginBottom: "6px",
  },
  conflictItemText: {
    color: "#b91c1c",
    marginBottom: "6px",
  },
  conflictItemMeta: {
    color: "#7f1d1d",
    fontSize: "12px",
  },
  emptyCell: {
    textAlign: "center",
    padding: "20px",
    color: "#6b7280",
  },
  calendarLegend: {
    display: "flex",
    gap: "16px",
    flexWrap: "wrap",
    marginBottom: "12px",
  },
  legendItem: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    color: "#4b5563",
  },
  legendColor: {
    width: "16px",
    height: "16px",
    borderRadius: "4px",
    border: "1px solid #d1d5db",
    display: "inline-block",
  },
  heatmapRow: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(64px, 1fr))",
    gap: "8px",
    marginBottom: "14px",
  },
  heatmapCell: {
    borderRadius: "12px",
    padding: "8px",
    border: "1px solid #e5e7eb",
    textAlign: "center",
  },
  heatmapDate: {
    fontSize: "11px",
    marginBottom: "4px",
  },
  heatmapCount: {
    fontWeight: 700,
    fontSize: "16px",
  },
  calendarWrap: {
    overflowX: "auto",
    border: "1px solid #e5e7eb",
    borderRadius: "16px",
  },
  calendarGrid: {
    display: "grid",
    minWidth: "1100px",
  },
  calendarHeaderCellSticky: {
    position: "sticky",
    left: 0,
    zIndex: 3,
    background: "#f8fafc",
    borderBottom: "1px solid #e5e7eb",
    borderRight: "1px solid #e5e7eb",
    padding: "10px",
    fontWeight: 700,
    fontSize: "13px",
  },
  calendarHeaderCell: {
    background: "#f8fafc",
    borderBottom: "1px solid #e5e7eb",
    borderRight: "1px solid #e5e7eb",
    padding: "8px 4px",
    textAlign: "center",
    minHeight: "52px",
  },
  calendarHeaderTop: {
    fontWeight: 700,
    fontSize: "12px",
  },
  calendarHeaderBottom: {
    fontSize: "11px",
    color: "#6b7280",
    marginTop: "4px",
  },
  calendarChannelCell: {
    position: "sticky",
    left: 0,
    zIndex: 2,
    background: "#fff",
    borderRight: "1px solid #e5e7eb",
    borderBottom: "1px solid #e5e7eb",
    padding: "10px",
    fontWeight: 600,
    minHeight: "64px",
    display: "flex",
    alignItems: "center",
  },
  calendarDayCell: {
    borderRight: "1px solid #f1f5f9",
    borderBottom: "1px solid #e5e7eb",
    minHeight: "64px",
    padding: "4px",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  calendarLaunchPill: {
    borderRadius: "8px",
    padding: "4px 6px",
    fontSize: "10px",
    lineHeight: 1.2,
    overflow: "hidden",
    cursor: "grab",
  },
  calendarLaunchName: {
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    fontWeight: 600,
  },
  calendarLaunchMeta: {
    fontSize: "9px",
    marginTop: "2px",
    opacity: 0.8,
  },
};
