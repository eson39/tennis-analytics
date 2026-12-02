import { useRef, useState } from 'react'
import { RiErrorWarningLine, RiFilmLine, RiUploadCloud2Line } from '@remixicon/react'
import { uploadMatch } from '../services/api'
import { cx } from '../lib/cx'
import { Button, Notice } from './ui'

interface VideoUploadProps {
  onUploaded: (matchId: string) => void
  disabled?: boolean
}

export function VideoUpload({ onUploaded, disabled = false }: VideoUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedFile || isUploading) {
      return
    }

    setIsUploading(true)
    setError(null)

    try {
      const result = await uploadMatch(selectedFile)
      setSelectedFile(null)
      if (inputRef.current) {
        inputRef.current.value = ''
      }
      onUploaded(result.match_id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setIsUploading(false)
    }
  }

  const locked = disabled || isUploading

  return (
    // Card radius 16px = dropzone radius 8px + 8px padding (concentric).
    <form onSubmit={handleSubmit} className="surface flex flex-col gap-2 rounded-2xl p-2">
      <label
        onDragOver={(event) => {
          event.preventDefault()
          if (!locked) setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setIsDragging(false)
          if (locked) return
          const file = event.dataTransfer.files?.[0]
          if (file) {
            setSelectedFile(file)
            setError(null)
          }
        }}
        className={cx(
          'flex cursor-pointer items-center gap-3 rounded-lg border border-dashed px-3 py-3.5 transition-[background-color,border-color] duration-150 ease-out',
          'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-500',
          isDragging
            ? 'border-accent-400 bg-accent-50'
            : 'border-neutral-300 bg-neutral-100 hover:border-neutral-400 hover:bg-neutral-200/60',
          locked && 'cursor-not-allowed opacity-60',
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-neutral-300 text-neutral-500">
          {selectedFile ? (
            <RiFilmLine className="size-5" aria-hidden />
          ) : (
            <RiUploadCloud2Line className="size-5" aria-hidden />
          )}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body font-medium text-text-primary">
            {selectedFile ? selectedFile.name : 'Upload a match video'}
          </span>
          <span className="text-caption font-normal text-text-secondary">
            {selectedFile
              ? `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB`
              : 'Drop a file or browse · MP4, MOV, WebM'}
          </span>
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/avi,.mp4,.mov,.webm,.mkv,.avi"
          className="sr-only"
          disabled={locked}
          onChange={(event) => {
            const file = event.target.files?.[0] ?? null
            setSelectedFile(file)
            setError(null)
          }}
        />
      </label>

      {error ? (
        <Notice tone="error" icon={RiErrorWarningLine}>
          {error}
        </Notice>
      ) : null}

      {selectedFile ? (
        <Button type="submit" variant="primary" disabled={locked} className="w-full">
          {isUploading ? 'Uploading…' : 'Analyze video'}
        </Button>
      ) : null}
    </form>
  )
}
