"use client";

import { useEffect, useMemo, useState } from "react";

type JsonRecord = Record<string, unknown>;

type Workspace = {
  id: string;
  name: string;
};

type Channel = {
  id: string;
  name: string;
};

type ChatMessage = {
  id: string;
  sender: string;
  timestamp: string;
  body: string;
};

type MessagePage = {
  messages: ChatMessage[];
  nextCursor: string | null;
};

const FREE_MESSAGE_LIMIT = 25;
const CLICKUP_PAGE_SIZE = 50;
const LICENSE_STORAGE_KEY = "filekind-clickup-pro-license";
const CHECKOUT_URL =
  process.env.NEXT_PUBLIC_POLAR_CHECKOUT_URL?.trim() || "https://polar.sh/";
const DEFAULT_ORGANIZATION_ID =
  process.env.NEXT_PUBLIC_POLAR_ORGANIZATION_ID?.trim() || "";

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

function responseItems(payload: unknown, key: string): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload)) return [];
  if (Array.isArray(payload[key])) return payload[key];
  if (isRecord(payload.data) && Array.isArray(payload.data[key])) {
    return payload.data[key];
  }
  return [];
}

function normalizeChannel(value: unknown): Channel | null {
  if (!isRecord(value)) return null;
  const id = asString(value.id ?? value.channel_id);
  if (!id) return null;
  return {
    id,
    name: asString(value.name ?? value.title) || `Channel ${id}`,
  };
}

function normalizeTimestamp(value: unknown): string {
  const raw = asString(value);
  if (!raw) return "Unknown time";
  const numeric = Number(raw);
  const date = Number.isFinite(numeric)
    ? new Date(numeric < 1_000_000_000_000 ? numeric * 1000 : numeric)
    : new Date(raw);
  return Number.isNaN(date.getTime()) ? raw : date.toISOString();
}

function messageTimestamp(message: ChatMessage): number {
  const parsed = Date.parse(message.timestamp);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function normalizeMessage(value: unknown, index: number): ChatMessage | null {
  if (!isRecord(value)) return null;
  const user = isRecord(value.user) ? value.user : {};
  const sender = isRecord(value.sender) ? value.sender : {};
  const createdBy = isRecord(value.created_by) ? value.created_by : {};
  const content = value.content ?? value.text ?? value.message ?? value.body;
  const body =
    typeof content === "string"
      ? content
      : isRecord(content)
        ? asString(content.text ?? content.markdown ?? content.plain_text) ||
          JSON.stringify(content)
        : "";
  const normalizedSender =
    asString(user.username ?? user.name ?? sender.username ?? sender.name ?? createdBy.username ?? createdBy.name) ||
    asString(value.user_id ?? value.sender_id) ||
    "Unknown sender";
  const timestamp = normalizeTimestamp(
    value.date ?? value.date_created ?? value.created_at ?? value.timestamp,
  );

  return {
    id: asString(value.id ?? value.message_id) || `${timestamp}:${normalizedSender}:${body}:${index}`,
    sender: normalizedSender,
    timestamp,
    body,
  };
}

function nextCursor(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  const pagination = isRecord(payload.pagination) ? payload.pagination : {};
  const data = isRecord(payload.data) ? payload.data : {};
  const cursor =
    payload.next_cursor ??
    payload.nextCursor ??
    pagination.next_cursor ??
    pagination.nextCursor ??
    data.next_cursor ??
    data.nextCursor;
  return typeof cursor === "string" && cursor.length > 0 ? cursor : null;
}

function clickUpUrl(path: string, proxyBaseUrl: string): string {
  const base = proxyBaseUrl.trim()
    ? proxyBaseUrl.trim().replace(/\/+$/, "")
    : "https://api.clickup.com";
  return new URL(path, `${base}/`).toString();
}

async function clickUpFetch(
  path: string,
  token: string,
  proxyBaseUrl: string,
): Promise<unknown> {
  await new Promise((resolve) => window.setTimeout(resolve, 400));
  let response: Response;
  try {
    response = await fetch(clickUpUrl(path, proxyBaseUrl), {
      headers: { Authorization: token, Accept: "application/json" },
    });
  } catch {
    throw new Error(
      "Could not reach ClickUp from this browser. This may be a CORS restriction; try a trusted CORS-enabled proxy URL.",
    );
  }
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `ClickUp returned ${response.status}${detail ? `: ${detail.slice(0, 220)}` : ""}`,
    );
  }
  return response.json();
}

async function fetchMessagePage(
  token: string,
  workspaceId: string,
  channelId: string,
  proxyBaseUrl: string,
  cursor?: string | null,
): Promise<MessagePage> {
  const query = new URLSearchParams({
    limit: String(CLICKUP_PAGE_SIZE),
    content_format: "text/md",
  });
  if (cursor) query.set("cursor", cursor);
  const payload = await clickUpFetch(
    `/api/v3/workspaces/${encodeURIComponent(workspaceId)}/chat/channels/${encodeURIComponent(channelId)}/messages?${query.toString()}`,
    token,
    proxyBaseUrl,
  );
  const items = responseItems(payload, "messages");
  return {
    messages: items
      .map(normalizeMessage)
      .filter((message): message is ChatMessage => message !== null),
    nextCursor: nextCursor(payload),
  };
}

function uniqueMessages(messages: ChatMessage[]): ChatMessage[] {
  const seen = new Set<string>();
  return messages
    .filter((message) => {
      if (seen.has(message.id)) return false;
      seen.add(message.id);
      return true;
    })
    .sort((a, b) => messageTimestamp(a) - messageTimestamp(b));
}

function escapeCsv(value: string): string {
  const safe =
    /^[\s]*[=+\-@]/.test(value) || /^[\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

function markdownPayload(
  channelName: string,
  messages: ChatMessage[],
  isTrial: boolean,
): string {
  const rows = messages.map(
    (message) =>
      `### ${message.sender} — ${message.timestamp}\n\n${message.body || "_(empty message)_"}\n`,
  );
  const trialNote = isTrial
    ? `> FREE TRIAL: Up to the latest ${FREE_MESSAGE_LIMIT} messages.\n\n`
    : "";
  return `# ${channelName}\n\n${trialNote}${rows.join("\n")}`;
}

function csvPayload(
  channelName: string,
  messages: ChatMessage[],
  isTrial: boolean,
): string {
  const rows = [
    ["Channel", "Sender", "Timestamp", "Message"].map(escapeCsv).join(","),
    ...messages.map((message) =>
      [channelName, message.sender, message.timestamp, message.body]
        .map(escapeCsv)
        .join(","),
    ),
  ];
  if (isTrial) {
    rows.push(
      ["Free trial note", `Up to the latest ${FREE_MESSAGE_LIMIT} messages`, "", ""]
        .map(escapeCsv)
        .join(","),
    );
  }
  return rows.join("\r\n");
}

async function sha256(payload: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("SHA-256 requires a secure browser context (HTTPS).");
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(payload),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function downloadText(filename: string, content: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mimeType }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeFilename(value: string): string {
  return (
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "clickup-chat"
  );
}

export default function ClickUpChatExporter() {
  const [token, setToken] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [proxyBaseUrl, setProxyBaseUrl] = useState("");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [channelId, setChannelId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [licenseKey, setLicenseKey] = useState("");
  const [organizationId, setOrganizationId] = useState(DEFAULT_ORGANIZATION_ID);
  const [isPro, setIsPro] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [digest, setDigest] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const savedKey = window.localStorage.getItem(LICENSE_STORAGE_KEY);
        if (savedKey) {
          setLicenseKey(savedKey);
          setIsPro(true);
        }
      } catch {
        setError("Browser storage is unavailable, so Pro unlocks cannot be restored on this device.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const selectedChannel = channels.find((channel) => channel.id === channelId);
  const exportMessages = useMemo(
    () => (isPro ? messages : messages.slice(-FREE_MESSAGE_LIMIT)),
    [isPro, messages],
  );
  const hasMore = Boolean(cursor);

  async function loadWorkspaces() {
    if (!token.trim()) {
      setError("Enter your ClickUp Personal API Token first.");
      return;
    }
    setBusy("workspaces");
    setError("");
    setNotice("");
    try {
      const payload = await clickUpFetch("/api/v2/team", token.trim(), proxyBaseUrl);
      const items = responseItems(payload, "teams");
      const found = items
        .filter(isRecord)
        .map((team) => ({
          id: asString(team.id),
          name: asString(team.name) || `Workspace ${asString(team.id)}`,
        }))
        .filter((team) => team.id);
      setWorkspaces(found);
      if (!found.length) setNotice("No workspaces were returned; enter a Workspace ID directly.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load workspaces.");
    } finally {
      setBusy("");
    }
  }

  async function loadChannels() {
    if (!token.trim() || !workspaceId.trim()) {
      setError("Enter your ClickUp token and Workspace ID first.");
      return;
    }
    setBusy("channels");
    setError("");
    setNotice("");
    setChannels([]);
    setChannelId("");
    setMessages([]);
    setCursor(null);
    setDigest("");
    try {
      const payload = await clickUpFetch(
        `/api/v3/workspaces/${encodeURIComponent(workspaceId.trim())}/chat/channels?limit=50&include_closed=true`,
        token.trim(),
        proxyBaseUrl,
      );
      const found = responseItems(payload, "channels")
        .map(normalizeChannel)
        .filter((channel): channel is Channel => channel !== null);
      setChannels(found);
      if (!found.length) setNotice("No channels were found for this workspace.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load channels.");
    } finally {
      setBusy("");
    }
  }

  async function loadFirstMessages() {
    if (!selectedChannel || !workspaceId.trim()) return;
    setBusy("messages");
    setError("");
    setNotice("");
    setMessages([]);
    setCursor(null);
    setDigest("");
    try {
      const page = await fetchMessagePage(
        token.trim(),
        workspaceId.trim(),
        selectedChannel.id,
        proxyBaseUrl,
      );
      const sorted = uniqueMessages(page.messages);
      setMessages(isPro ? sorted : sorted.slice(-FREE_MESSAGE_LIMIT));
      setCursor(page.nextCursor);
      if (!sorted.length) setNotice("This channel has no messages to export.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load messages.");
    } finally {
      setBusy("");
    }
  }

  async function loadNextPage() {
    if (!cursor || !selectedChannel || !isPro) return;
    setBusy("messages");
    setError("");
    setNotice("");
    try {
      const page = await fetchMessagePage(
        token.trim(),
        workspaceId.trim(),
        selectedChannel.id,
        proxyBaseUrl,
        cursor,
      );
      setMessages((current) => uniqueMessages([...current, ...page.messages]));
      setCursor(page.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load the next page.");
    } finally {
      setBusy("");
    }
  }

  async function loadAllMessages() {
    if (!cursor || !selectedChannel || !isPro) return;
    setBusy("all-messages");
    setError("");
    setNotice("");
    let activeCursor: string | null = cursor;
    const visited = new Set<string>();
    let added = 0;
    try {
      while (activeCursor) {
        if (visited.has(activeCursor)) {
          throw new Error("ClickUp returned a repeated pagination cursor; stopped to avoid a loop.");
        }
        visited.add(activeCursor);
        const page = await fetchMessagePage(
          token.trim(),
          workspaceId.trim(),
          selectedChannel.id,
          proxyBaseUrl,
          activeCursor,
        );
        added += page.messages.length;
        setMessages((current) => uniqueMessages([...current, ...page.messages]));
        activeCursor = page.nextCursor;
        setCursor(activeCursor);
      }
      setNotice(`Loaded all available messages (${messages.length + added} fetched on this pass).`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load all messages.");
    } finally {
      setBusy("");
    }
  }

  async function validateLicense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!licenseKey.trim() || !organizationId.trim()) {
      setError("Enter your Polar License Key and Organization ID.");
      return;
    }
    setBusy("license");
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        "https://api.polar.sh/v1/customer-portal/license-keys/validate",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            key: licenseKey.trim(),
            organization_id: organizationId.trim(),
          }),
        },
      );
      if (!response.ok) {
        throw new Error(
          `Polar returned ${response.status}. Check the license key and organization ID, or try again later.`,
        );
      }
      const payload: unknown = await response.json();
      const granted = isRecord(payload) && isRecord(payload.data) && payload.data.status === "granted";
      if (!granted) {
        throw new Error("Polar did not grant this license key.");
      }
      window.localStorage.setItem(LICENSE_STORAGE_KEY, licenseKey.trim());
      setLicenseKey(licenseKey.trim());
      setIsPro(true);
      setNotice("Pro unlocked. Full pagination and export are now available in this browser.");
    } catch (cause) {
      setError(
        cause instanceof TypeError
          ? "Could not reach Polar from this browser. This may be a CORS restriction; check the endpoint's browser access or try again."
          : cause instanceof Error
            ? cause.message
            : "Could not validate this license key.",
      );
    } finally {
      setBusy("");
    }
  }

  async function prepareDigest(payload: string) {
    const hash = await sha256(payload);
    setDigest(hash);
    return hash;
  }

  async function exportMarkdown() {
    if (!exportMessages.length || !selectedChannel) return;
    try {
      setError("");
      const payload = markdownPayload(selectedChannel.name, exportMessages, !isPro);
      const hash = await prepareDigest(payload);
      downloadText(
        `${safeFilename(selectedChannel.name)}.md`,
        `${payload}\n---\nSHA-256 (of transcript content above): ${hash}\n`,
        "text/markdown;charset=utf-8",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the Markdown export.");
    }
  }

  async function exportCsv() {
    if (!exportMessages.length || !selectedChannel) return;
    try {
      setError("");
      const payload = csvPayload(selectedChannel.name, exportMessages, !isPro);
      const hash = await prepareDigest(payload);
      downloadText(
        `${safeFilename(selectedChannel.name)}.csv`,
        `${payload}\r\n${escapeCsv("SHA-256 (of CSV rows above)")},${escapeCsv(hash)}\r\n`,
        "text/csv;charset=utf-8",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create the CSV export.");
    }
  }

  async function printTranscript() {
    if (!exportMessages.length || !selectedChannel) return;
    try {
      setError("");
      await prepareDigest(markdownPayload(selectedChannel.name, exportMessages, !isPro));
      window.print();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not prepare the printable transcript.");
    }
  }

  return (
    <div className="clickup-page">
      <header className="article-header clickup-intro">
        <p className="eyebrow">Private ClickUp Chat export</p>
        <h1>Export ClickUp Chat to PDF, Markdown &amp; CSV</h1>
        <p className="intro-copy">
          Fetch a channel from ClickUp and prepare a transcript locally in your browser. Filekind does not store your
          chat messages or API token.
        </p>
      </header>

      <section className="tool-panel clickup-panel" aria-labelledby="connect-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Step 1</p>
            <h2 id="connect-heading">Connect to your workspace</h2>
          </div>
          <span className={`clickup-plan-badge${isPro ? " is-pro" : ""}`}>{isPro ? "Pro" : "Free trial"}</span>
        </div>
        <div className="clickup-fields">
          <label>
            <span className="field-label">ClickUp Personal API Token</span>
            <input
              className="text-input"
              type="password"
              autoComplete="off"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder="pk_..."
            />
          </label>
          <label>
            <span className="field-label">Workspace ID</span>
            <input
              className="text-input"
              value={workspaceId}
              onChange={(event) => setWorkspaceId(event.target.value)}
              placeholder="Enter Workspace ID"
            />
          </label>
        </div>
        <div className="clickup-actions">
          <button className="secondary-button" type="button" onClick={loadWorkspaces} disabled={Boolean(busy)}>
            {busy === "workspaces" ? "Loading workspaces…" : "Fetch workspaces"}
          </button>
          <button className="primary-button" type="button" onClick={loadChannels} disabled={Boolean(busy)}>
            {busy === "channels" ? "Loading channels…" : "Load channels"}
          </button>
        </div>
        {workspaces.length > 0 && (
          <label className="clickup-workspace-select">
            <span className="field-label">Choose a workspace</span>
            <select
              className="select-input"
              value={workspaces.some((workspace) => workspace.id === workspaceId) ? workspaceId : ""}
              onChange={(event) => setWorkspaceId(event.target.value)}
            >
              <option value="" disabled>Select workspace ID</option>
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name} · {workspace.id}
                </option>
              ))}
            </select>
          </label>
        )}
        <details className="clickup-proxy">
          <summary>Having a CORS issue? Configure a trusted proxy</summary>
          <label>
            <span className="field-label">Proxy base URL (optional)</span>
            <input
              className="text-input"
              type="url"
              value={proxyBaseUrl}
              onChange={(event) => setProxyBaseUrl(event.target.value)}
              placeholder="https://your-cors-enabled-proxy.example"
            />
          </label>
          <p className="small-note">
            The proxy must forward <code>/api/v2/</code> and <code>/api/v3/</code> requests to ClickUp and allow
            browser CORS. Only use a proxy you trust: it receives your ClickUp token and the API response. Filekind
            does not provide or operate a proxy.
          </p>
        </details>
        <p className="small-note clickup-security-note">
          Your token stays in this tab and is never saved by Filekind. Requests go to ClickUp, or to the proxy URL you
          choose. Review ClickUp permissions before using a token.
        </p>
      </section>

      {channels.length > 0 && (
        <section className="tool-panel clickup-panel" aria-labelledby="channel-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Step 2</p>
              <h2 id="channel-heading">Choose a chat channel</h2>
            </div>
          </div>
          <label>
            <span className="field-label">Channel</span>
            <select className="select-input clickup-select" value={channelId} onChange={(event) => {
              setChannelId(event.target.value);
              setMessages([]);
              setCursor(null);
              setDigest("");
            }}>
              <option value="">Select a channel</option>
              {channels.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.name} · {channel.id}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary-button clickup-load-messages"
            type="button"
            onClick={loadFirstMessages}
            disabled={!channelId || Boolean(busy)}
          >
            {busy === "messages" ? "Loading messages…" : "Load channel messages"}
          </button>
        </section>
      )}

      {selectedChannel && messages.length > 0 && (
        <section className="tool-panel clickup-panel clickup-result" aria-labelledby="transcript-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Step 3</p>
              <h2 id="transcript-heading">{selectedChannel.name}</h2>
              <p className="small-note">
                {exportMessages.length} message{exportMessages.length === 1 ? "" : "s"} ready
                {!isPro && ` · Free preview is limited to the latest ${FREE_MESSAGE_LIMIT}`}
              </p>
            </div>
            {!isPro && <span className="clickup-trial-mark">FREE TRIAL</span>}
          </div>

          {!isPro && (
            <p className="clickup-trial-note">
              Free preview and exports include up to the latest 25 messages. Upgrade to Pro to paginate and export the
              full channel.
            </p>
          )}

          <div className="clickup-export-actions">
            <button className="primary-button" type="button" onClick={exportMarkdown}>Download Markdown</button>
            <button className="secondary-button" type="button" onClick={exportCsv}>Download CSV</button>
            <button className="secondary-button" type="button" onClick={printTranscript}>Print / Save as PDF</button>
          </div>

          {isPro && hasMore && (
            <div className="clickup-pagination">
              <button className="secondary-button" type="button" onClick={loadNextPage} disabled={Boolean(busy)}>
                {busy === "messages" ? "Loading…" : `Load next ${CLICKUP_PAGE_SIZE} messages`}
              </button>
              <button className="secondary-button" type="button" onClick={loadAllMessages} disabled={Boolean(busy)}>
                {busy === "all-messages" ? "Fetching all pages…" : "Fetch all remaining messages"}
              </button>
            </div>
          )}
          {isPro && !hasMore && (
            <p className="small-note clickup-end-note">All available channel messages are loaded.</p>
          )}

          <div className="clickup-transcript" aria-label="Message preview">
            {exportMessages.map((message, index) => (
              <article className="clickup-message" key={`${message.id}-${index}`}>
                <header>
                  <strong>{message.sender}</strong>
                  <time
                    dateTime={
                      message.timestamp !== "Unknown time" &&
                      !Number.isNaN(Date.parse(message.timestamp))
                        ? message.timestamp
                        : undefined
                    }
                  >
                    {message.timestamp}
                  </time>
                </header>
                <p>{message.body || "(empty message)"}</p>
              </article>
            ))}
          </div>

          <div className="clickup-digest">
            <strong>SHA-256</strong>
            <p>
              {digest || "A digest is calculated for the exact transcript payload when you export or print."}
            </p>
            {digest && <small>            Hash covers the exact exported transcript payload before its hash footer.</small>}
          </div>
          <p className="clickup-print-only clickup-print-watermark">
            {isPro ? "" : "Free trial export · Up to 25 latest messages · Filekind"}
          </p>
        </section>
      )}

      <section className="tool-panel clickup-panel clickup-license" aria-labelledby="pro-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Free: latest 25 messages · Pro: full channel</p>
            <h2 id="pro-heading">{isPro ? "Pro is unlocked" : "Unlock full-channel exports"}</h2>
          </div>
        </div>
        <p className="small-note">
          Validate a Polar License Key to unlock cursor pagination and full exports. Your key is checked by Polar and,
          after approval, saved in this browser&apos;s local storage so Pro remains unlocked on this device.
          This static, browser-only feature gate is not server-enforced.
        </p>
        {!isPro && (
          <form className="clickup-license-form" onSubmit={validateLicense}>
            <label>
              <span className="field-label">Polar License Key</span>
              <input
                className="text-input"
                type="password"
                autoComplete="off"
                value={licenseKey}
                onChange={(event) => setLicenseKey(event.target.value)}
                placeholder="Enter your license key"
              />
            </label>
            <label>
              <span className="field-label">Polar Organization ID</span>
              <input
                className="text-input"
                value={organizationId}
                onChange={(event) => setOrganizationId(event.target.value)}
                placeholder="Organization ID"
              />
            </label>
            <div className="clickup-actions">
              <button className="primary-button" type="submit" disabled={Boolean(busy)}>
                {busy === "license" ? "Validating…" : "Validate License Key"}
              </button>
              <a className="secondary-button clickup-buy-link" href={CHECKOUT_URL} target="_blank" rel="noreferrer">
                Buy Pro Pass
              </a>
            </div>
          </form>
        )}
        {isPro && (
          <button
            className="secondary-button"
            type="button"
            onClick={() => {
              window.localStorage.removeItem(LICENSE_STORAGE_KEY);
              setLicenseKey("");
              setIsPro(false);
              setMessages((current) => current.slice(-FREE_MESSAGE_LIMIT));
            }}
          >
            Remove saved license from this browser
          </button>
        )}
      </section>

      {error && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}

      <section className="info-panel seo-content clickup-faq">
        <h2>Private, browser-based ClickUp Chat exports</h2>
        <p>
          Channel messages are fetched in your browser from the ClickUp API and formatted on your device. Filekind
          does not upload or retain chat data. ClickUp receives your API requests; a custom proxy, if configured, can
          also see the token and response.
        </p>
        <p>
          Markdown and CSV downloads include a SHA-256 digest calculated with the browser&apos;s Web Crypto API over
          the exported transcript content. The printable transcript can be saved as PDF from your browser&apos;s print
          dialog.
        </p>
      </section>
    </div>
  );
}
