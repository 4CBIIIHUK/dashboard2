export function clampShare(value, fallback = 20) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(0, n));
}

export function ratePerThousand(settings) {
  return Number(settings.cpm) * Number(settings.usd_rate) + Number(settings.rpm);
}

export function revenueFromViews(views, settings) {
  return (Number(views) / 1000) * ratePerThousand(settings);
}

export function splitVideoRevenue(video, member, settings) {
  const views = Number(video?.views_count) || 0;
  const cpm = Number(settings.cpm) || 0;
  const rpm = Number(settings.rpm) || 0;
  const usd = Number(settings.usd_rate) || 0;
  const cpmAmount = (views / 1000) * cpm;
  const rpmAmount = (views / 1000) * rpm;
  const revenue = (views / 1000) * (cpm * usd + rpm);

  if (member?.is_owner) {
    return { views, cpmAmount, rpmAmount, revenue, ownerShare: revenue, executorShare: 0 };
  }

  const execPct = clampShare(settings.executor_share);
  return {
    views,
    cpmAmount,
    rpmAmount,
    revenue,
    ownerShare: revenue * (1 - execPct / 100),
    executorShare: revenue * (execPct / 100),
  };
}

export function aggregateIncome(videos, members, settings) {
  const memberList = Array.isArray(members) ? members : [];
  const videoList = Array.isArray(videos) ? videos : [];
  const knownIds = new Set(memberList.map((member) => member.id));

  const rows = memberList.map((member) => {
    const memberVideos = videoList.filter((video) => video.member_id === member.id);
    return sumMemberRow(member, memberVideos, settings);
  });

  const orphans = videoList.filter((video) => !video.member_id || !knownIds.has(video.member_id));
  if (orphans.length) {
    rows.push(sumMemberRow({ id: "orphan", name: "Без исполнителя", is_owner: false }, orphans, settings));
  }

  const totals = rows.reduce(
    (result, row) => ({
      views: result.views + row.views,
      cpm: result.cpm + row.cpmAmount,
      rpm: result.rpm + row.rpmAmount,
      revenue: result.revenue + row.revenue,
      ownerShare: result.ownerShare + row.ownerShare,
      executorShare: result.executorShare + row.executorShare,
    }),
    { views: 0, cpm: 0, rpm: 0, revenue: 0, ownerShare: 0, executorShare: 0 },
  );

  return { rows, totals };
}

function sumMemberRow(member, memberVideos, settings) {
  let views = 0;
  let cpmAmount = 0;
  let rpmAmount = 0;
  let revenue = 0;
  let ownerShare = 0;
  let executorShare = 0;

  memberVideos.forEach((video) => {
    const split = splitVideoRevenue(video, member, settings);
    views += split.views;
    cpmAmount += split.cpmAmount;
    rpmAmount += split.rpmAmount;
    revenue += split.revenue;
    ownerShare += split.ownerShare;
    executorShare += split.executorShare;
  });

  return { member, views, cpmAmount, rpmAmount, revenue, ownerShare, executorShare };
}
