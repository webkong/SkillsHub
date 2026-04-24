"use client"

import { useState, useRef, useCallback } from "react"

interface ZipUploadProps {
  skillId: string
  versionId: string
  currentPackageUrl?: string | null
  onUploadComplete: (url: string) => void
}

const MAX_SIZE = 50 * 1024 * 1024 // 50MB

function validateFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith(".zip")) return "仅支持 .zip 格式"
  if (file.size <= 0) return "文件不能为空"
  if (file.size > MAX_SIZE) return "文件大小不能超过 50MB"
  return null
}

export function ZipUpload({ skillId, versionId, currentPackageUrl, onUploadComplete }: ZipUploadProps) {
  const [dragOver, setDragOver] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(currentPackageUrl ?? null)
  const inputRef = useRef<HTMLInputElement>(null)

  const upload = useCallback((file: File) => {
    const validationError = validateFile(file)
    if (validationError) {
      setError(validationError)
      return
    }

    setError(null)
    setUploading(true)
    setProgress(0)

    const formData = new FormData()
    formData.append("file", file)
    formData.append("skillId", skillId)
    formData.append("versionId", versionId)

    const xhr = new XMLHttpRequest()
    xhr.open("POST", "/api/upload")

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        setProgress(Math.round((e.loaded / e.total) * 100))
      }
    }

    xhr.onload = () => {
      setUploading(false)
      if (xhr.status === 200) {
        const data = JSON.parse(xhr.responseText)
        setUploadedUrl(data.url)
        onUploadComplete(data.url)
      } else {
        try {
          const data = JSON.parse(xhr.responseText) as {
            error?: string
            validationErrors?: { field: string; message: string }[]
          }
          const details = data.validationErrors
            ?.slice(0, 3)
            .map((err) => `[${err.field}] ${err.message}`)
            .join("；")
          setError(details ? `${data.error || "上传失败"}：${details}` : data.error || "上传失败")
        } catch {
          setError("上传失败")
        }
      }
    }

    xhr.onerror = () => {
      setUploading(false)
      setError("网络错误，请重试")
    }

    xhr.send(formData)
  }, [skillId, versionId, onUploadComplete])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) upload(file)
  }, [upload])

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) upload(file)
    e.target.value = ""
  }, [upload])

  return (
    <div className="mt-3">
      <label className="font-mono text-xs text-muted-foreground block mb-1.5">
        📦 Zip 资源包（可选）
      </label>

      {uploadedUrl && !uploading && (
        <div className="flex items-center gap-2 mb-2 rounded border border-primary/30 bg-primary/5 px-3 py-1.5">
          <span className="font-mono text-xs text-primary truncate">✓ {uploadedUrl}</span>
        </div>
      )}

      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragOver
            ? "border-primary bg-primary/5"
            : "border-border hover:border-muted-foreground"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".zip"
          onChange={handleFileSelect}
          className="hidden"
        />
        {uploading ? (
          <div className="space-y-2">
            <p className="font-mono text-sm text-muted-foreground">上传中... {progress}%</p>
            <div className="mx-auto h-1.5 w-48 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <p className="font-mono text-xs text-muted-foreground">
            拖拽 .zip 文件到此处，或点击选择文件（≤50MB）
          </p>
        )}
      </div>

      {error && (
        <div className="mt-2 flex items-center justify-between rounded border border-destructive/50 bg-destructive/5 px-3 py-1.5">
          <span className="font-mono text-xs text-destructive">{error}</span>
          <button
            onClick={() => { setError(null); inputRef.current?.click() }}
            className="font-mono text-xs text-primary hover:underline ml-3 shrink-0"
          >
            重试
          </button>
        </div>
      )}
    </div>
  )
}
