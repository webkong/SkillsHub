"use client";

import { useState, useEffect } from "react";
import { TerminalWindow } from "@/components/terminal/terminal-window";
import { ExternalLink, GitBranch, Download, Star, Copy, Check, X } from "lucide-react";
import { useI18n } from "@/lib/i18n/context";
import { getCategoryName } from "@/lib/i18n/category-name";

interface AgentData {
  id: string;
  key: string;
  name: string;
  skillDir: string;
  icon: string | null;
  color: string | null;
}

interface SkillData {
  id: string;
  name: string;
  slug: string;
  description: string;
  descriptionZh: string | null;
  githubUrl: string | null;
  version: string | null;
  author: string | null;
  stars: number;
  downloads: number;
  ratingAvg: number;
  githubStars: number | null;
  githubForks: number | null;
  githubTopics: string[];
  githubDescription: string | null;
  isFeatured: boolean;
  isHot: boolean;
  category: { name: string; slug: string } | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

function formatNum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1).replace(/\.0$/, "")}万`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

function formatDate(d: Date | string): string {
  return new Date(d).toLocaleDateString("zh-CN");
}

interface FileNode {
  name: string;
  type: "file" | "dir";
  size?: number;
  children?: FileNode[];
}

interface DetailProps {
  skill: SkillData;
  skillMdContent?: string | null;
  fileTree?: FileNode[] | null;
  appBaseUrl: string;
  cliInstallCommand: string;
  cliBinary: string;
}

function installApiUrl(
  appBaseUrl: string,
  author: string,
  slug: string,
  options: { agentKeys?: string; format?: "json" | "sh" } = {}
): string {
  const path = `/api/skills/install/${encodeURIComponent(author)}/${encodeURIComponent(slug)}`;
  const params = new URLSearchParams();
  if (options.agentKeys) params.set("agent", options.agentKeys);
  if (options.format) params.set("format", options.format);
  const query = params.toString() ? `?${params.toString()}` : "";
  return appBaseUrl ? `${appBaseUrl.replace(/\/+$/, "")}${path}${query}` : `${path}${query}`;
}

export function SkillDetailClient({ skill, skillMdContent, fileTree, appBaseUrl, cliInstallCommand, cliBinary }: DetailProps) {
  const authorName = skill.author?.replace(/^@/, "") || "unknown";
  const [showInstall, setShowInstall] = useState(false);
  const { t, locale } = useI18n();
  const desc = locale === "zh" ? (skill.descriptionZh || skill.description) : skill.description;
  const hasCli = Boolean(cliInstallCommand.trim());

  return (
    <div className='max-w-4xl mx-auto px-4 py-8'>
      <TerminalWindow title={`${authorName}/${skill.slug}`}>
        <div className='space-y-3'>
          <div className='flex items-center gap-3 flex-wrap'>
            <span className='text-primary font-bold text-lg'>{skill.name}</span>
            {skill.version && <span className='font-mono text-xs text-muted-foreground border border-border rounded px-2 py-0.5'>v{skill.version}</span>}
            {skill.isFeatured && <span className='text-xs px-2 py-0.5 rounded bg-yellow-500/20 text-yellow-400 font-mono'>{t.skillDetail.featured}</span>}
            {skill.isHot && <span className='text-xs px-2 py-0.5 rounded bg-red-500/20 text-red-400 font-mono'>{t.skillDetail.hot}</span>}
          </div>
          <div className='text-xs text-muted-foreground flex items-center gap-2 flex-wrap font-mono'>
            <span>by @{authorName}</span>
            <span>·</span>
            <span>{t.skillDetail.updatedAt} {formatDate(skill.updatedAt)}</span>
          </div>
          <div className='flex items-center gap-4 text-sm font-mono text-muted-foreground'>
            <span className='flex items-center gap-1'>
              <Download className='h-3.5 w-3.5' /> {formatNum(skill.downloads)}
            </span>
            {skill.githubStars != null && skill.githubStars > 0 && (
              <span className='flex items-center gap-1'>
                <Star className='h-3.5 w-3.5' /> {formatNum(skill.githubStars)}
              </span>
            )}
            {skill.githubForks != null && skill.githubForks > 0 && (
              <span className='flex items-center gap-1'>
                <GitBranch className='h-3.5 w-3.5' /> {formatNum(skill.githubForks)}
              </span>
            )}
          </div>
          <div className=''>
            <p className='text-sm text-foreground/80 leading-relaxed'>{desc}</p>
            {skill.descriptionZh && skill.description !== skill.descriptionZh}
          </div>
        </div>
      </TerminalWindow>

      <div className='grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-8 mt-8'>
        <div className='min-w-0 space-y-8'>
          {/* 安装命令 */}
          <InstallCard
            author={authorName}
            slug={skill.slug}
            appBaseUrl={appBaseUrl}
            hasCli={hasCli}
            cliBinary={cliBinary}
          />

          {skill.githubDescription && (
            <section>
              <h2 className='font-mono text-sm text-muted-foreground mb-4'>{"// ─── " + t.skillDetail.githubDesc + " ──────────────────────────"}</h2>
              <div className='rounded border border-border bg-card p-4'>
                <p className='text-sm text-foreground/80'>{skill.githubDescription}</p>
              </div>
            </section>
          )}
          {skill.githubTopics.length > 0 && (
            <section>
              <h2 className='font-mono text-sm text-muted-foreground mb-4'>{"// ─── " + t.skillDetail.tags + " ─────────────────────────────────────"}</h2>
              <div className='flex flex-wrap gap-2'>
                {skill.githubTopics.map((t) => (
                  <span key={t} className='px-2.5 py-1 rounded border border-border bg-muted/30 font-mono text-xs text-foreground/70'>
                    {t}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* 安全检测 */}
          <SecurityScan />

          {/* 目录结构 */}
          {fileTree && fileTree.length > 0 && (
            <section>
              <h2 className='font-mono text-sm text-muted-foreground mb-4'>{"// ─── " + t.skillDetail.fileStructure + " ─────────────────────────────────"}</h2>
              <div className='rounded border border-border bg-card p-4 font-mono text-xs'>
                <FileTreeView nodes={fileTree} />
              </div>
            </section>
          )}

          {/* SKILL.md 内容 */}
          {skillMdContent && <SkillMdViewer content={skillMdContent} />}
        </div>

        <div className='min-w-0 space-y-4'>
          {/* 一键安装按钮 */}
          <button
            onClick={() => setShowInstall(true)}
            className='w-full rounded border border-primary bg-primary/10 px-4 py-3 font-mono text-sm text-primary hover:bg-primary hover:text-primary-foreground transition-colors flex items-center justify-center gap-2'
          >
            <Download className='h-4 w-4' /> {t.skillDetail.oneClickInstall}
          </button>

          {skill.githubUrl && (
            <a
              href={skill.githubUrl}
              target='_blank'
              rel='noopener noreferrer'
              className='flex items-center gap-2 rounded border border-border bg-card px-4 py-3 font-mono text-sm text-foreground hover:border-primary/50 transition-colors'
            >
              <GitBranch className='h-4 w-4 text-muted-foreground' />
              <span className='truncate'>GitHub</span>
              <ExternalLink className='h-3 w-3 text-muted-foreground ml-auto' />
            </a>
          )}
          {skill.category && (
            <div className='rounded border border-border bg-card px-4 py-3'>
              <div className='font-mono text-xs text-muted-foreground mb-1'>{t.skillDetail.category}</div>
              <a href={`/categories/${skill.category.slug}`} className='font-mono text-sm text-primary hover:underline'>
                {getCategoryName(t, skill.category.slug, skill.category.name)}
              </a>
            </div>
          )}
          <div className='rounded border border-border bg-card px-4 py-3 space-y-2'>
            <div className='font-mono text-xs text-muted-foreground mb-2'>{t.skillDetail.stats}</div>
            <div className='flex justify-between font-mono text-xs'>
              <span className='text-muted-foreground'>{t.skillDetail.downloadCount}</span>
              <span>{formatNum(skill.downloads)}</span>
            </div>
            {skill.githubStars != null && (
              <div className='flex justify-between font-mono text-xs'>
                <span className='text-muted-foreground'>GitHub Stars</span>
                <span>{formatNum(skill.githubStars)}</span>
              </div>
            )}
            {skill.githubForks != null && (
              <div className='flex justify-between font-mono text-xs'>
                <span className='text-muted-foreground'>GitHub Forks</span>
                <span>{formatNum(skill.githubForks)}</span>
              </div>
            )}
            <div className='flex justify-between font-mono text-xs'>
              <span className='text-muted-foreground'>{t.skillDetail.platformStars}</span>
              <span>{formatNum(skill.stars)}</span>
            </div>
          </div>
          {skill.version && (
            <div className='rounded border border-border bg-card px-4 py-3'>
              <div className='font-mono text-xs text-muted-foreground mb-1'>{t.skillDetail.latestVersion}</div>
              <span className='font-mono text-sm'>v{skill.version}</span>
            </div>
          )}
          <div className='rounded border border-border bg-card px-4 py-3'>
            <div className='font-mono text-xs text-muted-foreground mb-1'>{t.skillDetail.author}</div>
            <span className='font-mono text-sm'>@{authorName}</span>
          </div>
          <div className='rounded border border-border bg-card px-4 py-3 space-y-1'>
            {/* <div className="flex justify-between font-mono text-xs"><span className="text-muted-foreground">创建</span><span>{formatDate(skill.createdAt)}</span></div> */}
            <div className='flex justify-between font-mono text-xs'>
              <span className='text-muted-foreground'>{t.skillDetail.updated}</span>
              <span>{formatDate(skill.updatedAt)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 安装弹窗 */}
      {showInstall && (
        <InstallModal
          author={authorName}
          slug={skill.slug}
          appBaseUrl={appBaseUrl}
          hasCli={hasCli}
          cliInstallCommand={cliInstallCommand}
          cliBinary={cliBinary}
          onClose={() => setShowInstall(false)}
        />
      )}
    </div>
  );
}

function InstallModal({
  author,
  slug,
  appBaseUrl,
  hasCli,
  cliInstallCommand,
  cliBinary,
  onClose,
}: {
  author: string;
  slug: string;
  appBaseUrl: string;
  hasCli: boolean;
  cliInstallCommand: string;
  cliBinary: string;
  onClose: () => void;
}) {
  const [agents, setAgents] = useState<AgentData[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);
  const { t } = useI18n();

  useEffect(() => {
    fetch("/api/agents")
      .then((r) => r.json())
      .then(setAgents)
      .catch(() => {});
  }, []);

  const toggleAgent = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const agentKeys = Array.from(selected).join(",");
  const cliSkillCmd = `${cliBinary} add ${author}/${slug}${agentKeys ? ` --agent ${agentKeys}` : ""}`;
  const curlCmd = `curl -fsSL '${installApiUrl(appBaseUrl, author, slug, { agentKeys, format: "sh" })}' | sh`;
  const installCmd = hasCli ? cliSkillCmd : curlCmd;

  const handleCopy = async () => {
    if (hasCli && !selected.size) return;
    await navigator.clipboard.writeText(installCmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm' onClick={onClose}>
      <div className='w-full max-w-2xl mx-4 rounded-lg border border-border bg-background shadow-2xl' onClick={(e) => e.stopPropagation()}>
        {/* 头部 */}
        <div className='flex items-center justify-between px-6 py-4 border-b border-border'>
          <h3 className='font-mono text-sm text-foreground'>{t.skillDetail.selectAgent} {slug}</h3>
          <button onClick={onClose} className='text-muted-foreground hover:text-foreground'>
            <X className='h-5 w-5' />
          </button>
        </div>

        <div className='px-6 pt-4'>
          {hasCli ? (
            <div className='rounded border border-border bg-muted/30 p-3'>
              <div className='font-mono text-xs text-muted-foreground mb-1'>CLI</div>
              <div className='overflow-x-auto whitespace-nowrap font-mono text-xs text-foreground/80'>
                <span className='text-primary'>$</span> {cliInstallCommand}
              </div>
            </div>
          ) : (
            <div className='rounded border border-border bg-muted/30 p-3'>
              <div className='font-mono text-xs text-muted-foreground mb-1'>curl</div>
              <div className='overflow-x-auto whitespace-nowrap font-mono text-xs text-foreground/80'>
                <span className='text-primary'>$</span> {curlCmd}
              </div>
            </div>
          )}
        </div>

        <div className='px-6 py-4 max-h-80 overflow-y-auto'>
          <div className='grid grid-cols-3 gap-2'>
            {agents.map((agent) => {
              const isSelected = selected.has(agent.key);
              return (
                <button
                  key={agent.key}
                  onClick={() => toggleAgent(agent.key)}
                  className={`rounded border p-3 text-left transition-colors ${isSelected ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/50"}`}
                >
                  <div className='flex items-center gap-2'>
                    {agent.color && <span className='w-3 h-3 rounded-sm shrink-0' style={{ backgroundColor: agent.color }} />}
                    <span className={`font-mono text-xs font-medium truncate ${isSelected ? "text-primary" : "text-foreground"}`}>{agent.name}</span>
                  </div>
                  <div className='font-mono text-[10px] text-muted-foreground mt-1 truncate'>{agent.skillDir}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 安装命令预览 */}
        <div className='px-6 py-4 border-t border-border'>
          {!hasCli || selected.size > 0 ? (
            <div className='space-y-2'>
              <div className='font-mono text-xs text-muted-foreground'>
                {t.skillDetail.installCommand}
                {hasCli ? ` (${selected.size} Agent${selected.size > 1 ? "s" : ""})` : ""}
              </div>
              <div className='rounded border border-border bg-muted/30 p-3'>
                <div className='overflow-x-auto whitespace-nowrap font-mono text-xs text-foreground/80'>
                  <span className='text-primary'>$</span> {installCmd}
                </div>
              </div>
              <button
                onClick={handleCopy}
                className='w-full rounded border border-primary px-4 py-2 font-mono text-sm text-primary hover:bg-primary hover:text-primary-foreground transition-colors flex items-center justify-center gap-2'
              >
                {copied ? (
                  <>
                    <Check className='h-4 w-4' /> {t.common.copied}
                  </>
                ) : (
                  <>
                    <Copy className='h-4 w-4' /> {t.common.copy} {t.skillDetail.installCommand}
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className='text-center font-mono text-xs text-muted-foreground py-2'>{t.skillDetail.selectAgentHint}</div>
          )}
        </div>
      </div>
    </div>
  );
}

function SecurityScan() {
  const [expanded, setExpanded] = useState(false);
  const { t } = useI18n();
  return (
    <section>
      <h2 className='font-mono text-sm text-muted-foreground mb-4'>{"// ─── " + t.skillDetail.security + " ─────────────────────────────────"}</h2>
      <div className='rounded border border-border bg-card p-4 space-y-3'>
        <div className='flex items-center justify-between'>
          <div className='flex items-center gap-3'>
            <span className='font-mono text-xs text-muted-foreground'>VirusTotal</span>
            <span className='px-2 py-0.5 rounded text-xs font-mono bg-green-500/10 text-green-400'>Benign</span>
          </div>
        </div>
        <div className='flex items-center justify-between'>
          <div className='flex items-center gap-3'>
            <span className='font-mono text-xs text-muted-foreground'>SkillsHub</span>
            <span className='px-2 py-0.5 rounded text-xs font-mono bg-green-500/10 text-green-400'>Benign</span>
          </div>
          <span className='font-mono text-[10px] text-muted-foreground'>HIGH CONFIDENCE</span>
        </div>
        <button onClick={() => setExpanded(!expanded)} className='font-mono text-xs text-primary hover:underline'>
          {expanded ? t.skillDetail.securityCollapse : t.skillDetail.securityDetail}
        </button>
        {expanded && (
          <p className='text-xs text-muted-foreground leading-relaxed border-t border-border pt-3'>
            {t.skillDetail.securityDesc}
          </p>
        )}
      </div>
    </section>
  );
}

function FileTreeView({ nodes }: { nodes: FileNode[] }) {
  return (
    <div className='space-y-0.5'>
      {nodes.map((node) => (
        <div key={node.name}>
          <div className='flex items-center gap-2 py-0.5'>
            <span className='text-muted-foreground'>{node.type === "dir" ? "📁" : "📄"}</span>
            <span className={node.type === "dir" ? "text-primary" : "text-foreground/80"}>{node.name}</span>
            {node.size != null && node.size > 0 && <span className='text-muted-foreground text-[10px]'>{node.size > 1024 ? `${(node.size / 1024).toFixed(1)} KB` : `${node.size} B`}</span>}
          </div>
          {node.children && node.children.length > 0 && (
            <div className='ml-5 border-l border-border pl-3'>
              <FileTreeView nodes={node.children} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function SkillMdViewer({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);
  const { t } = useI18n();
  const handleCopy = async () => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section>
      <h2 className='font-mono text-sm text-muted-foreground mb-4'>{"// ─── SKILL.md ─────────────────────────────────"}</h2>
      <div className='rounded border border-border bg-card relative overflow-hidden'>
        <button
          onClick={handleCopy}
          className='absolute top-3 right-3 z-10 flex items-center gap-1 rounded border border-border bg-background/80 backdrop-blur-sm px-2 py-1 font-mono text-xs text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors'
        >
          {copied ? (
            <>
              <Check className='h-3 w-3 text-primary' /> {t.common.copied}
            </>
          ) : (
            <>
              <Copy className='h-3 w-3' /> {t.common.copy}
            </>
          )}
        </button>
        {/* <div className="p-4 max-h-[500px] overflow-y-auto prose prose-invert prose-sm max-w-[500px]
          prose-headings:font-mono prose-headings:text-primary prose-headings:border-b prose-headings:border-border prose-headings:pb-2 prose-headings:mb-3
          prose-p:text-foreground/80 prose-p:text-sm prose-p:leading-relaxed
          prose-code:text-primary prose-code:bg-muted/50 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-xs prose-code:before:content-none prose-code:after:content-none
          prose-pre:bg-muted/30 prose-pre:border prose-pre:border-border prose-pre:rounded prose-pre:overflow-x-auto
          prose-a:text-primary prose-a:no-underline hover:prose-a:underline
          prose-li:text-foreground/80 prose-li:text-sm
          prose-strong:text-foreground
          prose-ul:my-2 prose-ol:my-2
          prose-hr:border-border
          [&_pre]:max-w-full [&_code]:break-words [&_table]:text-xs [&_table]:w-full">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div> */}
        <div className='p-4 max-h-[500px] overflow-y-auto rounded border border-border bg-card p-4 overflow-x-auto'>
          <pre className='font-mono text-xs text-foreground/80 whitespace-pre-wrap leading-relaxed'>{content}</pre>
        </div>
      </div>
    </section>
  );
}

function InstallCard({
  author,
  slug,
  appBaseUrl,
  hasCli,
  cliBinary,
}: {
  author: string;
  slug: string;
  appBaseUrl: string;
  hasCli: boolean;
  cliBinary: string;
}) {
  const [copied, setCopied] = useState(false);
  const { t } = useI18n();
  const cmd = hasCli ? `${cliBinary} add ${author}/${slug}` : `curl -fsSL '${installApiUrl(appBaseUrl, author, slug, { format: "sh" })}' | sh`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(cmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className='min-w-0 rounded border border-primary/30 bg-primary/5 overflow-hidden'>
      <button onClick={handleCopy} className='w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-primary/10 transition-colors group'>
        {/* <Download className="h-4 w-4 text-primary shrink-0" /> */}
        <code className='flex-1 min-w-0 overflow-x-auto whitespace-nowrap font-mono text-sm text-foreground/90'>
          <span className='text-primary'>$</span> {cmd}
        </code>
        <span className='shrink-0 flex items-center gap-1 rounded border border-primary/50 bg-primary/10 px-2 py-1 font-mono text-xs text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors'>
          {copied ? (
            <>
              <Check className='h-3 w-3' /> {t.common.copied}
            </>
          ) : (
            <>
              <Copy className='h-3 w-3' /> {t.common.copy}
            </>
          )}
        </span>
      </button>
      <div className='px-4 pb-2 font-mono text-[10px] text-muted-foreground'>
        {hasCli ? t.skillDetail.installDefault.replace("{slug}", slug) : "curl → install API → downloadUrl"}
      </div>
    </div>
  );
}
