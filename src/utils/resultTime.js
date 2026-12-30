export function parseDurationSeconds(value) {
  if (typeof value === "number") return value;
  if (value && typeof value === "object" && Number.isFinite(value.seconds))
    return value.seconds + (value.nano || 0) / 1e9;
  if (typeof value !== "string") return null;

  const match = value.match(
    /^(-)?P(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i,
  );
  if (!match) return null;
  const seconds =
    Number(match[2] || 0) * 86400 +
    Number(match[3] || 0) * 3600 +
    Number(match[4] || 0) * 60 +
    Number(match[5] || 0);
  return match[1] ? -seconds : seconds;
}

export function formatDuration(seconds, language) {
  if (!Number.isFinite(seconds)) return "—";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = seconds % 60;
  const secondText = new Intl.NumberFormat(language, {
    minimumIntegerDigits: 2,
    minimumFractionDigits: remaining % 1 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(remaining);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${secondText.padStart(2, "0")}`;
}

export function formatDurationInput(value) {
  const seconds = parseDurationSeconds(value);
  if (seconds === null || seconds < 0) return "";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = (seconds % 60)
    .toFixed(6)
    .replace(/0+$/, "")
    .replace(/\.$/, "");
  return `${hours}:${String(minutes).padStart(2, "0")}:${remaining.padStart(2, "0")}`;
}

export function durationInputToIso(value) {
  if (!value?.trim()) return null;
  const match = value.trim().match(/^(\d+):([0-5]\d):([0-5]\d(?:\.\d{1,9})?)$/);
  if (!match) return null;
  return `PT${Number(match[1])}H${Number(match[2])}M${Number(match[3])}S`;
}
