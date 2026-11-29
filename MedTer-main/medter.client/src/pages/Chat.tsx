import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import * as signalR from "@microsoft/signalr";
import api, { API_BASE } from "../api";
import { useAuth } from "../auth";
import { usePrefs } from "../i18n";
import EmojiComposer from "../components/EmojiComposer";
import { ArrowLeft, Plus, Search, Send, Smile, Trash, Users, X } from "../components/icons";
import { matchesSearch } from "../lib/search";

interface ChatGroup {
  id: number;
  announcementId: number;
  name: string;
  announcementType?: string;
  city?: string;
  memberCount: number;
  lastMessageAt?: string | null;
  lastMessagePreview?: string | null;
  unreadCount: number;
  isOwner: boolean;
  lastMessageUnsent?: boolean;
}

interface ReactionUser {
  userId: string;
  displayName: string;
}

interface MessageReaction {
  emoji: string;
  count: number;
  users: ReactionUser[];
}

interface GroupMessage {
  id: number;
  groupId: number;
  senderId: string;
  senderName: string;
  text: string;
  sentAt: string;
  unsent?: boolean;
  reactions?: MessageReaction[];
}

interface UnsentEvent {
  messageId: number;
  groupId: number;
  lastMessagePreview?: string | null;
  lastMessageAt?: string | null;
  lastMessageUnsent: boolean;
}

interface ReactionsEvent {
  messageId: number;
  groupId: number;
  reactions: MessageReaction[];
}

interface GroupMember {
  userId: string;
  displayName: string;
  role: string;
  city?: string;
}

interface CreatableAnnouncement {
  id: number;
  title: string;
  type?: string;
  interestedCount: number;
}

const RECENT_KEY = "medter_group_recent";
const MAX_RECENT = 8;
const AVATAR_COLORS = ["#3b82f6", "#f59e0b", "#8b5cf6", "#14b8a6", "#ef4444", "#06b6d4"];
const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

type PickerAnchor = {
  id: number;
  top: number;
  left: number;
  above: boolean;
  end: boolean;
};

function colorFor(id: string) {
  let n = 0;
  for (let i = 0; i < id.length; i++) n = (n + id.charCodeAt(i)) % AVATAR_COLORS.length;
  return AVATAR_COLORS[n];
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || "?").slice(0, 2).toUpperCase();
}

function clock(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("ka-GE", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

const MONTHS_KA = ["იან", "თებ", "მარ", "აპრ", "მაი", "ივნ", "ივლ", "აგვ", "სექ", "ოქტ", "ნოე", "დეკ"];
const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dayLabel(iso: string, lang: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const months = lang === "en" ? MONTHS_EN : MONTHS_KA;
  return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

const sortByRecent = (list: ChatGroup[]) =>
  [...list].sort((a, b) => new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime());

const loadRecentIds = (): number[] => {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is number => typeof x === "number") : [];
  } catch {
    return [];
  }
};

const saveRecentIds = (ids: number[]) => {
  localStorage.setItem(RECENT_KEY, JSON.stringify(ids.slice(0, MAX_RECENT)));
};

export default function Chat() {
  const { user } = useAuth();
  const { t, lang } = usePrefs();
  const location = useLocation();
  const groupFromQuery = (() => {
    const raw = new URLSearchParams(location.search).get("group");
    const n = raw ? Number(raw) : NaN;
    return Number.isFinite(n) && n > 0 ? n : null;
  })();
  const preselectId = (location.state as { groupId?: number } | null)?.groupId ?? groupFromQuery;

  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [active, setActive] = useState<ChatGroup | null>(null);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [showMembers, setShowMembers] = useState(false);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [recentIds, setRecentIds] = useState<number[]>(loadRecentIds);
  const [createOpen, setCreateOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread" | "groups">("all");
  const [creatable, setCreatable] = useState<CreatableAnnouncement[]>([]);
  const [creating, setCreating] = useState(false);
  const [picker, setPicker] = useState<PickerAnchor | null>(null);

  const connectionRef = useRef<signalR.HubConnection | null>(null);
  const activeRef = useRef<ChatGroup | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  activeRef.current = active;
  const myId = user?.userId;
  const isCenter = user?.role === "TrainingCenter";
  const q = query.trim().toLowerCase();

  const loadGroups = async (selectId?: number | null) => {
    const { data } = await api.get<ChatGroup[]>("/chat/groups");
    const sorted = sortByRecent(data);
    setGroups(sorted);
    const conn = connectionRef.current;
    if (conn?.state === signalR.HubConnectionState.Connected) {
      for (const g of sorted) conn.invoke("JoinGroup", g.id).catch(() => {});
    }
    const pick = selectId != null ? sorted.find((g) => g.id === selectId) : null;
    if (pick) setActive(pick);
    else if (preselectId != null) {
      const pre = sorted.find((g) => g.id === preselectId);
      if (pre) setActive(pre);
    }
  };

  useEffect(() => {
    loadGroups(preselectId).catch(console.error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (preselectId == null) return;
    const pre = groups.find((g) => g.id === preselectId);
    if (pre) setActive(pre);
  }, [preselectId, groups]);

  useEffect(() => {
    const connection = new signalR.HubConnectionBuilder()
      .withUrl(`${API_BASE}/hubs/chat`, { accessTokenFactory: () => localStorage.getItem("token") ?? "" })
      .withAutomaticReconnect()
      .build();

    connection.on("ReceiveGroupMessage", (msg: GroupMessage) => {
      const current = activeRef.current;
      const inActive = !!current && msg.groupId === current.id;
      const incoming = msg.senderId !== myId;

      if (inActive) setMessages((prev) => [...prev, msg]);
      if (inActive && incoming) api.post(`/chat/groups/${msg.groupId}/read`).catch(() => {});

      setGroups((prev) =>
        sortByRecent(prev.map((g) =>
          g.id === msg.groupId
            ? {
                ...g,
                lastMessageAt: msg.sentAt,
                lastMessagePreview: msg.text,
                lastMessageUnsent: false,
                unreadCount: incoming && !inActive ? (g.unreadCount ?? 0) + 1 : g.unreadCount,
              }
            : g
        ))
      );
    });

    connection.on("MessageReactionsUpdated", (evt: ReactionsEvent) => {
      const current = activeRef.current;
      if (!current || evt.groupId !== current.id) return;
      setMessages((prev) => prev.map((m) => (m.id === evt.messageId ? { ...m, reactions: evt.reactions } : m)));
    });

    connection.on("GroupMessageUnsent", (evt: UnsentEvent) => {
      const current = activeRef.current;
      if (current && evt.groupId === current.id) {
        setMessages((prev) => prev.map((m) => (
          m.id === evt.messageId ? { ...m, text: "", unsent: true, reactions: [] } : m
        )));
      }
      setGroups((prev) =>
        sortByRecent(prev.map((g) =>
          g.id === evt.groupId
            ? {
                ...g,
                lastMessageAt: evt.lastMessageAt,
                lastMessagePreview: evt.lastMessagePreview,
                lastMessageUnsent: evt.lastMessageUnsent,
              }
            : g
        ))
      );
      setPicker((current) => (current?.id === evt.messageId ? null : current));
    });

    connection.start()
      .then(() => loadGroups().catch(console.error))
      .catch(console.error);
    connectionRef.current = connection;
    return () => { connection.stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myId]);

  useEffect(() => {
    if (!active) return;
    setPicker(null);
    api.get<GroupMessage[]>(`/chat/groups/${active.id}/messages`).then((r) => setMessages(r.data));
    api.get<GroupMember[]>(`/chat/groups/${active.id}/members`).then((r) => setMembers(r.data));
    connectionRef.current?.invoke("JoinGroup", active.id).catch(() => {});
    setGroups((prev) => prev.map((g) => (g.id === active.id ? { ...g, unreadCount: 0 } : g)));
    setShowMembers(false);
  }, [active]);

  const lastMessageId = messages[messages.length - 1]?.id;
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastMessageId, active?.id]);

  useEffect(() => {
    if (!picker) return;
    const close = (e: MouseEvent) => {
      const el = e.target as HTMLElement;
      if (!el.closest("[data-react]")) setPicker(null);
    };
    const onScroll = () => setPicker(null);
    document.addEventListener("mousedown", close);
    listRef.current?.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      document.removeEventListener("mousedown", close);
      listRef.current?.removeEventListener("scroll", onScroll);
    };
  }, [picker]);

  const pushRecent = (id: number) => {
    setRecentIds((prev) => {
      const next = [id, ...prev.filter((x) => x !== id)].slice(0, MAX_RECENT);
      saveRecentIds(next);
      return next;
    });
  };

  const removeRecent = (id: number, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setRecentIds((prev) => {
      const next = prev.filter((x) => x !== id);
      saveRecentIds(next);
      return next;
    });
  };

  const clearRecent = () => {
    setRecentIds([]);
    saveRecentIds([]);
  };

  const selectGroup = (g: ChatGroup) => {
    setActive(g);
    pushRecent(g.id);
    setQuery("");
    setSearching(false);
    searchInputRef.current?.blur();
  };

  const cancelSearch = () => {
    setQuery("");
    setSearching(false);
    searchInputRef.current?.blur();
  };

  const openCreate = async () => {
    const { data } = await api.get<CreatableAnnouncement[]>("/chat/groups/creatable");
    setCreatable(data);
    setCreateOpen(true);
  };

  const createGroup = async (announcementId: number) => {
    setCreating(true);
    try {
      const { data } = await api.post<ChatGroup>("/chat/groups", { announcementId });
      setCreateOpen(false);
      await loadGroups(data.id);
      connectionRef.current?.invoke("JoinGroup", data.id).catch(() => {});
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      alert(msg || t("ჯგუფის შექმნა ვერ მოხერხდა", "Could not create group"));
    } finally {
      setCreating(false);
    }
  };

  const tabbed = useMemo(() => {
    if (tab === "unread") return groups.filter((g) => (g.unreadCount ?? 0) > 0);
    return groups;
  }, [groups, tab]);

  const filtered = useMemo(
    () => tabbed.filter((g) => matchesSearch(query, [g.name, g.city, g.announcementType, g.lastMessagePreview])),
    [tabbed, query]
  );

  const recentGroups = useMemo(() => {
    const map = new Map(groups.map((g) => [g.id, g]));
    return recentIds.map((id) => map.get(id)).filter((g): g is ChatGroup => !!g);
  }, [groups, recentIds]);

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!text.trim() || !active) return;
    await connectionRef.current?.invoke("SendGroupMessage", active.id, text.trim());
    setText("");
  };

  const hubReady = () => {
    const conn = connectionRef.current;
    if (!conn || conn.state !== signalR.HubConnectionState.Connected) {
      alert(t("კავშირი არ არის", "Not connected"));
      return null;
    }
    return conn;
  };

  const reactTo = async (message: GroupMessage, emoji: string) => {
    if (!active || message.unsent) return;
    const conn = hubReady();
    if (!conn) return;
    await conn.invoke("ToggleReaction", active.id, message.id, emoji);
    setPicker(null);
  };

  const togglePicker = (e: React.MouseEvent<HTMLButtonElement>, id: number, mine: boolean) => {
    if (picker?.id === id) {
      setPicker(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const above = rect.top > 56;
    setPicker({
      id,
      top: above ? rect.top - 6 : rect.bottom + 6,
      left: mine ? rect.right : rect.left,
      above,
      end: mine,
    });
  };

  const unsend = async (message: GroupMessage) => {
    if (!active || message.unsent || message.senderId !== myId) return;
    const ok = window.confirm(t("გავაუქმოთ ეს შეტყობინება ყველასთვის?", "Unsend this message for everyone?"));
    if (!ok) return;
    const conn = hubReady();
    if (!conn) return;
    await conn.invoke("UnsendGroupMessage", active.id, message.id);
    setPicker(null);
  };

  const meta = (g: ChatGroup) => {
    const parts = [
      g.announcementType || t("ტრენინგი", "Training"),
      g.city,
      `${g.memberCount} ${t("წევრი", "members")}`,
    ].filter(Boolean);
    return parts.join(" · ");
  };

  const renderGroup = (g: ChatGroup, opts?: { showRemove?: boolean }) => {
    const unread = g.unreadCount ?? 0;
    return (
      <div
        key={g.id}
        role="button"
        tabIndex={0}
        onClick={() => selectGroup(g)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selectGroup(g); } }}
        className={`contact ${active?.id === g.id ? "active" : ""}`}
      >
        <span className="cav" style={{ background: colorFor(String(g.id)) }}>{initials(g.name)}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="crow">
            <div className={`cname ${unread > 0 ? "unread" : ""}`}>
              {g.name}
            </div>
            <span className="ctime">{clock(g.lastMessageAt)}</span>
          </div>
          <div className="crole">
            {g.lastMessageUnsent
              ? t("შეტყობინება გაუქმდა", "Message unsent")
              : (g.lastMessagePreview || meta(g))}
          </div>
        </div>
        {unread > 0 && <span className="cbadge">{unread > 9 ? "9+" : unread}</span>}
        {opts?.showRemove && (
          <button type="button" className="cremove" aria-label={t("წაშლა", "Remove")} onClick={(e) => removeRecent(g.id, e)}>
            <X size={14} />
          </button>
        )}
      </div>
    );
  };

  const showSearchPanel = searching || q.length > 0;

  return (
    <div className={`chat${active ? " show-thread" : ""}`}>
      <div className="chat-aside">
        <div className="head chat-aside-head">
          <span>{t("ჩათი", "Chat")}</span>
          {isCenter && (
            <button type="button" className="btn btn-primary btn-sm" onClick={openCreate} title={t("ჯგუფის შექმნა", "Create group")}>
              <Plus size={14} /> {t("ახალი", "New")}
            </button>
          )}
        </div>

        <div className={`contact-search ${searching ? "focused" : ""}`}>
          <div className="contact-search-bar">
            <Search size={15} />
            <input
              ref={searchInputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setSearching(true)}
              placeholder={t("ძებნა საუბრებში", "Search conversations")}
              aria-label={t("ჯგუფების ძებნა", "Search groups")}
            />
            {query && (
              <button type="button" className="contact-search-clear" onClick={() => setQuery("")} aria-label={t("გასუფთავება", "Clear")}>
                <X size={14} />
              </button>
            )}
          </div>
          {showSearchPanel && (
            <button type="button" className="contact-search-cancel" onClick={cancelSearch}>
              {t("გაუქმება", "Cancel")}
            </button>
          )}
        </div>

        <div className="chat-tabs" role="tablist">
          {([
            ["all", t("ყველა", "All")],
            ["unread", t("წაუკითხავი", "Unread")],
            ["groups", t("ჯგუფები", "Groups")],
          ] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>

        <div className="chat-list">
          {groups.length === 0 && (
            <p className="contact-empty">
              {isCenter
                ? t("ჯგუფები ჯერ არ გაქვს — შექმენი ტრენინგისთვის", "No groups yet — create one for a training")
                : t("ჯგუფები ჯერ არ არის", "No groups yet")}
            </p>
          )}

          {groups.length > 0 && showSearchPanel && q && (
            <>
              {filtered.length === 0 ? (
                <p className="contact-empty">{t("შედეგი ვერ მოიძებნა", "No results found")}</p>
              ) : (
                <>
                  <div className="contact-section-label">{t("შედეგები", "Results")}</div>
                  {filtered.map((g) => renderGroup(g))}
                </>
              )}
            </>
          )}

          {groups.length > 0 && showSearchPanel && !q && (
            <>
              {recentGroups.length > 0 && (
                <>
                  <div className="contact-section-head">
                    <span>{t("ბოლო", "Recent")}</span>
                    <button type="button" className="contact-clear-all" onClick={clearRecent}>
                      {t("ყველას გასუფთავება", "Clear all")}
                    </button>
                  </div>
                  {recentGroups.map((g) => renderGroup(g, { showRemove: true }))}
                </>
              )}
              <div className="contact-section-label">{t("ყველა ჯგუფი", "All groups")}</div>
              {groups.map((g) => renderGroup(g))}
            </>
          )}

          {groups.length > 0 && !showSearchPanel && (
            <>
              <div className="contact-section-label">{tab === "groups" ? t("ჯგუფი", "Group") : t("ჩატები", "Chats")}</div>
              {(tab === "unread" ? filtered : tabbed).map((g) => renderGroup(g))}
              {(tab === "unread" ? filtered : tabbed).length === 0 && (
                <p className="contact-empty">{t("წაუკითხავი არ არის", "No unread chats")}</p>
              )}
            </>
          )}
        </div>
      </div>

      <div className="chat-main">
        {!active ? (
          <div className="chat-empty">{t("აირჩიე ჯგუფი მიმოწერის დასაწყებად", "Select a group to start chatting")}</div>
        ) : (
          <>
            <div className="head">
              <button
                type="button"
                className="chat-back"
                aria-label={t("უკან", "Back")}
                onClick={() => setActive(null)}
              >
                <ArrowLeft size={18} />
              </button>
              <span className="cav" style={{ width: 40, height: 40, background: colorFor(String(active.id)) }}>{initials(active.name)}</span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="chat-title">{active.name}</div>
                <div className="crole" style={{ fontWeight: 500 }}>{meta(active)}</div>
              </div>
              <div className="chat-head-faces" aria-hidden="true">
                {members.slice(0, 3).map((m) => (
                  <span key={m.userId} className="cav" style={{ background: colorFor(m.userId) }}>{initials(m.displayName)}</span>
                ))}
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowMembers((v) => !v)}>
                <Users size={14} /> {t("წევრები", "Members")}
              </button>
              <button type="button" className="icon-btn" aria-label={t("ძებნა", "Search")} onClick={() => searchInputRef.current?.focus()}>
                <Search size={16} />
              </button>
            </div>

            {showMembers && (
              <div className="group-members">
                {members.map((m) => (
                  <div key={m.userId} className="group-member">
                    <span className="cav" style={{ width: 28, height: 28, fontSize: 12 }}>{m.displayName.charAt(0)}</span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="cname" style={{ fontSize: 13 }}>{m.displayName}{m.userId === myId ? ` (${t("შენ", "you")})` : ""}</div>
                      <div className="crole">
                        {m.role === "Doctor" ? t("ექიმი", "Doctor") : t("ტრენინგ ცენტრი", "Training Center")}
                        {m.city ? ` · ${m.city}` : ""}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div ref={listRef} className="chat-msgs">
              {messages.length === 0 && (
                <p className="contact-empty" style={{ margin: "auto" }}>{t("ჯერ შეტყობინებები არ არის", "No messages yet")}</p>
              )}
              {messages.map((m, i) => {
                const mine = m.senderId === myId;
                const prev = messages[i - 1];
                const showDay = !prev || dayLabel(prev.sentAt, lang) !== dayLabel(m.sentAt, lang);
                const reactions = m.reactions ?? [];
                const mineEmoji = (emoji: string) =>
                  reactions.some((r) => r.emoji === emoji && r.users.some((u) => u.userId === myId));
                return (
                  <div key={m.id} className={`msg-block${picker?.id === m.id ? " menu-open" : ""}`}>
                    {showDay && <div className="msg-day">{dayLabel(m.sentAt, lang)}</div>}
                    <div className={`msg-row ${mine ? "me" : "them"}`}>
                      {!mine && <span className="cav" style={{ background: colorFor(m.senderId) }}>{initials(m.senderName)}</span>}
                      <div className="msg-col">
                        <div className={`bubble ${mine ? "me" : "them"}${m.unsent ? " unsent" : ""}`}>
                          {!mine && !m.unsent && <div className="bubble-name">{m.senderName}</div>}
                          <div className="bubble-text">
                            {m.unsent
                              ? (mine
                                ? t("შენ გააუქმე შეტყობინება", "You unsent a message")
                                : t("შეტყობინება გაუქმდა", "Message unsent"))
                              : m.text}
                          </div>
                          <div className="bubble-meta">
                            <span>{clock(m.sentAt)}</span>
                            {mine && !m.unsent && <span className="bubble-read">✓✓</span>}
                            {!m.unsent && (
                              <button
                                type="button"
                                className="bubble-act"
                                data-react="1"
                                aria-label={t("რეაქცია", "React")}
                                onClick={(e) => togglePicker(e, m.id, mine)}
                              >
                                <Smile size={13} />
                              </button>
                            )}
                            {mine && !m.unsent && (
                              <button
                                type="button"
                                className="bubble-act"
                                data-react="1"
                                aria-label={t("გაუქმება", "Unsend")}
                                title={t("გაუქმება ყველასთვის", "Unsend for everyone")}
                                onClick={() => void unsend(m)}
                              >
                                <Trash size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                        {reactions.length > 0 && !m.unsent && (
                          <div className="msg-reacts">
                            {reactions.map((r) => (
                              <button
                                key={r.emoji}
                                type="button"
                                className={`msg-react${mineEmoji(r.emoji) ? " mine" : ""}`}
                                title={r.users.map((u) => u.displayName).filter(Boolean).join(", ")}
                                onClick={() => void reactTo(m, r.emoji)}
                              >
                                <span>{r.emoji}</span>
                                <span>{r.count}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {mine && <span className="cav" style={{ background: colorFor(m.senderId) }}>{initials(m.senderName || user?.displayName || "")}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
            {picker && createPortal(
              (() => {
                const message = messages.find((item) => item.id === picker.id);
                if (!message || message.unsent) return null;
                const reactions = message.reactions ?? [];
                const mineEmoji = (emoji: string) =>
                  reactions.some((r) => r.emoji === emoji && r.users.some((u) => u.userId === myId));
                return (
                  <div
                    className={`react-picker is-pop${picker.above ? " above" : ""}${picker.end ? " end" : ""}`}
                    data-react="1"
                    style={{ top: picker.top, left: picker.left }}
                  >
                    {REACTION_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className={mineEmoji(emoji) ? "on" : ""}
                        onClick={() => void reactTo(message, emoji)}
                        aria-label={emoji}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                );
              })(),
              document.body
            )}
            <form
              onSubmit={send}
              className="composer chat-composer"
              onKeyDown={(e) => { if (e.key === "Escape") setText(""); }}
            >
              <textarea
                ref={composerRef}
                className="control"
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                placeholder={t("დაწერე შეტყობინება...", "Type a message...")}
              />
              <EmojiComposer
                inputRef={composerRef}
                value={text}
                onChange={setText}
                label={t("სმაილი", "Emoji")}
                className="icon-btn"
              />
              <button className="btn btn-primary chat-send" aria-label={t("გაგზავნა", "Send")}><Send size={18} /></button>
            </form>
            <div className="chat-hints">
              Enter — {t("გაგზავნა", "send")} · Shift+Enter — {t("ახალი ხაზი", "new line")} · Esc — {t("ტექსტის გასუფთავება", "clear text")}
            </div>
          </>
        )}
      </div>

      {createOpen && (
        <div className="modal" onClick={() => !creating && setCreateOpen(false)}>
          <div className="box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="mhead">
              <div>
                <h3>{t("ტრენინგის ჯგუფის შექმნა", "Create training group")}</h3>
                <p>{t("დარეგისტრირებული ექიმები ავტომატურად დაემატებიან", "Registered doctors will be added automatically")}</p>
              </div>
              <button className="xbtn" onClick={() => setCreateOpen(false)}>×</button>
            </div>
            {creatable.length === 0 ? (
              <p className="contact-empty">{t("ყველა ტრენინგს უკვე აქვს ჯგუფი, ან გამოქვეყნებული ტრენინგი არ გაქვს", "All trainings already have a group, or you have no published trainings")}</p>
            ) : (
              <div>
                {creatable.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className="contact"
                    disabled={creating}
                    onClick={() => createGroup(a.id)}
                  >
                    <span className="cav group-av"><Users size={16} /></span>
                    <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
                      <div className="cname">{a.title}</div>
                      <div className="crole">
                        {a.type || t("ტრენინგი", "Training")} · {a.interestedCount} {t("რეგისტრირებული", "registered")}
                      </div>
                    </div>
                    <Plus size={16} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
