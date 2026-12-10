/** Pack/unpack private session notes: title + rich body in one HTML string. */

const TITLE_CLASS = "session-note-title";
const BODY_CLASS = "session-note-body";

export type SessionNoteTitleStyle = {
  color?: string;
  fontSize?: "sm" | "md" | "lg";
  underline?: boolean;
};

const FONT_SIZE_PX: Record<NonNullable<SessionNoteTitleStyle["fontSize"]>, string> = {
  sm: "0.95rem",
  md: "1.1rem",
  lg: "1.3rem",
};

export function stripSessionNoteHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleStyleToCss(style?: SessionNoteTitleStyle): string {
  const parts = [
    "font-weight:700",
    `text-decoration:${style?.underline === false ? "none" : "underline"}`,
    `text-underline-offset:0.18em`,
    `font-size:${FONT_SIZE_PX[style?.fontSize ?? "md"]}`,
    `color:${style?.color?.trim() || "#ffffff"}`,
  ];
  return parts.join(";");
}

function parseTitleStyle(styleAttr: string | null): SessionNoteTitleStyle {
  if (!styleAttr) {
    return { color: "#ffffff", fontSize: "md", underline: true };
  }
  const color = styleAttr.match(/color:\s*([^;]+)/i)?.[1]?.trim();
  const fontSizeRaw = styleAttr.match(/font-size:\s*([^;]+)/i)?.[1]?.trim();
  const deco = styleAttr.match(/text-decoration:\s*([^;]+)/i)?.[1]?.trim();
  let fontSize: SessionNoteTitleStyle["fontSize"] = "md";
  if (fontSizeRaw?.includes("0.95") || fontSizeRaw === "14px") fontSize = "sm";
  else if (fontSizeRaw?.includes("1.3") || fontSizeRaw === "21px") fontSize = "lg";
  return {
    color: color || "#ffffff",
    fontSize,
    underline: !(deco && /none/i.test(deco)),
  };
}

export function packSessionNote(
  title: string,
  bodyHtml: string,
  titleStyle?: SessionNoteTitleStyle
): string {
  const t = title.trim();
  const body = (bodyHtml || "").trim() || "<p></p>";
  if (!t) return body;
  const safeTitle = t
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
  const style = titleStyleToCss(titleStyle);
  return `<div data-session-note="1"><h3 class="${TITLE_CLASS}" style="${style}">${safeTitle}</h3><div class="${BODY_CLASS}">${body}</div></div>`;
}

export function unpackSessionNote(html: string): {
  title: string;
  bodyHtml: string;
  hasStructuredTitle: boolean;
  titleStyle: SessionNoteTitleStyle;
} {
  const raw = (html ?? "").trim();
  const defaultStyle: SessionNoteTitleStyle = {
    color: "#ffffff",
    fontSize: "md",
    underline: true,
  };
  if (!raw) {
    return {
      title: "",
      bodyHtml: "",
      hasStructuredTitle: false,
      titleStyle: defaultStyle,
    };
  }

  if (typeof window !== "undefined") {
    const doc = new DOMParser().parseFromString(raw, "text/html");
    const root = doc.body.querySelector("[data-session-note]");
    const titleEl =
      (root?.querySelector(`h3.${TITLE_CLASS}`) as HTMLElement | null) ??
      (doc.body.querySelector(`h3.${TITLE_CLASS}`) as HTMLElement | null);
    const bodyEl =
      root?.querySelector(`.${BODY_CLASS}`) ??
      doc.body.querySelector(`.${BODY_CLASS}`);
    if (titleEl || bodyEl) {
      return {
        title: (titleEl?.textContent ?? "").trim(),
        bodyHtml: bodyEl ? bodyEl.innerHTML : raw,
        hasStructuredTitle: Boolean(titleEl?.textContent?.trim()),
        titleStyle: parseTitleStyle(titleEl?.getAttribute("style") ?? null),
      };
    }
  } else {
    const titleMatch = raw.match(
      new RegExp(
        `<h3[^>]*class=["'][^"']*${TITLE_CLASS}[^"']*["'][^>]*>([\\s\\S]*?)<\\/h3>`,
        "i"
      )
    );
    const styleMatch = raw.match(
      new RegExp(
        `<h3[^>]*class=["'][^"']*${TITLE_CLASS}[^"']*["'][^>]*style=["']([^"']*)["']`,
        "i"
      )
    );
    const bodyMatch = raw.match(
      new RegExp(
        `<div[^>]*class=["'][^"']*${BODY_CLASS}[^"']*["'][^>]*>([\\s\\S]*?)<\\/div>`,
        "i"
      )
    );
    if (titleMatch || bodyMatch) {
      const title = (titleMatch?.[1] ?? "")
        .replace(/<[^>]*>/g, "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .trim();
      return {
        title,
        bodyHtml: bodyMatch?.[1] ?? raw,
        hasStructuredTitle: Boolean(title),
        titleStyle: parseTitleStyle(styleMatch?.[1] ?? null),
      };
    }
  }

  const plain = stripSessionNoteHtml(raw);
  const firstLine = plain.split(/(?<=[.!?])\s+|\n/)[0]?.trim() ?? plain;
  const title =
    firstLine.length > 72 ? `${firstLine.slice(0, 72)}…` : firstLine;
  return {
    title: title || "Notiz",
    bodyHtml: raw,
    hasStructuredTitle: false,
    titleStyle: defaultStyle,
  };
}

/** Long enough to warrant collapse (≈ >3–4 lines, images, etc.). */
export function sessionNoteNeedsCollapse(bodyHtml: string): boolean {
  if (!bodyHtml?.trim()) return false;
  if (/<img\b/i.test(bodyHtml)) return true;
  const plain = stripSessionNoteHtml(bodyHtml);
  if (plain.length > 200) return true;
  const blocks = (bodyHtml.match(/<(p|li|div|br|h[1-6])\b/gi) ?? []).length;
  if (blocks > 4) return true;
  const lines = plain.split(/\n/).filter((l) => l.trim()).length;
  return lines > 4;
}

export function sessionNotePreviewText(bodyHtml: string, max = 160): string {
  const plain = stripSessionNoteHtml(bodyHtml);
  if (!plain) return "";
  return plain.length > max ? `${plain.slice(0, max)}…` : plain;
}
