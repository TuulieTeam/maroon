import { useRef, useState } from 'react'
import './ShareCard.css'

interface ShareCardProps {
  /** The pre-rendered, copy-pasteable result block (from buildShareCard). */
  text: string
  label?: string
}

/** Shows the series result as a copy-pasteable block with a one-tap copy button. */
export function ShareCard({ text, label = 'Share the result' }: ShareCardProps) {
  const [copied, setCopied] = useState(false)
  const areaRef = useRef<HTMLTextAreaElement>(null)

  const copy = async () => {
    let ok = false
    try {
      await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      // Fallback for insecure contexts / older browsers: select the hidden textarea and exec copy.
      const area = areaRef.current
      if (area) {
        area.focus()
        area.select()
        ok = document.execCommand('copy')
      }
    }
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    }
  }

  // Phones have a share sheet, and that's where the group chat lives. If it's closed, nothing was sent.
  const send = () => void navigator.share({ text }).catch(() => undefined)

  return (
    <div className="share-card">
      <div className="share-card-label">{label}</div>
      <pre className="share-card-text">{text}</pre>
      <div className="share-card-buttons">
        {'share' in navigator && (
          <button className="btn-primary" onClick={send}>
            Send it
          </button>
        )}
        <button className="btn-ghost share-card-copy" onClick={copy}>
          {copied ? 'Copied ✓' : 'Copy it'}
        </button>
      </div>
      <textarea ref={areaRef} className="share-card-fallback" readOnly value={text} aria-hidden tabIndex={-1} />
    </div>
  )
}
