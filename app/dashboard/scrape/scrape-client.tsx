"use client";

import { useState, useEffect, useCallback } from "react";
import { TerminalWindow } from "@/components/terminal/terminal-window";
import { Loader2, Play, RefreshCw } from "lucide-react";

type ScrapeSource = "skillsmp" | "clawhub" | "tencent" | "skillhub_club";

interface Job {
  id: string;
  sources: ScrapeSource[];
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  totalCount: number;
  processedCount: number;
  insertedCount: number;
  skippedCount: number;
  mergedCount: number;
  errorMessage: string | null;
  createdAt: string;
  realtime?: {
    status: string;
    processedCount: number;
    totalCount: number;
    insertedCount: number;
    skippedCount: number;
    mergedCount: number;
  };
}

const SOURCE_LABELS: Record<ScrapeSource, string> = {
  skillsmp: "SkillsMP",
  clawhub: "ClawHub",
  tencent: "腾讯 SkillHub",
  skillhub_club: "SkillHub.club",
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: "⏳ 等待中",
  RUNNING: "🔄 运行中",
  COMPLETED: "✅ 已完成",
  FAILED: "❌ 失败",
};

export function ScrapeClient() {
  const [selectedSources, setSelectedSources] = useState<ScrapeSource[]>([]);
  const [mode, setMode] = useState<"full" | "incremental">("full");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/scrape/jobs");
      if (res.ok) {
        const data = await res.json();
        setJobs(data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();
  }, [fetchJobs]);

  // 轮询运行中的任务
  useEffect(() => {
    const hasRunning = jobs.some(
      (j) => j.status === "PENDING" || j.status === "RUNNING"
    );
    if (!hasRunning) return;

    const interval = setInterval(fetchJobs, 5000);
    return () => clearInterval(interval);
  }, [jobs, fetchJobs]);

  const toggleSource = (source: ScrapeSource) => {
    setSelectedSources((prev) =>
      prev.includes(source)
        ? prev.filter((s) => s !== source)
        : [...prev, source]
    );
  };

  const handleSubmit = async () => {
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

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <TerminalWindow title="scrape-manager">
        <div className="space-y-1">
          <p className="text-primary">$ scrape --manage</p>
          <p className="text-foreground/80">Skill 爬取管理</p>
        </div>
      </TerminalWindow>

      {/* 数据源选择 */}
      <section className="mt-8">
        <h2 className="font-mono text-sm text-muted-foreground mb-4">
          {"// ─── 选择数据源 ───────────────────────────────"}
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

        {/* 同步模式 */}
        <div className="mt-4 flex gap-3">
          <button
            onClick={() => setMode("full")}
            className={`rounded border px-3 py-1.5 font-mono text-xs transition-colors ${
              mode === "full"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:border-primary/50"
            }`}
          >
            全量爬取
          </button>
          <button
            onClick={() => setMode("incremental")}
            className={`rounded border px-3 py-1.5 font-mono text-xs transition-colors ${
              mode === "incremental"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:border-primary/50"
            }`}
          >
            增量同步
          </button>
        </div>

        <button
          onClick={handleSubmit}
          disabled={selectedSources.length === 0 || submitting}
          className="mt-4 flex items-center gap-2 rounded border border-primary px-4 py-2 font-mono text-sm text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          {submitting ? "提交中..." : mode === "incremental" ? "增量同步" : "全量爬取"}
        </button>
      </section>

      {/* 任务列表 */}
      <section className="mt-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-mono text-sm text-muted-foreground">
            {"// ─── 爬取任务 ─────────────────────────────────"}
          </h2>
          <button
            onClick={fetchJobs}
            disabled={loading}
            className="font-mono text-xs text-primary hover:underline flex items-center gap-1"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            刷新
          </button>
        </div>

        {jobs.length === 0 ? (
          <div className="rounded border border-border bg-card p-6 text-center">
            <p className="font-mono text-sm text-muted-foreground">
              暂无爬取任务
            </p>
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
  const isRunning = job.status === "RUNNING" || job.status === "PENDING";
  const stats = job.realtime || job;

  return (
    <div className="rounded border border-border bg-card overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-muted/30 transition-colors"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm">
              {STATUS_LABELS[job.status] || job.status}
            </span>
            {isRunning && (
              <Loader2 className="h-3 w-3 animate-spin text-primary" />
            )}
          </div>
          <p className="font-mono text-xs text-muted-foreground mt-1">
            {job.sources.map((s) => SOURCE_LABELS[s] || s).join(", ")}
          </p>
        </div>
        <div className="font-mono text-xs text-muted-foreground shrink-0 ml-4">
          {new Date(job.createdAt).toLocaleString("zh-CN")}
        </div>
      </button>

      {expanded && (
        <div className="px-4 pb-3 border-t border-border pt-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 font-mono text-xs">
            <div>
              <span className="text-muted-foreground">已处理</span>
              <div className="text-foreground mt-1">{stats.processedCount}</div>
            </div>
            <div>
              <span className="text-muted-foreground">新增</span>
              <div className="text-green-500 mt-1">{stats.insertedCount}</div>
            </div>
            <div>
              <span className="text-muted-foreground">跳过</span>
              <div className="text-yellow-500 mt-1">{stats.skippedCount}</div>
            </div>
            <div>
              <span className="text-muted-foreground">合并</span>
              <div className="text-blue-500 mt-1">{stats.mergedCount}</div>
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
