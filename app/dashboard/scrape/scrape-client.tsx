"use client";

import { useState, useEffect, useCallback } from "react";
import { TerminalWindow } from "@/components/terminal/terminal-window";
import { Loader2, Play, RefreshCw, GitBranch, Square } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";

type ScrapeSource = "skillsmp" | "clawhub" | "tencent" | "skillhub_club";
type JobType = "SCRAPE" | "GITHUB_SYNC";

interface Job {
  id: string;
  type: JobType;
  sources: ScrapeSource[];
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  totalCount: number;
  processedCount: number;
  insertedCount: number;
  skippedCount: number;
  mergedCount: number;
  failedCount: number;
  errorMessage: string | null;
  createdAt: string;
}

const SOURCE_LABELS: Record<ScrapeSource, string> = {
  skillsmp: "SkillsMP",
  clawhub: "ClawHub",
  tencent: "Tencent SkillHub",
  skillhub_club: "SkillHub.club",
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: "⏳",
  RUNNING: "🔄",
  COMPLETED: "✅",
  FAILED: "❌",
};

const TYPE_LABELS: Record<JobType, string> = {
  SCRAPE: "🕷",
  GITHUB_SYNC: "🔗",
};

export function ScrapeClient() {
  const [selectedSources, setSelectedSources] = useState<ScrapeSource[]>([]);
  const [mode, setMode] = useState<"full" | "incremental">("full");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [syncLimit, setSyncLimit] = useState(500);
  const [syncing, setSyncing] = useState(false);
  const { t } = useI18n();

  // GitHub 同步进度
  const [ghProgress, setGhProgress] = useState<{
    synced: number;
    total: number;
    remaining: number;
  } | null>(null);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/scrape/jobs");
      if (res.ok) setJobs(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchGhProgress = useCallback(async () => {
    const res = await fetch("/api/admin/scrape/github-sync");
    if (res.ok) setGhProgress(await res.json());
  }, []);

  useEffect(() => {
    fetchJobs();
    fetchGhProgress();
  }, [fetchJobs, fetchGhProgress]);

  // 轮询运行中的任务
  useEffect(() => {
    const hasRunning = jobs.some(
      (j) => j.status === "PENDING" || j.status === "RUNNING"
    );
    if (!hasRunning && syncing) {
      setSyncing(false);
    }
    if (!hasRunning) return;
    const interval = setInterval(() => {
      fetchJobs();
      fetchGhProgress();
    }, 5000);
    return () => clearInterval(interval);
  }, [jobs, fetchJobs, fetchGhProgress, syncing]);

  const toggleSource = (source: ScrapeSource) => {
    setSelectedSources((prev) =>
      prev.includes(source)
        ? prev.filter((s) => s !== source)
        : [...prev, source]
    );
  };

  const handleScrape = async () => {
    if (selectedSources.length === 0) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/scrape/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sources: selectedSources, mode }),
      });
      if (res.ok) {
        setSelectedSources([]);
        await fetchJobs();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGhSync = async () => {
    setSyncing(true);
    try {
      await fetch("/api/admin/scrape/github-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: syncLimit }),
      });
      // 等一秒让任务创建完成再刷新
      await new Promise((r) => setTimeout(r, 1000));
      await fetchJobs();
      await fetchGhProgress();
    } catch {
      setSyncing(false);
    }
  };

  const ghPct = ghProgress && ghProgress.total > 0
    ? Math.round((ghProgress.synced / ghProgress.total) * 100)
    : 0;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <TerminalWindow title="scrape-manager">
        <div className="space-y-1">
          <p className="text-primary">$ scrape --manage</p>
          <p className="text-foreground/80">{t.scrape.title}</p>
        </div>
      </TerminalWindow>

      {/* 数据源爬取 */}
      <section className="mt-8">
        <h2 className="font-mono text-sm text-muted-foreground mb-4">
          {"// ─── " + t.scrape.dataSourceScrape + " ───────────────────────────────"}
        </h2>
        <div className="grid grid-cols-2 gap-3">
          {(Object.entries(SOURCE_LABELS) as [ScrapeSource, string][]).map(
            ([key, label]) => (
              <button
                key={key}
                onClick={() => toggleSource(key)}
                className={`rounded border p-3 font-mono text-sm text-left transition-colors ${
                  selectedSources.includes(key)
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:border-primary/50"
                }`}
              >
                <span className="mr-2">
                  {selectedSources.includes(key) ? "☑" : "☐"}
                </span>
                {label}
              </button>
            )
          )}
        </div>
        <div className="mt-4 flex gap-3">
          <button
            onClick={() => setMode("full")}
            className={`rounded border px-3 py-1.5 font-mono text-xs transition-colors ${
              mode === "full"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:border-primary/50"
            }`}
          >
            {t.scrape.fullScrape}
          </button>
          <button
            onClick={() => setMode("incremental")}
            className={`rounded border px-3 py-1.5 font-mono text-xs transition-colors ${
              mode === "incremental"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:border-primary/50"
            }`}
          >
            {t.scrape.incrementalSync}
          </button>
        </div>
        <button
          onClick={handleScrape}
          disabled={selectedSources.length === 0 || submitting}
          className="mt-4 flex items-center gap-2 rounded border border-primary px-4 py-2 font-mono text-sm text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {submitting ? t.scrape.submitting : mode === "incremental" ? t.scrape.incrementalSync : t.scrape.fullScrape}
        </button>
      </section>

      {/* GitHub 信息同步 */}
      <section className="mt-8">
        <h2 className="font-mono text-sm text-muted-foreground mb-4">
          {"// ─── " + t.scrape.githubSync + " ──────────────────────────"}
        </h2>
        {ghProgress && (
          <div className="rounded border border-border bg-card p-4 mb-4 font-mono text-xs">
            <div className="flex gap-6 mb-3">
              <div>
                <span className="text-muted-foreground">{t.scrape.synced}</span>
                <div className="text-green-500 mt-1">{ghProgress.synced}</div>
              </div>
              <div>
                <span className="text-muted-foreground">{t.scrape.totalCount}</span>
                <div className="text-foreground mt-1">{ghProgress.total}</div>
              </div>
              <div>
                <span className="text-muted-foreground">{t.scrape.remaining}</span>
                <div className="text-yellow-500 mt-1">{ghProgress.remaining}</div>
              </div>
              <div>
                <span className="text-muted-foreground">{t.scrape.progress}</span>
                <div className="text-primary mt-1">{ghPct}%</div>
              </div>
            </div>
            <div className="h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-primary transition-all duration-500"
                style={{ width: `${ghPct}%` }}
              />
            </div>
          </div>
        )}
        <div className="flex items-center gap-3">
          <label className="font-mono text-xs text-muted-foreground">
            {t.scrape.syncCount}
            <input
              type="number"
              value={syncLimit}
              onChange={(e) => setSyncLimit(Math.max(1, parseInt(e.target.value) || 500))}
              className="ml-2 w-20 rounded border border-border bg-muted/50 px-2 py-1 font-mono text-xs"
            />
          </label>
          <button
            onClick={handleGhSync}
            disabled={syncing}
            className="flex items-center gap-2 rounded border border-primary px-4 py-2 font-mono text-sm text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
          >
            {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitBranch className="h-4 w-4" />}
            {syncing ? t.scrape.syncing : t.scrape.syncGithub}
          </button>
        </div>
      </section>

      {/* 统一任务列表 */}
      <section className="mt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-mono text-sm text-muted-foreground">
            {"// ─── " + t.scrape.taskList + " ─────────────────────────────────"}
          </h2>
          <button
            onClick={() => { fetchJobs(); fetchGhProgress(); }}
            disabled={loading}
            className="font-mono text-xs text-primary hover:underline flex items-center gap-1"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            {t.common.refresh}
          </button>
        </div>

        {jobs.length === 0 ? (
          <div className="rounded border border-border bg-card p-6 text-center">
            <p className="font-mono text-sm text-muted-foreground">{t.scrape.noTasks}</p>
          </div>
        ) : (
          <div className="space-y-3">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function JobCard({ job }: { job: Job }) {
  const [expanded, setExpanded] = useState(false);
  const [stopping, setStopping] = useState(false);
  const { t } = useI18n();
  const isRunning = job.status === "RUNNING" || job.status === "PENDING";
  const typeLabel = (TYPE_LABELS[job.type] || "") + " " + (job.type === "SCRAPE" ? t.scrape.scrapeType.replace("🕷 ", "") : t.scrape.githubSyncType.replace("🔗 ", ""));
  const statusLabel = {
    PENDING: t.scrape.pending,
    RUNNING: t.scrape.running,
    COMPLETED: t.scrape.completed,
    FAILED: t.scrape.failed,
  }[job.status] || job.status;
  const pct = job.totalCount > 0 ? Math.round((job.processedCount / job.totalCount) * 100) : 0;

  const handleStop = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setStopping(true);
    await fetch(`/api/admin/scrape/jobs/${job.id}/stop`, { method: "POST" });
  };

  return (
    <div className="rounded border border-border bg-card overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-muted/30 transition-colors"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-muted">{typeLabel}</span>
            <span className="font-mono text-sm">{statusLabel}</span>
            {isRunning && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
            {isRunning && (
              <button
                onClick={handleStop}
                disabled={stopping}
                className="flex items-center gap-1 rounded border border-red-500/50 px-2 py-0.5 font-mono text-xs text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50"
              >
                <Square className="h-3 w-3" />
                {stopping ? t.scrape.stopping : t.scrape.stop}
              </button>
            )}
          </div>
          <p className="font-mono text-xs text-muted-foreground mt-1">
            {job.type === "SCRAPE"
              ? job.sources.map((s) => SOURCE_LABELS[s] || s).join(", ")
              : `${job.processedCount} / ${job.totalCount}`}
          </p>
        </div>
        <div className="font-mono text-xs text-muted-foreground shrink-0 ml-4">
          {new Date(job.createdAt).toLocaleString("zh-CN")}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-3 border-t border-border pt-3">
          {/* 进度条 */}
          {job.totalCount > 0 && (
            <div className="mb-3">
              <div className="flex justify-between font-mono text-xs text-muted-foreground mb-1">
                <span>{job.processedCount} / {job.totalCount}</span>
                <span>{pct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-500"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 font-mono text-xs">
            <div>
              <span className="text-muted-foreground">{t.scrape.processed}</span>
              <div className="text-foreground mt-1">{job.processedCount}</div>
            </div>
            <div>
              <span className="text-muted-foreground">{t.scrape.success}</span>
              <div className="text-green-500 mt-1">{job.insertedCount}</div>
            </div>
            <div>
              <span className="text-muted-foreground">{t.scrape.skipped}</span>
              <div className="text-yellow-500 mt-1">{job.skippedCount}</div>
            </div>
            <div>
              <span className="text-muted-foreground">{t.scrape.merged}</span>
              <div className="text-blue-500 mt-1">{job.mergedCount}</div>
            </div>
            <div>
              <span className="text-muted-foreground">{t.scrape.failed}</span>
              <div className="text-red-500 mt-1">{job.failedCount || 0}</div>
            </div>
          </div>
          {job.errorMessage && (
            <div className="mt-3 rounded bg-red-500/10 p-2 font-mono text-xs text-red-400">
              {job.errorMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
