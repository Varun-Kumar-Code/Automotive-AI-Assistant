import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderOpen,
  Loader2,
  LogOut,
  MessageSquareMore,
  Plus,
  Settings,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api, ApiError, getToken, setToken } from "./api";
import { AuthScreen } from "./components/AuthScreen";
import { ChatPanel } from "./components/ChatPanel";
import { LiveBackground } from "./components/LiveBackground";
import type {
  ConversationSummary,
  DocumentItem,
  MessageItem,
  User,
  Vehicle,
} from "./types";

type NavSection = "chat" | "vehicles" | "manuals" | "history" | "settings";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [booting, setBooting] = useState(true);
  const [section, setSection] = useState<NavSection>("chat");
  const [vehiclesExpanded, setVehiclesExpanded] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("2024");

  const refreshData = useCallback(async () => {
    const [v, d, c] = await Promise.all([
      api.listVehicles(),
      api.listDocuments(),
      api.listConversations(),
    ]);
    setVehicles(v);
    setDocuments(d);
    setConversations(c);
  }, []);

  useEffect(() => {
    async function init() {
      if (!getToken()) {
        setBooting(false);
        return;
      }
      try {
        const me = await api.me();
        setUser(me);
        await refreshData();
      } catch {
        setToken(null);
      } finally {
        setBooting(false);
      }
    }
    void init();
  }, [refreshData]);

  async function handleAuthenticated(me: User) {
    setUser(me);
    await refreshData();
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    setVehicles([]);
    setDocuments([]);
    setConversations([]);
    setMessages([]);
    setActiveConversationId(null);
    setSelectedVehicleId(null);
  }

  function handleNewChat() {
    setSection("chat");
    setActiveConversationId(null);
    setMessages([]);
    setChatError(null);
  }

  async function handleOpenConversation(id: string) {
    setChatError(null);
    const detail = await api.getConversation(id);
    setActiveConversationId(detail.id);
    setSelectedVehicleId(detail.vehicle_id);
    setMessages(detail.messages);
    setSection("chat");
  }

  async function handleDeleteConversation(id: string) {
    await api.deleteConversation(id);
    if (activeConversationId === id) {
      handleNewChat();
    }
    await refreshData();
  }

  async function handleSend(question: string) {
    setChatError(null);
    setSending(true);
    const tempUserMsg: MessageItem = {
      id: `tmp-${Date.now()}`,
      role: "user",
      content: question,
      sources: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMsg]);

    try {
      const res = await api.chat({
        question,
        conversation_id: activeConversationId,
        vehicle_id: selectedVehicleId,
      });
      setActiveConversationId(res.conversation_id);
      setMessages((prev) => [
        ...prev,
        {
          id: res.message_id,
          role: "assistant",
          content: res.answer,
          sources: res.sources,
          created_at: new Date().toISOString(),
        },
      ]);
      await refreshData();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempUserMsg.id));
      setChatError(err instanceof ApiError ? err.message : "Failed to get answer");
    } finally {
      setSending(false);
    }
  }

  async function handleUploadFile(file: File) {
    setChatError(null);
    setUploading(true);
    try {
      const uploaded = await api.uploadDocument(file, selectedVehicleId || undefined);
      await refreshData();
      setBusyDocId(uploaded.id);
      await api.ingestDocument(uploaded.id);
      await refreshData();
    } catch (err) {
      setChatError(err instanceof ApiError ? err.message : "Upload or ingest failed");
      await refreshData();
    } finally {
      setUploading(false);
      setBusyDocId(null);
    }
  }

  async function handleIngest(id: string) {
    setChatError(null);
    setBusyDocId(id);
    try {
      await api.ingestDocument(id);
      await refreshData();
    } catch (err) {
      setChatError(err instanceof ApiError ? err.message : "Ingestion failed");
      await refreshData();
    } finally {
      setBusyDocId(null);
    }
  }

  async function handleAddVehicle() {
    if (!make.trim() || !model.trim()) return;
    await api.createVehicle({
      make: make.trim(),
      model: model.trim(),
      year: Number(year) || 2024,
    });
    setMake("");
    setModel("");
    setShowAddVehicle(false);
    await refreshData();
  }

  if (booting) {
    return (
      <div className="relative flex min-h-screen items-center justify-center text-sm text-slate-200">
        <LiveBackground />
        Loading AutoMind AI…
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  return (
    <div
      className={`relative flex h-screen w-screen items-center justify-center overflow-hidden transition-all ${
        isFullscreen ? "p-0" : "p-3 sm:p-6 lg:p-10"
      }`}
    >
      <LiveBackground />

      {/* Main Floating Frosted Glass Container */}
      <div
        className={`glass-shell flex h-full w-full overflow-hidden ${
          isFullscreen ? "rounded-none" : "max-w-[1380px] rounded-2xl"
        }`}
      >
        {/* Left Glass Sidebar */}
        <aside className="flex w-60 shrink-0 flex-col border-r border-white/10">
          {/* Brand Header */}
          <div className="flex items-center gap-2.5 border-b border-white/10 px-5 py-4">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-100 to-sky-300 text-[#0c1a38] shadow">
              <Car className="h-4 w-4 stroke-[2.25]" />
            </div>
            <span className="text-[15px] font-semibold tracking-tight text-white">
              AutoMindAI
            </span>
          </div>

          {/* Nav items */}
          <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
            <button
              type="button"
              onClick={() => setSection("chat")}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                section === "chat"
                  ? "nav-active-pill"
                  : "text-slate-200/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <MessageSquareMore className="h-4 w-4" />
              <span>Chat</span>
            </button>

            {/* My Vehicles (expandable like "My Trips") */}
            <div>
              <button
                type="button"
                onClick={() => {
                  setVehiclesExpanded((e) => !e);
                  setSection("vehicles");
                }}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm transition ${
                  section === "vehicles"
                    ? "bg-white/15 font-medium text-white"
                    : "text-slate-200/80 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <FolderOpen className="h-4 w-4" />
                  My Vehicles
                </span>
                {vehiclesExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 opacity-75" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 opacity-75" />
                )}
              </button>

              {vehiclesExpanded && (
                <div className="mt-1 space-y-1 pl-3 pr-1">
                  {vehicles.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVehicleId(v.id);
                        setSection("chat");
                      }}
                      className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                        selectedVehicleId === v.id
                          ? "bg-cyan-200/20 text-cyan-100"
                          : "text-slate-300/80 hover:bg-white/10"
                      }`}
                    >
                      <Car className="h-3 w-3 shrink-0" />
                      <span className="truncate">
                        {v.year} {v.make} {v.model}
                      </span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setShowAddVehicle((s) => !s)}
                    className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-cyan-200 hover:bg-white/10"
                  >
                    <Plus className="h-3 w-3" /> Add Vehicle
                  </button>
                  {showAddVehicle && (
                    <div className="space-y-1.5 rounded-lg border border-white/10 bg-slate-950/40 p-2">
                      <input
                        placeholder="Make"
                        value={make}
                        onChange={(e) => setMake(e.target.value)}
                        className="w-full rounded bg-white/10 px-2 py-1 text-xs text-white placeholder-slate-400 outline-none"
                      />
                      <input
                        placeholder="Model"
                        value={model}
                        onChange={(e) => setModel(e.target.value)}
                        className="w-full rounded bg-white/10 px-2 py-1 text-xs text-white placeholder-slate-400 outline-none"
                      />
                      <input
                        type="number"
                        placeholder="Year"
                        value={year}
                        onChange={(e) => setYear(e.target.value)}
                        className="w-full rounded bg-white/10 px-2 py-1 text-xs text-white placeholder-slate-400 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAddVehicle()}
                        className="nav-active-pill w-full rounded py-1 text-[11px] font-semibold"
                      >
                        Save
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSection("manuals")}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm transition ${
                section === "manuals"
                  ? "bg-white/15 font-medium text-white"
                  : "text-slate-200/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FileText className="h-4 w-4" />
                Saved Manuals
              </span>
              {documents.length > 0 && (
                <span className="rounded-full bg-white/10 px-1.5 text-[10px] text-slate-200">
                  {documents.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSection("history")}
              className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm transition ${
                section === "history"
                  ? "bg-white/15 font-medium text-white"
                  : "text-slate-200/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Bell className="h-4 w-4" />
                Chat History
              </span>
              {conversations.length > 0 && (
                <span className="rounded-full bg-white/10 px-1.5 text-[10px] text-slate-200">
                  {conversations.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSection("settings")}
              className={`flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm transition ${
                section === "settings"
                  ? "bg-white/15 font-medium text-white"
                  : "text-slate-200/80 hover:bg-white/10 hover:text-white"
              }`}
            >
              <Settings className="h-4 w-4" />
              <span>Preferences</span>
            </button>

            {/* Quick drawer preview for manuals / history */}
            {section === "manuals" && (
              <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                {documents.length === 0 ? (
                  <p className="px-2 text-[11px] text-slate-300/70">
                    Use the paperclip in Chat to upload a PDF, DOCX, or TXT.
                  </p>
                ) : (
                  documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="glass-card rounded-lg p-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <p className="truncate font-medium text-white">
                          {doc.filename}
                        </p>
                        <div className="flex shrink-0 items-center gap-0.5">
                          {doc.status !== "ready" && (
                            <button
                              type="button"
                              onClick={() => void handleIngest(doc.id)}
                              disabled={busyDocId === doc.id}
                              title="Process & embed"
                              className="rounded p-1 text-cyan-200 hover:bg-white/10"
                            >
                              {busyDocId === doc.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Sparkles className="h-3 w-3" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteDocument(doc.id);
                              await refreshData();
                            }}
                            title="Delete"
                            className="rounded p-1 text-slate-400 hover:text-red-300"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                        {doc.status === "ready" ? (
                          <span className="inline-flex items-center gap-0.5 text-emerald-300">
                            <CheckCircle2 className="h-2.5 w-2.5" /> ready
                          </span>
                        ) : (
                          <span className="text-amber-200">{doc.status}</span>
                        )}
                        {doc.page_count !== null && (
                          <span className="text-slate-300/70">
                            · {doc.page_count}p
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {section === "history" && (
              <div className="mt-3 space-y-1 border-t border-white/10 pt-3">
                {conversations.length === 0 ? (
                  <p className="px-2 text-[11px] text-slate-300/70">
                    No conversations yet.
                  </p>
                ) : (
                  conversations.map((conv) => (
                    <div
                      key={conv.id}
                      className="group flex items-center justify-between rounded-lg px-2 py-1.5 text-xs text-slate-200 hover:bg-white/10"
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenConversation(conv.id)}
                        className="flex-1 truncate text-left"
                      >
                        {conv.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteConversation(conv.id)}
                        className="ml-1 hidden text-slate-400 hover:text-red-300 group-hover:block"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {section === "settings" && (
              <div className="mt-3 space-y-2 border-t border-white/10 px-2 pt-3 text-[11px] text-slate-300/85">
                <p>
                  <span className="text-slate-400">User:</span>{" "}
                  {user.full_name || user.email}
                </p>
                <p>
                  <span className="text-slate-400">Vector DB:</span> PostgreSQL 18
                  + pgvector
                </p>
                <p className="text-slate-400">
                  Tip: Drop any looping video at{" "}
                  <code className="rounded bg-white/10 px-1 text-cyan-200">
                    frontend/public/bg-video.mp4
                  </code>{" "}
                  to replace the live sky wallpaper.
                </p>
              </div>
            )}
          </nav>

          {/* Log Out pinned bottom */}
          <div className="border-t border-white/10 px-3 py-3">
            <button
              type="button"
              onClick={handleLogout}
              className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm text-slate-200/85 transition hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
              <span>Log Out</span>
            </button>
          </div>
        </aside>

        {/* Main Glass Chat Area */}
        <ChatPanel
          messages={messages}
          sending={sending}
          uploading={uploading}
          error={chatError}
          vehicles={vehicles}
          selectedVehicleId={selectedVehicleId}
          onSelectVehicle={setSelectedVehicleId}
          onNewChat={handleNewChat}
          onSend={handleSend}
          onUploadFile={handleUploadFile}
          isFullscreen={isFullscreen}
          onToggleFullscreen={() => setIsFullscreen((f) => !f)}
        />
      </div>
    </div>
  );
}
