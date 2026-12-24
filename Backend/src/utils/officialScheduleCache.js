const scheduleCache = new Map();
const SCHEDULE_CACHE_TTL = 30 * 1000; // 30 seconds

export const getCachedOfficialSchedule = (scheduleId) => {
  if (!scheduleId) return null;
  const cached = scheduleCache.get(String(scheduleId));
  return cached && cached.expiresAt > Date.now() ? cached.schedule : null;
};

export const setCachedOfficialSchedule = (scheduleId, schedule) => {
  if (!scheduleId || !schedule) return;
  scheduleCache.set(String(scheduleId), {
    schedule,
    expiresAt: Date.now() + SCHEDULE_CACHE_TTL,
  });
};

export const clearOfficialScheduleCache = (scheduleId) => {
  if (scheduleId) scheduleCache.delete(String(scheduleId));
};

setInterval(() => {
  const now = Date.now();
  for (const [key, val] of scheduleCache.entries()) {
    if (val.expiresAt <= now) scheduleCache.delete(key);
  }
}, 5 * 60 * 1000).unref();
