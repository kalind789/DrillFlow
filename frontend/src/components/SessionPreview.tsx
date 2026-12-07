import { FileDown } from 'lucide-react'
import { useState } from 'react'
import type { Plan } from '../api'
import Modal from './Modal'
import PrintSheet from './PrintSheet'

type Props = { plan: Plan; onExport: () => void; onClose: () => void }

// The session sheet on screen, to read at the field or screenshot. "Summary" is short enough to fit
// one screenshot for a typical session; "Full" is what the PDF contains.
function SessionPreview({ plan, onExport, onClose }: Props) {
  const [summary, setSummary] = useState(true)
  return (
    <Modal title="Preview" className="sheet preview" onClose={onClose}>
      <div className="segmented wide" role="group" aria-label="How much to show">
        <button className={summary ? 'active' : ''} aria-pressed={summary} onClick={() => setSummary(true)}>
          Summary
        </button>
        <button className={summary ? '' : 'active'} aria-pressed={!summary} onClick={() => setSummary(false)}>
          Full
        </button>
      </div>
      <PrintSheet plan={plan} summary={summary} />
      <div className="sheet-footer">
        <button onClick={onExport}>
          <FileDown /> Save full PDF
        </button>
      </div>
    </Modal>
  )
}

export default SessionPreview
