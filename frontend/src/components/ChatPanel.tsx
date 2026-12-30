import {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowUp,
  Car,
  ChevronDown,
  ChevronUp,
  Droplets,
  FileText,
  Gauge,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  Paperclip,
  ShieldAlert,
  SquarePen,
  Wrench,
} from "lucide-react";
import type { MessageItem, SourceCitation, Vehicle } from "../types";

function renderInline(text: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\])/g;
  const parts = text.split(pattern);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-cyan-200"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (
      part.startsWith("[") &&
      part.endsWith("]") &&
      /p\.\s*\d+|\.pdf|\.docx|\.txt/i.test(part)
    ) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded-md bg-cyan-200/15 px-1.5 py-0.5 text-[11px] font-medium text-cyan-100 ring-1 ring-cyan-200/30"
        >
          {part.slice(1, -1)}
        </span>
      );
    }
    return part;
  });
}

function FormattedAnswer({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let listType: "ul" | "ol" | null = null;
  let paragraphLines: string[] = [];

  const flushParagraph = (key: string) => {
    if (paragraphLines.length === 0) return;
    blocks.push(
      <p key={key} className="leading-relaxed text-slate-100/95">
        {renderInline(paragraphLines.join(" "))}
      </p>
    );
    paragraphLines = [];
  };

  const flushList = (key: string) => {
    if (listItems.length === 0 || !listType) return;
    const Tag = listType;
    blocks.push(
      <Tag
        key={key}
        className={
          listType === "ul"
            ? "ml-4 list-disc space-y-2 text-slate-100/95 marker:text-amber-300"
            : "ml-4 list-decimal space-y-2 text-slate-100/95 marker:text-amber-300"
        }
      >
        {listItems.map((item, i) => (
          <li key={i} className="pl-1 leading-relaxed">
            {renderInline(item)}
          </li>
        ))}
      </Tag>
    );
    listItems = [];
    listType = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph(`p-${idx}`);
      flushList(`l-${idx}`);
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      flushParagraph(`p-${idx}`);
      if (listType && listType !== "ul") flushList(`l-${idx}`);
      listType = "ul";
      listItems.push(bulletMatch[1]);
      return;
    }

    const numMatch = line.match(/^\d+\.\s+(.*)$/);
    if (numMatch) {
      flushParagraph(`p-${idx}`);
      if (listType && listType !== "ol") flushList(`l-${idx}`);
      listType = "ol";
      listItems.push(numMatch[1]);
      return;
    }

    const headingMatch = line.match(/^#{1,3}\s+(.*)$/);
    if (headingMatch) {
      flushParagraph(`p-${idx}`);
      flushList(`l-${idx}`);
      blocks.push(
        <h4 key={`h-${idx}`} className="pt-1 text-sm font-semibold text-white">
          {renderInline(headingMatch[1])}
        </h4>
      );
      return;
    }

    flushList(`l-${idx}`);
    paragraphLines.push(line);
  });

  flushParagraph("p-end");
  flushList("l-end");

  return <div className="space-y-3">{blocks}</div>;
}

function CitationList({ sources }: { sources: SourceCitation[] }) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);
  if (!sources.length) return null;

  return (
    <div className="mt-3 space-y-2 border-t border-white/10 pt-2.5">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-300/70">
        Sources ({sources.length})
      </p>
      <div className="flex flex-wrap gap-1.5">
        {sources.map((src, idx) => {
          const isOpen = expandedIdx === idx;
          return (
            <button
              key={`${src.document_id}-${src.page_number}-${idx}`}
              type="button"
              onClick={() => setExpandedIdx(isOpen ? null : idx)}
              className="glass-card inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-slate-200 transition"
            >
              <FileText className="h-3 w-3 text-cyan-200" />
              <span>{src.filename}</span>
              {src.page_number !== null && (
                <span className="text-slate-300/70">p.{src.page_number}</span>
              )}
              <span className="text-[10px] text-emerald-300">
                {Math.round(src.score * 100)}%
              </span>
              {isOpen ? (
                <ChevronUp className="h-3 w-3" />
              ) : (
                <ChevronDown className="h-3 w-3" />
              )}
            </button>
          );
        })}
      </div>
      {expandedIdx !== null && sources[expandedIdx] && (
        <div className="rounded-xl border border-white/10 bg-slate-950/50 p-3 text-xs leading-relaxed text-slate-200">
          <p className="mb-1 text-[10px] font-medium text-cyan-200">
            Excerpt from {sources[expandedIdx].filename}
            {sources[expandedIdx].page_number !== null
              ? ` (page ${sources[expandedIdx].page_number})`
              : ""}
          </p>
          <p className="whitespace-pre-wrap">{sources[expandedIdx].excerpt}</p>
        </div>
      )}
    </div>
  );
}

const SUGGESTIONS = [
  {
    icon: Droplets,
    text: "What engine oil type and interval should I use?",
  },
  {
    icon: Gauge,
    text: "What is the recommended cold tire pressure?",
  },
  {
    icon: ShieldAlert,
    text: "Explain the dashboard warning lights and actions",
  },
  {
    icon: Wrench,
    text: "What maintenance warranty programs are included?",
  },
];

interface ChatPanelProps {
  messages: MessageItem[];
  sending: boolean;
  uploading: boolean;
  error: string | null;
  vehicles: Vehicle[];
  selectedVehicleId: string | null;
  onSelectVehicle: (id: string | null) => void;
  onNewChat: () => void;
  onSend: (question: string) => Promise<void>;
  onUploadFile: (file: File) => Promise<void>;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

export function ChatPanel({
  messages,
  sending,
  uploading,
  error,
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
  onNewChat,
  onSend,
  onUploadFile,
  isFullscreen,
  onToggleFullscreen,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [scopeOpen, setScopeOpen] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  async function submitQuestion() {
    const q = input.trim();
    if (!q || sending) return;
    setInput("");
    await onSend(q);
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuestion();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submitQuestion();
    }
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await onUploadFile(file);
    if (fileRef.current) fileRef.current.value = "";
  }

  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId);
  const scopeLabel = activeVehicle
    ? `${activeVehicle.year} ${activeVehicle.make} ${activeVehicle.model}`
    : "AutoMind 2.5";

  const composer = (
    <form
      onSubmit={handleFormSubmit}
      className="glass-card rounded-2xl px-4 py-3 transition focus-within:border-cyan-200/45"
    >
      <textarea
        rows={messages.length === 0 ? 2 : 1}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Ex: What engine oil type and maintenance schedule does my manual recommend?"
        className="w-full resize-none bg-transparent text-sm text-white placeholder-slate-300/60 outline-none"
      />
      <div className="mt-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            title="Attach PDF, DOCX, or TXT manual"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-white/5 text-slate-200 transition hover:bg-white/15 disabled:opacity-50"
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Paperclip className="h-4 w-4" />
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
          {uploading && (
            <span className="text-[11px] text-cyan-200">
              Uploading &amp; indexing manual…
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            title="Voice input (coming soon)"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-white/5 text-slate-300 transition hover:bg-white/15 hover:text-white"
          >
            <Mic className="h-4 w-4" />
          </button>
          <button
            type="submit"
            disabled={sending || !input.trim()}
            title="Send message"
            className="nav-active-pill flex h-8 w-8 items-center justify-center rounded-full transition hover:brightness-105 disabled:opacity-40"
          >
            {sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUp className="h-4 w-4 stroke-[2.25]" />
            )}
          </button>
        </div>
      </div>
    </form>
  );

  return (
    <div className="relative flex flex-1 flex-col overflow-hidden">
      {/* Top Bar matching reference */}
      <header className="relative flex items-center justify-between px-6 py-4">
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? "Exit expanded view" : "Expand view"}
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          {isFullscreen ? (
            <Minimize2 className="h-4 w-4" />
          ) : (
            <Maximize2 className="h-4 w-4" />
          )}
        </button>

        {/* Center model/vehicle scope selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setScopeOpen((o) => !o)}
            className="flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium text-slate-100 transition hover:bg-white/10"
          >
            <span>{scopeLabel}</span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-300" />
          </button>
          {scopeOpen && (
            <div className="glass-shell absolute left-1/2 top-full z-30 mt-2 w-56 -translate-x-1/2 rounded-xl p-1.5">
              <button
                type="button"
                onClick={() => {
                  onSelectVehicle(null);
                  setScopeOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                  selectedVehicleId === null
                    ? "bg-white/15 text-white"
                    : "text-slate-300 hover:bg-white/10"
                }`}
              >
                <Car className="h-3.5 w-3.5 text-cyan-200" />
                AutoMind 2.5 (All manuals)
              </button>
              {vehicles.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    onSelectVehicle(v.id);
                    setScopeOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                    selectedVehicleId === v.id
                      ? "bg-white/15 text-white"
                      : "text-slate-300 hover:bg-white/10"
                  }`}
                >
                  <Car className="h-3.5 w-3.5 text-amber-300" />
                  <span className="truncate">
                    {v.year} {v.make} {v.model}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onNewChat}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
        >
          <SquarePen className="h-3.5 w-3.5" />
          <span>New Chat</span>
        </button>
      </header>

      {/* Body */}
      {messages.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 pb-10">
          <div className="w-full max-w-[660px] text-center">
            {/* Glowing Amber Orb */}
            <div className="amber-orb mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full text-white">
              <Car className="h-8 w-8" />
            </div>

            <h2 className="text-3xl font-semibold tracking-tight text-white">
              What Can I Help You Check Today?
            </h2>
            <p className="mx-auto mt-2.5 max-w-md text-xs leading-relaxed text-slate-200/75">
              AutoMind AI searches your uploaded vehicle owner manuals and gives
              clear, cited answers with exact page numbers—instantly.
            </p>

            {error && (
              <div className="mx-auto mt-4 max-w-xl rounded-xl border border-red-400/35 bg-red-500/15 px-4 py-2 text-xs text-red-100">
                {error}
              </div>
            )}

            {/* Centered Glass Composer */}
            <div className="mt-7 text-left">{composer}</div>

            {/* 2x2 Glass Suggestion Cards */}
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SUGGESTIONS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.text}
                    type="button"
                    disabled={sending}
                    onClick={() => void onSend(item.text)}
                    className="glass-card flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs text-slate-100 transition disabled:opacity-50"
                  >
                    <span className="amber-orb flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="leading-snug">{item.text}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex-1 overflow-y-auto px-6 py-4">
            <div className="mx-auto max-w-3xl space-y-5">
              {messages.map((msg) => {
                const isUser = msg.role === "user";
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
                  >
                    {!isUser && (
                      <div className="amber-orb flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white">
                        <Car className="h-4 w-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        isUser
                          ? "nav-active-pill font-medium"
                          : "glass-card text-slate-100"
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      ) : (
                        <FormattedAnswer content={msg.content} />
                      )}
                      {!isUser && msg.sources && (
                        <CitationList sources={msg.sources} />
                      )}
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-center gap-3">
                  <div className="amber-orb flex h-8 w-8 items-center justify-center rounded-full text-white">
                    <Car className="h-4 w-4" />
                  </div>
                  <div className="glass-card flex items-center gap-2 rounded-2xl px-4 py-3 text-xs text-slate-200">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-200" />
                    Searching manuals &amp; generating answer…
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          </div>

          <div className="px-6 pb-5 pt-2">
            {error && (
              <div className="mx-auto mb-2 max-w-3xl rounded-xl border border-red-400/35 bg-red-500/15 px-3 py-2 text-xs text-red-100">
                {error}
              </div>
            )}
            <div className="mx-auto max-w-3xl">{composer}</div>
          </div>
        </>
      )}
    </div>
  );
}
