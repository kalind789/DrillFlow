import { Check } from 'lucide-react'

export type SaveStatus = 'saved' | 'saving' | 'invalid' | 'error'

// Quiet text in the plan page's header: whether the drill list has been saved.
function SaveStatusText({ status }: { status: SaveStatus }) {
  const text = { saved: 'Saved', saving: 'Saving…', invalid: 'Fix minutes to save', error: 'Not saved' }[status]
  return (
    <span className={`save-status ${status}`} role="status">
      {status === 'saved' && <Check />}
      {text}
    </span>
  )
}

export default SaveStatusText
