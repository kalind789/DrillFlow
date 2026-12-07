import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

type Props = {
  title: string
  onClose: () => void
  children: ReactNode
  className?: string // Extra styling, e.g. "sheet" fills the whole screen on phones.
}

// A pop-up window. It uses the browser's own <dialog>, which already handles the Escape key,
// keeps keyboard focus inside, and dims the page behind it.
function Modal({ title, onClose, children, className }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    ref.current?.showModal()
  }, [])

  return (
    <dialog
      ref={ref}
      className={className ? `modal ${className}` : 'modal'}
      onClose={onClose} // Escape key.
      onClick={(e) => e.target === ref.current && onClose()} // A click on the dimmed area outside.
    >
      <div className="modal-body">
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="ghost icon" onClick={onClose} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export default Modal
