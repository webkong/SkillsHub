"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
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
  const router = useRouter()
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
  const [showGroupModal, setShowGroupModal] = useState(false)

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
        setShowGroupModal(false)
        router.refresh()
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
    <>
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
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-mono text-sm font-medium">Skill 分组</h2>
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">分组用于发布 @group/skill 路径。</p>
          </div>
          <button
            onClick={() => {
              setGroupMsg(null)
              setShowGroupModal(true)
            }}
            className="rounded border border-primary bg-primary/10 px-3 py-1.5 font-mono text-xs text-primary hover:bg-primary/20 transition-colors"
          >
            新建分组
          </button>
        </div>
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
          {user.skillGroups.length === 0 && (
            <div className="rounded border border-border bg-background p-4 text-center">
              <p className="font-mono text-xs text-muted-foreground">暂无分组</p>
            </div>
          )}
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
    {showGroupModal && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm"
        onClick={() => setShowGroupModal(false)}
      >
        <div
          className="w-full max-w-md rounded border border-border bg-background shadow-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <h3 className="font-mono text-sm text-foreground">新建 Skill 分组</h3>
            <button
              onClick={() => setShowGroupModal(false)}
              className="font-mono text-xs text-muted-foreground hover:text-foreground"
            >
              关闭
            </button>
          </div>
          <div className="space-y-4 p-5">
            <div className="rounded border border-yellow-500/30 bg-yellow-500/10 p-3">
              <p className="font-mono text-xs text-yellow-300">
                分组一旦新建，路径不可修改，也不能删除。请确认名称和 @group 路径后再创建。
              </p>
            </div>
            <div>
              <label className="mb-1 block font-mono text-xs text-muted-foreground">分组名称</label>
              <input
                type="text"
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="分组名称"
                className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-xs text-muted-foreground">分组路径</label>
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
            </div>
            <div>
              <label className="mb-1 block font-mono text-xs text-muted-foreground">分组描述</label>
              <input
                type="text"
                value={groupDescription}
                onChange={(e) => setGroupDescription(e.target.value)}
                placeholder="可选"
                className="w-full rounded border border-border bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            {groupMsg && (
              <p className={`font-mono text-xs ${groupMsg.type === "success" ? "text-green-500" : "text-destructive"}`}>
                {groupMsg.text}
              </p>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
            <button
              onClick={() => setShowGroupModal(false)}
              className="rounded border border-border px-4 py-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              取消
            </button>
            <button
              onClick={handleCreateGroup}
              disabled={groupPending}
              className="rounded border border-primary bg-primary/10 px-4 py-2 font-mono text-xs text-primary hover:bg-primary/20 transition-colors disabled:opacity-50"
            >
              {groupPending ? "创建中..." : "确认新建"}
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  )
}
