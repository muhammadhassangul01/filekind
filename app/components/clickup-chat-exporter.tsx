"use client";

import { useEffect, useMemo, useState } from "react";

type JsonRecord = Record<string, unknown>;

type Workspace = {
  id: string;
  name: string;
  members: WorkspaceMember[];
};

type WorkspaceMember = {
  id: string;
  name: string;
  email: string;
};

type Channel = {
  id: string;
  name: string;
};

type ChannelPage = {
  channels: Channel[];
  nextCursor: string | null;
};

type ChatMessage = {
  id: string;
  sender: string;
  senderId: string;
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

function normalizeMember(value: unknown): WorkspaceMember | null {
  if (!isRecord(value)) return null;
  const profile = isRecord(value.user)
    ? value.user
    : isRecord(value.member)
      ? value.member
      : value;
  const id = asString(profile.id ?? value.user_id ?? value.id);
  if (!id) return null;
  const email = asString(profile.email);
  const fullName = [asString(profile.first_name), asString(profile.last_name)]
    .filter(Boolean)
    .join(" ");
  const name =
    asString(profile.username ?? profile.full_name ?? profile.name) ||
    fullName ||
    email ||
    `User ${id}`;
  return { id, name, email };
}

function workspaceMembers(value: JsonRecord): WorkspaceMember[] {
  if (!Array.isArray(value.members)) return [];
  const byId = new Map<string, WorkspaceMember>();
  for (const entry of value.members) {
    const member = normalizeMember(entry);
    if (member) byId.set(member.id, member);
  }
  return Array.from(byId.values());
}

function memberDirectory(members: WorkspaceMember[]): Record<string, WorkspaceMember> {
  return Object.fromEntries(members.map((member) => [member.id, member]));
}

function responseItems(payload: unknown, key: string): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload)) return [];
  if (Array.isArray(payload.data)) return payload.data;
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

function normalizeMessage(
  value: unknown,
  index: number,
  members: Record<string, WorkspaceMember>,
): ChatMessage | null {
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
  const senderId = asString(
    value.user_id ??
      value.sender_id ??
      user.id ??
      sender.id ??
      createdBy.id,
  );
  const member = senderId ? members[senderId] : undefined;
  const inlineSender = asString(
    user.username ??
      user.name ??
      sender.username ??
      sender.name ??
      createdBy.username ??
      createdBy.name ??
      user.email ??
      sender.email ??
      value.sender,
  );
  const normalizedSender =
    (inlineSender &&
    inlineSender !== senderId &&
    inlineSender !== `User ${senderId}`
      ? inlineSender
      : "") ||
    member?.name ||
    (senderId ? `User ${senderId}` : "Unknown sender");
  const timestamp = normalizeTimestamp(
    value.date ?? value.date_created ?? value.created_at ?? value.timestamp,
  );

  return {
    id:
      asString(value.id ?? value.message_id) ||
      `${timestamp}:${senderId}:${normalizedSender}:${body}:${index}`,
    sender: normalizedSender,
    senderId,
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
  members: Record<string, WorkspaceMember>,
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
      .map((item, index) => normalizeMessage(item, index, members))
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
    .sort(
      (a, b) =>
        messageTimestamp(a) - messageTimestamp(b) ||
        compareText(a.id, b.id) ||
        compareText(a.senderId, b.senderId) ||
        compareText(a.body, b.body),
    );
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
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
      `### ${message.sender}${message.senderId ? ` (User ID: ${message.senderId})` : ""} — ${message.timestamp}\n\n${message.body || "_(empty message)_"}\n`,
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
    ["Channel", "Sender", "Sender ID", "Timestamp", "Message"].map(escapeCsv).join(","),
    ...messages.map((message) =>
      [channelName, message.sender, message.senderId, message.timestamp, message.body]
        .map(escapeCsv)
        .join(","),
    ),
  ];
  if (isTrial) {
    rows.push(
      ["Free trial note", `Up to the latest ${FREE_MESSAGE_LIMIT} messages`, "", "", ""]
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
  const [showManualWorkspace, setShowManualWorkspace] = useState(false);
  const [proxyBaseUrl, setProxyBaseUrl] = useState("");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [senderDirectory, setSenderDirectory] = useState<
    Record<string, WorkspaceMember>
  >({});
  const [channels, setChannels] = useState<Channel[]>([]);
  const [channelCursor, setChannelCursor] = useState<string | null>(null);
  const [channelId, setChannelId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [licenseKey, setLicenseKey] = useState("");
  const [organizationId, setOrganizationId] = useState(DEFAULT_ORGANIZATION_ID);
  const [isPro, setIsPro] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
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

  useEffect(() => {
    if (!proModalOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setProModalOpen(false);
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [proModalOpen]);

  const selectedChannel = channels.find((channel) => channel.id === channelId);
  const exportMessages = useMemo(
    () => (isPro ? messages : messages.slice(-FREE_MESSAGE_LIMIT)),
    [isPro, messages],
  );
  const hasMore = Boolean(cursor);

  async function fetchChannelsForWorkspace(
    id: string,
    cursor?: string | null,
  ): Promise<ChannelPage> {
    const query = new URLSearchParams({
      limit: "50",
      include_closed: "true",
    });
    if (cursor) query.set("cursor", cursor);
    const payload = await clickUpFetch(
      `/api/v3/workspaces/${encodeURIComponent(id)}/chat/channels?${query.toString()}`,
      token.trim(),
      proxyBaseUrl,
    );
    return {
      channels: responseItems(payload, "channels")
        .map(normalizeChannel)
        .filter((channel): channel is Channel => channel !== null),
      nextCursor: nextCursor(payload),
    };
  }

  async function loadSenderDirectory(workspace?: Workspace) {
    let members = workspace?.members ?? [];
    if (members.length === 0) {
      try {
        const payload = await clickUpFetch(
          "/api/v2/user",
          token.trim(),
          proxyBaseUrl,
        );
        const user = isRecord(payload) && isRecord(payload.user)
          ? normalizeMember(payload.user)
          : isRecord(payload) && isRecord(payload.data)
            ? normalizeMember(payload.data)
            : normalizeMember(payload);
        if (user) {
          members = [user];
        } else {
          setNotice("ClickUp did not return member details; unmatched senders will show their user IDs.");
        }
      } catch {
        setNotice("Could not load member names; unmatched senders will show their user IDs.");
      }
    }
    setSenderDirectory(memberDirectory(members));
  }

  async function loadChannelsForWorkspace(id: string) {
    if (!token.trim() || !id.trim()) {
      setError("Enter your ClickUp token and Workspace ID first.");
      return;
    }
    setBusy("channels");
    setError("");
    setNotice("");
    setChannels([]);
    setChannelCursor(null);
    setChannelId("");
    setMessages([]);
    setCursor(null);
    setDigest("");
    setWorkspaceId(id.trim());
    try {
      await loadSenderDirectory(
        workspaces.find((workspace) => workspace.id === id.trim()),
      );
      const page = await fetchChannelsForWorkspace(id.trim());
      setChannels(page.channels);
      setChannelCursor(page.nextCursor);
      if (!page.channels.length) setNotice("No channels were found for this workspace.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load channels.");
    } finally {
      setBusy("");
    }
  }

  async function connectAndLoadChannels() {
    if (!token.trim()) {
      setError("Enter your ClickUp Personal API Token first.");
      return;
    }
    setBusy("connecting");
    setError("");
    setNotice("");
    setShowManualWorkspace(false);
    setWorkspaces([]);
    setSenderDirectory({});
    setWorkspaceId("");
    setChannels([]);
    setChannelCursor(null);
    setChannelId("");
    setMessages([]);
    setCursor(null);
    setDigest("");
    try {
      const payload = await clickUpFetch("/api/v2/team", token.trim(), proxyBaseUrl);
      const items = responseItems(payload, "teams");
      const found = items
        .filter(isRecord)
        .map((team) => ({
          id: asString(team.id),
          name: asString(team.name) || `Workspace ${asString(team.id)}`,
          members: workspaceMembers(team),
        }))
        .filter((team) => team.id);
      setWorkspaces(found);
      if (found.length === 1) {
        setBusy("channels");
        setWorkspaceId(found[0].id);
        await loadSenderDirectory(found[0]);
        const page = await fetchChannelsForWorkspace(found[0].id);
        setChannels(page.channels);
        setChannelCursor(page.nextCursor);
        if (!page.channels.length) setNotice("No channels were found for this workspace.");
      } else if (found.length > 1) {
        setNotice("Choose a workspace to load its channels.");
      } else {
        setShowManualWorkspace(true);
        setNotice("No workspaces were returned. Enter a Workspace ID to continue.");
      }
    } catch (cause) {
      setShowManualWorkspace(true);
      setError(cause instanceof Error ? cause.message : "Could not load workspaces.");
    } finally {
      setBusy("");
    }
  }

  async function loadNextChannels() {
    if (!channelCursor || !workspaceId.trim()) return;
    setBusy("channels");
    setError("");
    setNotice("");
    try {
      const page = await fetchChannelsForWorkspace(workspaceId.trim(), channelCursor);
      setChannels((current) => {
        const seenIds = new Set(current.map((channel) => channel.id));
        return [
          ...current,
          ...page.channels.filter((channel) => {
            if (seenIds.has(channel.id)) return false;
            seenIds.add(channel.id);
            return true;
          }),
        ];
      });
      setChannelCursor(page.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load more channels.");
    } finally {
      setBusy("");
    }
  }

  async function loadFirstMessages(nextChannelId: string) {
    if (!nextChannelId || !workspaceId.trim()) return;
    setChannelId(nextChannelId);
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
        nextChannelId,
        proxyBaseUrl,
        senderDirectory,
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
        senderDirectory,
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
          senderDirectory,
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
      setProModalOpen(false);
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
        <p className="eyebrow">Private, browser-based export</p>
        <h1>Export ClickUp Chat to PDF, Markdown &amp; CSV</h1>
        <p className="intro-copy">
          Choose a channel, preview messages, then save a transcript. Your ClickUp token stays in this tab.
        </p>
      </header>

      <section className="clickup-step-card" aria-labelledby="connect-heading">
        <div className="clickup-step-heading">
          <span className="clickup-step-number" aria-hidden="true">1</span>
          <div>
            <p className="eyebrow">Step 1</p>
            <h2 id="connect-heading">Connect</h2>
            <p className="clickup-step-description">Use a ClickUp Personal API Token to find your workspaces.</p>
          </div>
          <span className={`clickup-plan-badge${isPro ? " is-pro" : ""}`}>{isPro ? "Pro" : "Free"}</span>
        </div>
        <div className="clickup-token-field">
          <div className="clickup-token-field-heading">
            <label className="field-label" htmlFor="clickup-personal-token">
              ClickUp Personal API Token
            </label>
            <a
              className="clickup-token-help-link"
              href="https://app.clickup.com/settings/apps"
              target="_blank"
              rel="noopener noreferrer"
            >
              Get API token in ClickUp →
            </a>
          </div>
          <input
            id="clickup-personal-token"
            className="text-input"
            type="password"
            autoComplete="off"
            value={token}
            onChange={(event) => setToken(event.target.value)}
            placeholder="pk_..."
          />
          <p className="clickup-token-helper">
            Personal tokens start with <code>pk_</code>. Filekind doesn’t save yours; it’s used from this browser tab for ClickUp requests.
          </p>
        </div>
        <button
          className="primary-button clickup-connect-button"
          type="button"
          onClick={connectAndLoadChannels}
          disabled={Boolean(busy)}
        >
          {busy === "connecting"
            ? "Finding workspaces…"
            : busy === "channels"
              ? "Loading channels…"
              : "Connect & Load Channels"}
        </button>
        {workspaces.length > 1 && (
          <label className="clickup-workspace-select">
            <span className="field-label">Workspace</span>
            <select
              className="select-input"
              value={workspaces.some((workspace) => workspace.id === workspaceId) ? workspaceId : ""}
              onChange={(event) => void loadChannelsForWorkspace(event.target.value)}
              disabled={Boolean(busy)}
            >
              <option value="" disabled>Choose a workspace</option>
              {workspaces.map((workspace) => (
                <option key={workspace.id} value={workspace.id}>
                  {workspace.name} · {workspace.id}
                </option>
              ))}
            </select>
          </label>
        )}
        {!showManualWorkspace ? (
          <button className="clickup-text-button clickup-workspace-fallback-link" type="button" onClick={() => setShowManualWorkspace(true)}>
            Use a Workspace ID instead
          </button>
        ) : (
          <div className="clickup-manual-workspace">
            <label>
              <span className="field-label">Workspace ID</span>
              <input
                className="text-input"
                value={workspaceId}
                onChange={(event) => setWorkspaceId(event.target.value)}
                placeholder="Enter Workspace ID"
              />
            </label>
            <button
              className="secondary-button"
              type="button"
              onClick={() => void loadChannelsForWorkspace(workspaceId)}
              disabled={Boolean(busy) || !workspaceId.trim()}
            >
              {busy === "channels" ? "Loading channels…" : "Load this workspace"}
            </button>
          </div>
        )}
        <details className="clickup-proxy">
          <summary>Advanced: Custom CORS proxy</summary>
          <label>
            <span className="field-label">Proxy base URL</span>
            <input
              className="text-input"
              type="url"
              value={proxyBaseUrl}
              onChange={(event) => setProxyBaseUrl(event.target.value)}
              placeholder="https://your-cors-enabled-proxy.example"
            />
          </label>
          <p className="small-note">
            Enter only the Worker base URL, for example{" "}
            <code>https://filekind-clickup-chat-proxy.your-account.workers.dev</code>. This tool appends the original
            ClickUp <code>/api/…</code> path; do not add a path prefix or <code>?url=…</code>. Only use a proxy you
            trust: it receives your ClickUp token and API response.
          </p>
        </details>
      </section>

      {channels.length > 0 && (
        <section className="clickup-step-card" aria-labelledby="channel-heading">
          <div className="clickup-step-heading">
            <span className="clickup-step-number" aria-hidden="true">2</span>
            <div>
              <p className="eyebrow">Step 2</p>
              <h2 id="channel-heading">Choose a channel</h2>
              <p className="clickup-step-description">Channels and direct messages from your workspace.</p>
            </div>
          </div>
          <label className="clickup-channel-field">
            <span className="field-label">Channel or direct message</span>
            <select
              className="select-input clickup-select"
              value={channelId}
              onChange={(event) => {
                const nextChannelId = event.target.value;
                setChannelId(nextChannelId);
                setMessages([]);
                setCursor(null);
                setDigest("");
                if (nextChannelId) void loadFirstMessages(nextChannelId);
              }}
            >
              <option value="">Select a channel or DM</option>
              {channels.map((channel) => (
                <option key={channel.id} value={channel.id}>{channel.name}</option>
              ))}
            </select>
          </label>
          {channelCursor && (
            <button
              className="clickup-text-button clickup-channel-more"
              type="button"
              onClick={loadNextChannels}
              disabled={Boolean(busy)}
            >
              {busy === "channels" ? "Loading channels…" : "Load more channels"}
            </button>
          )}
          {selectedChannel ? (
            <div className="clickup-preview">
              <div className="clickup-preview-heading">
                <h3>{selectedChannel.name}</h3>
                <span>{busy === "messages" ? "Loading…" : "Latest messages"}</span>
              </div>
              {!isPro && messages.length > 0 && (
                <p className="clickup-trial-note">Free preview · latest {FREE_MESSAGE_LIMIT} messages</p>
              )}
              {exportMessages.length > 0 ? (
                <>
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
                  {!isPro &&
                    exportMessages.length === FREE_MESSAGE_LIMIT &&
                    hasMore && (
                      <aside className="clickup-pro-availability">
                        <strong>More available with Pro</strong>
                        <p>Unlock the full channel history to export the rest of this conversation.</p>
                      </aside>
                    )}
                </>
              ) : (
                <p className="clickup-empty-preview">
                  {busy === "messages" ? "Fetching the latest messages…" : "No messages to preview yet."}
                </p>
              )}
              {isPro && hasMore && (
                <div className="clickup-pagination">
                  <button className="secondary-button" type="button" onClick={loadNextPage} disabled={Boolean(busy)}>
                    {busy === "messages" ? "Loading…" : `Load next ${CLICKUP_PAGE_SIZE}`}
                  </button>
                  <button className="clickup-text-button" type="button" onClick={loadAllMessages} disabled={Boolean(busy)}>
                    {busy === "all-messages" ? "Fetching all pages…" : "Load all messages"}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <p className="clickup-empty-preview">Connect to a workspace to see its channels and direct messages.</p>
          )}
        </section>
      )}

      {selectedChannel && messages.length > 0 && (
        <section className="clickup-step-card clickup-export-card" aria-labelledby="export-heading">
          <div className="clickup-step-heading">
            <span className="clickup-step-number" aria-hidden="true">3</span>
            <div>
              <p className="eyebrow">Step 3</p>
              <h2 id="export-heading">Export transcript</h2>
              <p className="clickup-step-description">Ready to export · {selectedChannel.name}</p>
            </div>
          </div>
          <div className="clickup-export-actions">
            <button className="primary-button" type="button" onClick={printTranscript}>Printable / Save as PDF</button>
            <button className="secondary-button" type="button" onClick={exportMarkdown}>Markdown (.md)</button>
            <button className="secondary-button" type="button" onClick={exportCsv}>CSV (.csv)</button>
          </div>
          <div className="clickup-digest" aria-live="polite">
            <span>SHA-256</span>
            <code>{digest || "Calculated when you export"}</code>
          </div>
          <p className="clickup-print-only clickup-print-watermark">
            {isPro ? "" : "Free trial export · Up to 25 latest messages · Filekind"}
          </p>
        </section>
      )}

      <section className={`clickup-pro-banner${isPro ? " is-pro" : ""}`}>
        <div>
          <strong>{isPro ? "Full channel access is unlocked" : "Need the full conversation?"}</strong>
          <p>
            {isPro
              ? "Pro is active in this browser."
              : "Unlock full-channel pagination and exports with a Pro Pass."}
          </p>
        </div>
        {isPro ? (
          <button
            className="clickup-text-button"
            type="button"
            onClick={() => {
              try {
                window.localStorage.removeItem(LICENSE_STORAGE_KEY);
                setLicenseKey("");
                setIsPro(false);
                setMessages((current) => current.slice(-FREE_MESSAGE_LIMIT));
              } catch {
                setError("Could not remove the saved license from this browser.");
              }
            }}
          >
            Remove saved license
          </button>
        ) : (
          <button className="secondary-button" type="button" onClick={() => setProModalOpen(true)}>
            Unlock Full Channel (Pro)
          </button>
        )}
      </section>

      {error && !proModalOpen && <p className="message error" role="alert">{error}</p>}
      {notice && <p className="message success" role="status">{notice}</p>}

      {proModalOpen && (
        <div className="clickup-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setProModalOpen(false);
        }}>
          <section
            className="clickup-pro-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pro-modal-heading"
            aria-describedby="pro-modal-description"
          >
            <button
              className="clickup-modal-close"
              type="button"
              aria-label="Close Pro unlock dialog"
              onClick={() => setProModalOpen(false)}
            >
              ×
            </button>
            <p className="eyebrow">ClickUp Chat · Pro</p>
            <h2 id="pro-modal-heading">Unlock the full channel</h2>
            <p id="pro-modal-description" className="clickup-step-description">
              Get full message pagination and export. Your messages stay in your browser.
            </p>
            <a className="secondary-button clickup-buy-link" href={CHECKOUT_URL} target="_blank" rel="noreferrer">
              Buy Pro Pass
            </a>
            <div className="clickup-modal-divider"><span>or enter your key</span></div>
            <form className="clickup-license-form" onSubmit={validateLicense}>
              <label>
                <span className="field-label">License Key</span>
              <input
                className="text-input"
                  type="password"
                  autoComplete="off"
                  value={licenseKey}
                  onChange={(event) => setLicenseKey(event.target.value)}
                  placeholder="Enter your Polar License Key"
              />
              </label>
              {!DEFAULT_ORGANIZATION_ID && (
                <label>
                  <span className="field-label">Organization ID</span>
                  <input
                    className="text-input"
                    value={organizationId}
                    onChange={(event) => setOrganizationId(event.target.value)}
                    placeholder="Enter your Polar Organization ID"
                  />
                </label>
              )}
              {error && <p className="message error" role="alert">{error}</p>}
              <button className="primary-button" type="submit" disabled={busy === "license"}>
                {busy === "license" ? "Validating…" : "Validate License Key"}
              </button>
            </form>
            <p className="clickup-modal-note">
              License checks run in your browser. The Pro unlock is stored on this device and is not server-enforced.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
