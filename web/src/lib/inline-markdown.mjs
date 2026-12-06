import { marked } from "marked";

function safeUrl(href) {
  if (typeof href !== "string" || href.trim() === "" || /[\s\\]/.test(href)) {
    throw new Error("Inline link URL is empty or unsafe");
  }
  const withoutAnchor = href.split("#", 1)[0];
  if (withoutAnchor === "" || withoutAnchor.startsWith("/")) {
    if (!withoutAnchor.startsWith("//")) return href;
    throw new Error("Protocol-relative inline links are not allowed");
  }
  let url;
  try {
    url = new URL(withoutAnchor);
  } catch {
    throw new Error(`Inline link URL is invalid: ${href}`);
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error(`Inline link protocol or credentials are unsafe: ${href}`);
  }
  return href;
}

function normalizeToken(token) {
  if (!token || typeof token.type !== "string") throw new Error("Invalid inline Markdown token");
  switch (token.type) {
    case "text":
      if (typeof token.text !== "string") throw new Error("Inline text token is invalid");
      if (Array.isArray(token.tokens)) return token.tokens.flatMap(normalizeToken);
      return [{ type: "text", value: token.text }];
    case "escape":
      return [{ type: "text", value: token.text }];
    case "strong":
    case "em": {
      if (!Array.isArray(token.tokens)) throw new Error("Inline emphasis token is invalid");
      return [{ type: token.type, children: token.tokens.flatMap(normalizeToken) }];
    }
    case "codespan":
      if (typeof token.text !== "string") throw new Error("Inline code token is invalid");
      return [{ type: "code", value: token.text }];
    case "link": {
      const href = safeUrl(token.href);
      if (!Array.isArray(token.tokens)) throw new Error("Inline link token is invalid");
      return [{ type: "link", href, children: token.tokens.flatMap(normalizeToken) }];
    }
    default:
      throw new Error(`Inline Markdown token is not allowed: ${token.type}`);
  }
}

export function parseInlineMarkdown(value) {
  if (typeof value !== "string") throw new Error("Inline Markdown must be a string");
  const lexer = new marked.Lexer({ gfm: false, breaks: false });
  const blocks = lexer.lex(value);
  if (blocks.length !== 1 || blocks[0]?.type !== "paragraph") {
    throw new Error("Inline Markdown must contain exactly one paragraph");
  }
  const nodes = (blocks[0].tokens ?? []).flatMap(normalizeToken);
  return nodes;
}

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function serializeInlineNodes(nodes) {
  if (!Array.isArray(nodes)) throw new Error("Inline nodes must be an array");
  return nodes.map((node) => {
    if (node.type === "text") return escapeHtml(node.value ?? "");
    if (node.type === "strong") return `<strong>${serializeInlineNodes(node.children ?? [])}</strong>`;
    if (node.type === "em") return `<em>${serializeInlineNodes(node.children ?? [])}</em>`;
    if (node.type === "code") return `<code>${escapeHtml(node.value ?? "")}</code>`;
    if (node.type === "link") return `<a href="${escapeHtml(node.href ?? "")}">${serializeInlineNodes(node.children ?? [])}</a>`;
    throw new Error(`Inline node type is not allowed: ${node.type}`);
  }).join("");
}

export function renderInlineMarkdown(value) {
  return serializeInlineNodes(parseInlineMarkdown(value));
}

export function collectLinkTokens(nodes, links = []) {
  for (const node of nodes) {
    if (node.type === "link") {
      links.push(node.href);
      collectLinkTokens(node.children ?? [], links);
    } else if (Array.isArray(node.children)) {
      collectLinkTokens(node.children, links);
    }
  }
  return links;
}

export function extractInlineLinks(value) {
  return collectLinkTokens(parseInlineMarkdown(value));
}
