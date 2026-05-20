export function formatRelativeTime(ts: number | null | undefined): string | null {
  if (!ts) return null;
  const diffMs = Date.now() - ts;
  if (diffMs < 0) return "just now";
  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day}d ago`;
  const month = Math.floor(day / 30);
  if (month < 12) return `${month}mo ago`;
  const yr = Math.floor(month / 12);
  return `${yr}y ago`;
}

export function basename(p: string): string {
  const cleaned = p.replace(/[/\\]+$/, "");
  const idx = Math.max(cleaned.lastIndexOf("/"), cleaned.lastIndexOf("\\"));
  return idx >= 0 ? cleaned.slice(idx + 1) : cleaned;
}

export function stackLabel(stack: string): string {
  switch (stack) {
    case "node":
      return "Node";
    case "python":
      return "Python";
    case "mixed":
      return "Mixed";
    default:
      return "Unknown";
  }
}

export function ideLabel(ide: string): string {
  switch (ide) {
    case "vscode":
      return "VS Code";
    case "pycharm":
      return "PyCharm";
    case "custom":
      return "Custom";
    default:
      return ide;
  }
}
