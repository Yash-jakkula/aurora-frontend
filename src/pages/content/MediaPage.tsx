import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, Image, RefreshCw, Trash2, Upload } from 'lucide-react'
import { contentApi } from '../../api/aurora'
import { errorMessage } from '../../api/client'
import type { MediaResponse } from '../../api/types'
import { useAuth } from '../../auth/AuthContext'
import { useToast } from '../../context/ToastContext'
import { ConfirmDialog } from '../../components/Modal'
import {
  Badge,
  Button,
  Card,
  CheckboxField,
  EmptyState,
  ErrorBanner,
  InlineCode,
  PageHeader,
  Spinner,
} from '../../components/ui'
import { formatBytes, formatDateTime } from '../../lib/format'

function MediaThumb({ media }: { media: MediaResponse }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let objectUrl: string | null = null
    let cancelled = false
    if (!media.contentType.startsWith('image/')) return
    contentApi
      .mediaContent(media.id)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [media.id, media.contentType])

  if (media.contentType.startsWith('image/') && url && !failed) {
    return <img src={url} alt={media.fileName} className="media-thumb-image" />
  }
  return (
    <div className="media-thumb-fallback">
      <Image size={26} aria-hidden="true" />
      <span className="small">{media.contentType}</span>
    </div>
  )
}

export function MediaPage() {
  const auth = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const canManage = auth.can('manage_content')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [isPrivate, setIsPrivate] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<MediaResponse | null>(null)

  const query = useQuery({
    queryKey: ['content', 'media'],
    queryFn: () => contentApi.media(),
    enabled: canManage,
    retry: false,
  })

  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!file) throw new Error('Choose a file to upload.')
      return contentApi.uploadMedia(file, isPrivate)
    },
    onSuccess: (media) => {
      toast.success('Media uploaded', `${media.fileName} (${formatBytes(media.size)})`)
      setFile(null)
      setUploadError(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      queryClient.invalidateQueries({ queryKey: ['content', 'media'] })
    },
    onError: (error) => setUploadError(errorMessage(error)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => contentApi.deleteMedia(id),
    onSuccess: () => {
      toast.success('Media deleted', 'Stored bytes and metadata were removed.')
      setDeleting(null)
      queryClient.invalidateQueries({ queryKey: ['content', 'media'] })
    },
    onError: (error) => {
      toast.error('Could not delete media', errorMessage(error))
      setDeleting(null)
    },
  })

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copied`)
    } catch {
      toast.error('Clipboard unavailable', 'Select and copy the value manually.')
    }
  }

  if (!canManage) {
    return (
      <div className="page-stack">
        <PageHeader title="Media" subtitle="Images and documents for sites and content." />
        <EmptyState
          icon={<Image size={24} />}
          title="Media library requires manage_content"
          description="Ask an Owner or Admin if you need to upload or manage media for your organisation."
        />
      </div>
    )
  }

  const media = query.data ?? []

  return (
    <div className="page-stack">
      <PageHeader
        title="Media"
        subtitle="Upload images and documents to tenant media storage. Private media reads are permission-checked."
        actions={
          <Button variant="outline" icon={<RefreshCw size={15} />} onClick={() => query.refetch()}>
            Refresh
          </Button>
        }
      />

      <Card title="Upload media" subtitle="Files are stored in tenant media storage and served through the content files endpoint.">
        <form
          className="media-upload-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (!file) {
              setUploadError('Choose a file to upload.')
              return
            }
            setUploadError(null)
            uploadMutation.mutate()
          }}
        >
          <div className="row-gap">
            <Button variant="outline" icon={<Upload size={15} />} onClick={() => fileInputRef.current?.click()}>
              Choose file
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              className="visually-hidden"
              aria-label="Media file"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null)
                setUploadError(null)
              }}
            />
            <span className="muted small">
              {file ? `${file.name} · ${formatBytes(file.size)} · ${file.type || 'application/octet-stream'}` : 'No file selected'}
            </span>
          </div>
          <div className="row-gap">
            <CheckboxField
              label="Private (requires manage_content to read)"
              checked={isPrivate}
              onChange={setIsPrivate}
            />
            <Button type="submit" loading={uploadMutation.isPending} disabled={!file}>
              Upload
            </Button>
          </div>
          {uploadError ? <p className="field-error">{uploadError}</p> : null}
        </form>
      </Card>

      {query.isLoading ? <Spinner label="Loading media…" /> : null}
      {query.isError ? <ErrorBanner error={query.error} onRetry={() => query.refetch()} /> : null}

      {query.isSuccess && media.length === 0 ? (
        <EmptyState
          icon={<Image size={24} />}
          title="No media yet"
          description="Upload images or documents for use on sites and content pages."
        />
      ) : null}

      {media.length > 0 ? (
        <div className="media-grid">
          {media.map((item) => (
            <article key={item.id} className="media-card">
              <div className="media-thumb">
                <MediaThumb media={item} />
              </div>
              <div className="media-card-body">
                <div className="media-card-head">
                  <strong className="media-card-title">{item.fileName}</strong>
                  <Badge tone={item.isPrivate ? 'warning' : 'success'}>{item.isPrivate ? 'Private' : 'Public'}</Badge>
                </div>
                <p className="muted small">
                  {item.contentType} · {formatBytes(item.size)} · {formatDateTime(item.createdAt)}
                </p>
                <p className="muted small">
                  <InlineCode>{item.objectBucket}</InlineCode> / <InlineCode>{item.objectKey}</InlineCode>
                </p>
                <div className="row-gap">
                  <Button variant="outline" size="sm" icon={<Copy size={13} />} onClick={() => copy(item.url, 'Media URL')}>
                    Copy URL
                  </Button>
                  <a href={item.url} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                    Open raw
                  </a>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 size={14} />}
                    className="btn-danger-text"
                    onClick={() => setDeleting(item)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete media?"
        message={deleting ? `“${deleting.fileName}” and its stored bytes will be permanently deleted.` : ''}
        confirmLabel="Delete media"
        busy={deleteMutation.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) deleteMutation.mutate(deleting.id)
        }}
      />
    </div>
  )
}
