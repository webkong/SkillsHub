"use client"

import { useState, useTransition } from "react"
import { updateProfile, changePassword, createSkillGroup } from "@/lib/actions/profile"

interface ProfileClientProps {
  user: {
    id: string
    name: string | null
    email: string
    username: string | null
    usernameLocked: boolean
    skillGroups: { id: string; name: string; slug: string; description: string | null }[]
  }
}

export function ProfileClient({ user }: ProfileClientProps) {
  // Basic Info state
  const [name, setName] = useState(user.name ?? "")
  const [email, setEmail] = useState(user.email)
  const [username, setUsername] = useState(user.username ?? "")
  const [profileMsg, setProfileMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [profilePending, startProfileTransition] = useTransition()
  const [groupName, setGroupName] = useState("")
  const [groupSlug, setGroupSlug] = useState("")
  const [groupDescription, setGroupDescription] = useState("")
  const [groupMsg, setGroupMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [groupPending, startGroupTransition] = useTransition()

  // Password state
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [passwordMsg, setPasswordMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [passwordPending, startPasswordTransition] = useTransition()

  function handleProfileSave() {
    setProfileMsg(null)
    startProfileTransition(async () => {
      const result = await updateProfile({ name, email, username })
      if (result.success) {
        setProfileMsg({ type: "success", text: "保存成功" })
      } else {
        setProfileMsg({ type: "error", text: result.error ?? "保存失败" })
      }
    })
  }

  function handleCreateGroup() {
    setGroupMsg(null)
    startGroupTransition(async () => {
      const result = await createSkillGroup({ name: groupName, slug: groupSlug, description: groupDescription })
      if (result.success) {
        setGroupMsg({ type: "success", text: "分组已创建，刷新后可用于发布" })
        setGroupName("")
        setGroupSlug("")
        setGroupDescription("")
      } else {
        setGroupMsg({ type: "error", text: result.error ?? "创建失败" })
      }
    })
  }

  function handlePasswordChange() {
    setPasswordMsg(null)
    startPasswordTransition(async () => {
      const result = await changePassword({ currentPassword, newPassword, confirmPassword })
      if (result.success) {
        setPasswordMsg({ type: "success", text: "密码修改成功" })
        setCurrentPassword("")
        setNewPassword("")
        setConfirmPassword("")
      } else {
        setPasswordMsg({ type: "error", text: result.error ?? "修改失败" })
      }
    })
  }

  return (
    <div className="space-y-8 max-w-xl">
      {/* Basic Info Section */}
      <div className="rounded border border-border bg-card p-6">
        <h2 className="font-mono text-sm font-medium mb-4">基本信息</h2>
        <div className="space-y-4">
          <div>
            <label className="block font-mono text-xs text-muted-foreground mb-1">用户名</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label className="block font-mono text-xs text-muted-foreground mb-1">Skill 路径用户名</label>
            <div className="flex items-center rounded border border-border bg-background focus-within:ring-1 focus-within:ring-primary">
              <span className="px-3 font-mono text-sm text-muted-foreground">@</span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={user.usernameLocked}
                placeholder="your-name"
                className="min-w-0 flex-1 bg-transparent px-0 py-2 pr-3 font-mono text-sm focus:outline-none disabled:opacity-70"
              />
            </div>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
              发布前必须设置，用于 @username/skill。设置后不可修改。
            </p>
          </div>
          <div>
            <label className="block font-mono text-xs text-muted-foreground mb-1">邮箱</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          {profileMsg && (
            <p className={`font-mono text-xs ${profileMsg.type === "success" ? "text-green-500" : "text-destructive"}`}>
              {profileMsg.text}
            </p>
          )}
          <button
            onClick={handleProfileSave}
            disabled={profilePending}
            className="rounded bg-primary px-4 py-2 font-mono text-xs text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {profilePending ? "保存中..." : "保存"}
          </button>
        </div>
      </div>

      <div className="rounded border border-border bg-card p-6">
        <h2 className="font-mono text-sm font-medium mb-4">Skill 分组</h2>
        <div className="space-y-3">
          {user.skillGroups.length > 0 && (
            <div className="space-y-2">
              {user.skillGroups.map((group) => (
                <div key={group.id} className="rounded border border-border bg-background px-3 py-2">
                  <div className="font-mono text-sm text-primary">@{group.slug}</div>
                  <div className="font-mono text-xs text-foreground">{group.name}</div>
                  {group.description && (
                    <div className="font-mono text-xs text-muted-foreground">{group.description}</div>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="grid gap-3">
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="分组名称"
              className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <div className="flex items-center rounded border border-border bg-background focus-within:ring-1 focus-within:ring-primary">
              <span className="px-3 font-mono text-sm text-muted-foreground">@</span>
              <input
                type="text"
                value={groupSlug}
                onChange={(e) => setGroupSlug(e.target.value)}
                placeholder="group-name"
                className="min-w-0 flex-1 bg-transparent px-0 py-2 pr-3 font-mono text-sm focus:outline-none"
              />
            </div>
            <input
              type="text"
              value={groupDescription}
              onChange={(e) => setGroupDescription(e.target.value)}
              placeholder="分组描述（可选）"
              className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          {groupMsg && (
            <p className={`font-mono text-xs ${groupMsg.type === "success" ? "text-green-500" : "text-destructive"}`}>
              {groupMsg.text}
            </p>
          )}
          <button
            onClick={handleCreateGroup}
            disabled={groupPending}
            className="rounded bg-primary px-4 py-2 font-mono text-xs text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {groupPending ? "创建中..." : "新建分组"}
          </button>
        </div>
      </div>

      {/* Password Section */}
      <div className="rounded border border-border bg-card p-6">
        <h2 className="font-mono text-sm font-medium mb-4">修改密码</h2>
        <div className="space-y-4">
          <div>
            <label className="block font-mono text-xs text-muted-foreground mb-1">当前密码</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label className="block font-mono text-xs text-muted-foreground mb-1">新密码</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label className="block font-mono text-xs text-muted-foreground mb-1">确认新密码</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          {passwordMsg && (
            <p className={`font-mono text-xs ${passwordMsg.type === "success" ? "text-green-500" : "text-destructive"}`}>
              {passwordMsg.text}
            </p>
          )}
          <button
            onClick={handlePasswordChange}
            disabled={passwordPending}
            className="rounded bg-primary px-4 py-2 font-mono text-xs text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {passwordPending ? "修改中..." : "修改密码"}
          </button>
        </div>
      </div>
    </div>
  )
}
