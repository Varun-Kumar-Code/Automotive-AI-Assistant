import { ChangeEvent, FormEvent, useRef, useState } from "react";
import {
  Car,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  AlertCircle,
} from "lucide-react";
import { api, ApiError } from "../api";
import type { DocumentItem, Vehicle } from "../types";

interface GaragePanelProps {
  vehicles: Vehicle[];
  documents: DocumentItem[];
  selectedVehicleId: string | null;
  onSelectVehicle: (id: string | null) => void;
  onRefresh: () => Promise<void>;
}

const STATUS_BADGE: Record<DocumentItem["status"], string> = {
  ready: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  processing: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  pending: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  failed: "bg-red-500/15 text-red-300 border-red-500/30",
};

export function GaragePanel({
  vehicles,
  documents,
  selectedVehicleId,
  onSelectVehicle,
  onRefresh,
}: GaragePanelProps) {
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("2024");
  const [nickname, setNickname] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleAddVehicle(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusyId("add-vehicle");
    try {
      await api.createVehicle({
        make,
        model,
        year: Number(year),
        nickname: nickname.trim() || undefined,
      });
      setMake("");
      setModel("");
      setNickname("");
      setShowAddVehicle(false);
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to add vehicle");
    } finally {
      setBusyId(null);
    }
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const uploaded = await api.uploadDocument(file, selectedVehicleId || undefined);
      await onRefresh();
      setBusyId(uploaded.id);
      await api.ingestDocument(uploaded.id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload or ingest failed");
    } finally {
      setUploading(false);
      setBusyId(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleIngest(id: string) {
    setError(null);
    setBusyId(id);
    try {
      await api.ingestDocument(id);
      await onRefresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Ingestion failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteDoc(id: string) {
    setBusyId(id);
    try {
      await api.deleteDocument(id);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteVehicle(id: string) {
    setBusyId(id);
    try {
      await api.deleteVehicle(id);
      if (selectedVehicleId === id) onSelectVehicle(null);
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  const visibleDocs = selectedVehicleId
    ? documents.filter((d) => d.vehicle_id === selectedVehicleId)
    : documents;

  return (
    <div className="space-y-5">
      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Vehicles */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Vehicles
          </h2>
          <button
            type="button"
            onClick={() => setShowAddVehicle((v) => !v)}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-sky-400 hover:bg-sky-500/10"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </div>

        {showAddVehicle && (
          <form
            onSubmit={handleAddVehicle}
            className="mb-3 space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3"
          >
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Make (e.g. Toyota)"
                value={make}
                onChange={(e) => setMake(e.target.value)}
                className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-500"
              />
              <input
                required
                placeholder="Model (e.g. Camry)"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="number"
                min={1886}
                max={2100}
                placeholder="Year"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-500"
              />
              <input
                placeholder="Nickname (optional)"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-sky-500"
              />
            </div>
            <button
              type="submit"
              disabled={busyId === "add-vehicle"}
              className="w-full rounded-md bg-sky-500 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-60"
            >
              Save Vehicle
            </button>
          </form>
        )}

        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onSelectVehicle(null)}
            className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition ${
              selectedVehicleId === null
                ? "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30"
                : "text-slate-300 hover:bg-slate-800/70"
            }`}
          >
            <Car className="h-3.5 w-3.5" />
            All vehicles &amp; manuals
          </button>

          {vehicles.map((v) => (
            <div
              key={v.id}
              className={`group flex items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                selectedVehicleId === v.id
                  ? "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30"
                  : "text-slate-300 hover:bg-slate-800/70"
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectVehicle(v.id)}
                className="flex flex-1 items-center gap-2 text-left"
              >
                <Car className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {v.year} {v.make} {v.model}
                  {v.nickname ? ` (${v.nickname})` : ""}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleDeleteVehicle(v.id)}
                disabled={busyId === v.id}
                className="ml-1 hidden rounded p-1 text-slate-500 hover:text-red-400 group-hover:block"
                title="Delete vehicle"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Documents */}
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Manuals ({visibleDocs.length})
          </h2>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-1 text-xs font-medium text-sky-300 ring-1 ring-sky-500/30 hover:bg-sky-500/25 disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Upload className="h-3 w-3" />
            )}
            Upload
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {visibleDocs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-800 px-3 py-4 text-center text-xs text-slate-500">
            Upload a PDF, DOCX, or TXT manual to start asking questions.
          </p>
        ) : (
          <div className="space-y-2">
            {visibleDocs.map((doc) => (
              <div
                key={doc.id}
                className="rounded-lg border border-slate-800/80 bg-slate-950/60 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2">
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-200">
                        {doc.filename}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
                            STATUS_BADGE[doc.status]
                          }`}
                        >
                          {doc.status === "ready" && (
                            <CheckCircle2 className="h-2.5 w-2.5" />
                          )}
                          {doc.status}
                        </span>
                        {doc.page_count !== null && (
                          <span className="text-[10px] text-slate-500">
                            {doc.page_count}p
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {doc.status !== "ready" && (
                      <button
                        type="button"
                        onClick={() => handleIngest(doc.id)}
                        disabled={busyId === doc.id}
                        title="Process & embed document"
                        className="rounded p-1 text-sky-400 hover:bg-sky-500/15 disabled:opacity-50"
                      >
                        {busyId === doc.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(doc.id)}
                      disabled={busyId === doc.id}
                      title="Delete document"
                      className="rounded p-1 text-slate-500 hover:text-red-400 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                {doc.error_message && (
                  <p className="mt-1.5 text-[10px] text-red-400">
                    {doc.error_message}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
