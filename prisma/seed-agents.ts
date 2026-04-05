import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const agents = [
  { key: "claude", name: "Claude Code", skillDir: "~/.claude/skills/", icon: "/icons/claude.svg", color: "#6B4FBB", sortOrder: 1 },
  { key: "codex", name: "Codex CLI", skillDir: "~/.codex/skills/", icon: "/icons/codex.svg", color: "#10A37F", sortOrder: 2 },
  { key: "gemini", name: "Gemini CLI", skillDir: "~/.gemini/skills/", icon: "/icons/gemini.svg", color: "#4285F4", sortOrder: 3 },
  { key: "opencode", name: "OpenCode", skillDir: "~/.opencode/skills/", color: "#FF6600", sortOrder: 4 },
  { key: "openclaw", name: "OpenClaw", skillDir: "~/.openclaw/skills/", color: "#E53935", sortOrder: 5 },
  { key: "copilot", name: "GitHub Copilot", skillDir: "~/.copilot/skills/", icon: "/icons/copilot.svg", color: "#000000", sortOrder: 6 },
  { key: "cursor", name: "Cursor", skillDir: "~/.cursor/skills/", icon: "/icons/cursor.svg", color: "#00D1FF", sortOrder: 7 },
  { key: "windsurf", name: "Windsurf", skillDir: "~/.codeium/windsurf/skills/", color: "#09B6A2", sortOrder: 8 },
  { key: "cline", name: "Cline", skillDir: "~/.cline/skills/", color: "#E53935", sortOrder: 9 },
  { key: "roo", name: "Roo Code", skillDir: "~/.roo/skills/", color: "#E53935", sortOrder: 10 },
  { key: "kiro", name: "Kiro", skillDir: "~/.kiro/skills/", color: "#FF9900", sortOrder: 11 },
  { key: "junie", name: "Junie", skillDir: "~/.junie/skills/", color: "#6B4FBB", sortOrder: 12 },
  { key: "augment", name: "Augment Code", skillDir: "~/.augment/skills/", color: "#E53935", sortOrder: 13 },
  { key: "warp", name: "Warp", skillDir: "~/.warp/skills/", color: "#01A4FF", sortOrder: 14 },
  { key: "goose", name: "Goose", skillDir: "~/.config/goose/skills/", color: "#E53935", sortOrder: 15 },
];

async function main() {
  for (const agent of agents) {
    await prisma.agent.upsert({
      where: { key: agent.key },
      update: { name: agent.name, skillDir: agent.skillDir, icon: agent.icon || null, color: agent.color || null, sortOrder: agent.sortOrder },
      create: agent,
    });
  }
  console.log(`✅ ${agents.length} 个 Agent 已写入`);
}

main()
  .catch((e) => { console.error("❌", e); process.exit(1); })
  .finally(() => prisma.$disconnect());
