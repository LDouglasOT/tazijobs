import { Phone, MessageCircle, X } from 'lucide-react'
import { useState } from 'react'

const PHONE_DISPLAY = '+256 783 473 420'
const PHONE_TEL = '+256783473420'
const WHATSAPP = '256783473420'

export default function SupportWidget() {
  const [open, setOpen] = useState(false)

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2 print:hidden">
      {open && (
        <div className="panel w-64 p-4 shadow-xl">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-sm font-semibold">Support</span>
            <button aria-label="Close support" onClick={() => setOpen(false)} className="rounded p-1 hover:bg-canvas">
              <X size={16} />
            </button>
          </div>
          <p className="mb-3 text-xs text-muted">Call or WhatsApp us for help.</p>
          <a href={`tel:${PHONE_TEL}`} className="btn-primary mb-2 flex w-full items-center justify-center gap-2">
            <Phone size={16} /> {PHONE_DISPLAY}
          </a>
          <a
            href={`https://wa.me/${WHATSAPP}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] px-3 py-2 text-sm font-medium text-white hover:opacity-90"
          >
            <MessageCircle size={16} /> WhatsApp
          </a>
        </div>
      )}
      <button
        aria-label="Contact support"
        onClick={() => setOpen(o => !o)}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#1E5BB8] to-[#0E9F6E] text-white shadow-lg hover:opacity-90"
      >
        {open ? <X size={24} /> : <Phone size={24} />}
      </button>
    </div>
  )
}