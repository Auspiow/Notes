function updateSiteUptime() {
  const el = document.getElementById("site-uptime");
  if (!el) return;

  const startStr = el.dataset.start || "2026-12-20";
  const start = new Date(
    startStr.includes("T") ? startStr : `${startStr}T00:00:00+08:00`
  );
  if (Number.isNaN(start.getTime())) return;

  const diffMs = Math.max(0, Date.now() - start.getTime());
  const totalHours = Math.floor(diffMs / 3600000);
  const totalDays = Math.floor(totalHours / 24);

  let text;
  if (totalDays < 1) {
    text = totalHours < 1 ? "不足 1 小时" : `${totalHours} 小时`;
  } else if (totalDays < 365) {
    text = `${totalDays} 天`;
  } else {
    const years = Math.floor(totalDays / 365);
    const days = totalDays % 365;
    text = days > 0 ? `${years} 年 ${days} 天` : `${years} 年`;
  }

  el.textContent = text;
}

if (typeof document$ !== "undefined") {
  document$.subscribe(updateSiteUptime);
} else {
  document.addEventListener("DOMContentLoaded", updateSiteUptime);
}
