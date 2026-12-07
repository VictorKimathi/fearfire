const timeFormatter = new Intl.DateTimeFormat('en-KE', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-KE', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export function formatTime24(timestamp: number): string {
  return timeFormatter.format(new Date(timestamp));
}

export function formatDateTime24(timestamp: number): string {
  return dateTimeFormatter.format(new Date(timestamp));
}

export function formatDurationSeconds(totalSeconds: number): string {
  const secs = Math.max(0, Math.round(totalSeconds));
  if (secs < 60) {
    return `${secs} s`;
  }
  const minutes = Math.floor(secs / 60);
  const rem = secs % 60;
  return rem === 0 ? `${minutes} min` : `${minutes} min ${rem} s`;
}
