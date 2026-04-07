"use client"

import { useState, useTransition } from "react"
import { updateProfile, changePassword } from "@/lib/actions/profile"

interface ProfileClientProps {
  user: {
    id: string
    name: string | null
    email: string
  }
}

export function ProfileClient({ user }: ProfileClientProps) {
  // Basic Info state
  const [name, setName] = useState(user.name ?? "")
  const [email, setEmail] = useState(user.email)
  const [profileMsg, setProfileMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [profilePending, startProfileTransition] = useTransition()

  // Password state
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [passwordMsg, setPasswordMsg] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [passwordPending, startPasswordTransition] = useTransition()

  function handleProfileSave() {
    setProfileMsg(null)
    startProfileTransition(async () => {
      const result = await updateProfile({ name, email })
      if (result.success) {
        setProfileMsg({ type: "success", text: "保存成功" })
      } else {
        setProfileMsg({ type: "error", text: result.error ?? "保存失败" })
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
