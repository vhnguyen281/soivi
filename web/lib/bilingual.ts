import type { Lang } from "./format";

/** The title, version line and changelog are written "vi · en" or "vi / en": keep one side. */
export function oneLanguage(md: string, lang: Lang): string {
  const side = (a: string, b: string) => (lang === "vi" ? a : b);
  return md
    .split("\n")
    .map((line) => {
      const heading = /^(#+ )(.+?) · (.+)$/.exec(line);
      if (heading) return heading[1] + side(heading[2], heading[3]);
      if (line.startsWith("|")) {
        return line.replace(/\|\s*([^|]+?) \/ ([^|]+?)\s*(?=\|)/g, (_, a: string, b: string) => `| ${side(a, b)} `);
      }
      // "**Phiên bản / Version: 1.2.0** (...). Vietnamese sentence. / English sentence."
      const version = /^\*\*(.+?) \/ (.+?): ([^*]+)\*\*(.*?)\. (.+) \/ (.+)$/.exec(line);
      if (version) {
        const [, lv, le, num, code, vi, en] = version;
        return `**${side(lv, le)}: ${num}**${code}. ${side(vi, en)}`;
      }
      return line;
    })
    .join("\n");
}
