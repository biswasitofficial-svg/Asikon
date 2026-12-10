export const profileAccounts = [
  ["instagram", "Instagram", ["instagram.com"]],
  ["tiktok", "TikTok", ["tiktok.com"]],
  ["youtube", "YouTube", ["youtube.com", "youtu.be"]],
  ["pinterest", "Pinterest", ["pinterest.com", "pin.it"]],
  ["email", "Email", []],
];

export function profileLink(key, value) {
  if (typeof value !== "string" || !value.trim() || value.length > 700) return "";
  const input = value.trim();
  if (key === "email") return /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(input) ? "mailto:" + input : "";
  const account = profileAccounts.find(([id]) => id === key);
  try {
    const url = new URL(input);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        !account?.[2].includes(url.hostname.replace(/^(www\.|m\.)/, ""))) return "";
    return url.href;
  } catch { return ""; }
}
