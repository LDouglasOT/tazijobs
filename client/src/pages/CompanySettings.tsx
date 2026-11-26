import { api } from '../api'
import { PageHead, useLoad } from '../components/ui'
import { useState } from 'react'
import { Save, Smartphone, QrCode, WifiOff, Key, MoreHorizontal, CheckCircle, AlertCircle, Loader2 } from 'lucide-react'

interface Agency {
  id: string
  name: string
  eemis_license_no: string
  license_expiry: string
  regions: string[]
  categories: string[]
  target_countries: string[]
  contact_phone: string | null
  contact_email: string | null
  office_address: string | null
  is_active: boolean
  wa_session_id: string | null
  wa_connected: boolean
  wa_linked_at: string | null
}

export default function CompanySettings() {
  const [agency, setAgency] = useState<Agency | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [waLoading, setWaLoading] = useState(false)
  const [waAction, setWaAction] = useState<'pair' | 'logout' | null>(null)
  const [phoneNumber, setPhoneNumber] = useState('')
  const [showQr, setShowQr] = useState(false)
  const [qrCode, setQrCode] = useState<string | null>(null)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  
  const { data, error, reload } = useLoad(
    async () => {
      const res = await api('/overseas/company/agency')
      setAgency(res)
      setLoading(false)
      return res
    },
    []
  )
  
  if (error) return <p className="text-danger">{error}</p>
  if (loading || !agency) return <p className="text-muted">Loading…</p>
  
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const formData = new FormData(e.currentTarget as HTMLFormElement)
      const data: any = {}
      formData.forEach((value, key) => {
        if (key === 'regions' || key === 'categories' || key === 'target_countries') {
          if (!data[key]) data[key] = []
          data[key].push(value)
        } else {
          data[key] = value
        }
      })
      
      await api('/overseas/company/agency', {
        method: 'PATCH',
        body: data,
      })
      setMessage({ type: 'success', text: 'Settings saved successfully' })
      reload()
    } catch (e) {
      console.error('Failed to save settings', e)
      setMessage({ type: 'error', text: 'Failed to save settings' })
    } finally {
      setSaving(false)
    }
  }
  
  const handleWhatsAppPair = async () => {
    if (!phoneNumber.trim()) {
      setMessage({ type: 'error', text: 'Please enter a phone number' })
      return
    }
    
    setWaLoading(true)
    setWaAction('pair')
    try {
      if (!agency.wa_session_id) {
        setMessage({ type: 'error', text: 'No WhatsApp session configured. Ask super admin to create one.' })
        return
      }
      
      await api(`/overseas/company/link-whatsapp`, {
        method: 'POST',
        body: { sessionId: agency.wa_session_id },
      })
      
      setMessage({ type: 'success', text: 'WhatsApp linking initiated. Check the session for QR code.' })
      reload()
    } catch (e) {
      console.error('Failed to pair WhatsApp', e)
      setMessage({ type: 'error', text: 'Failed to pair WhatsApp' })
    } finally {
      setWaLoading(false)
      setWaAction(null)
    }
  }
  
  const handleWhatsAppLogout = async () => {
    setWaLoading(true)
    setWaAction('logout')
    try {
      await api(`/overseas/company/link-whatsapp`, { method: 'DELETE' })
      setMessage({ type: 'success', text: 'WhatsApp unlinked successfully' })
      reload()
    } catch (e) {
      console.error('Failed to unlink WhatsApp', e)
      setMessage({ type: 'error', text: 'Failed to unlink WhatsApp' })
    } finally {
      setWaLoading(false)
      setWaAction(null)
    }
  }
  
  const handleShowQr = async () => {
    if (!agency.wa_session_id) return
    try {
      const res = await api(`/sessions/${agency.wa_session_id}/qr`)
      if (res.qr) {
        setQrCode(res.qr)
        setShowQr(true)
      } else {
        setMessage({ type: 'error', text: 'QR code not available. Try pairing first.' })
      }
    } catch (e) {
      console.error('Failed to get QR', e)
      setMessage({ type: 'error', text: 'Failed to get QR code' })
    }
  }
  
  const formatArray = (arr: string[] | null | undefined) => (arr && arr.length > 0 ? arr.join(', ') : '—')
  
  return (
    <>
      <PageHead title="Settings" hint="Manage your agency profile and WhatsApp connection." />
      
      {message && (
        <div className={`mb-6 p-4 rounded-lg flex items-center gap-3 ${message.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
          {message.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)} className="ml-auto text-lg">×</button>
        </div>
      )}
      
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Agency Profile */}
        <div className="panel p-6">
          <h2 className="mb-4 font-bold flex items-center gap-2">
            <Smartphone className="w-5 h-5" /> Agency Profile
          </h2>
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="label">Agency Name</label>
              <input className="input" value={agency.name} readOnly />
              <p className="text-xs text-muted">Contact super admin to change name</p>
            </div>
            
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="label">EEMI License No.</label>
                <input className="input" value={agency.eemis_license_no} readOnly />
              </div>
              <div>
                <label className="label">License Expiry</label>
                <input type="date" className="input" value={agency.license_expiry.split('T')[0]} readOnly />
              </div>
            </div>
            
            <div>
              <label className="label">Regions</label>
              <div className="input bg-muted flex items-center gap-2 px-3">
                {agency.regions.map((r: string, i: number) => (
                  <span key={i} className="px-2 py-1 text-sm rounded bg-brand/10 text-brand">{r}</span>
                ))}
              </div>
            </div>
            
            <div>
              <label className="label">Categories</label>
              <div className="input bg-muted flex items-center gap-2 px-3">
                {agency.categories.map((c: string, i: number) => (
                  <span key={i} className="px-2 py-1 text-sm rounded bg-brand/10 text-brand">{c}</span>
                ))}
              </div>
            </div>
            
            <div>
              <label className="label">Target Countries</label>
              <div className="input bg-muted flex flex-wrap gap-2 px-3 py-2">
                {agency.target_countries.map((c: string, i: number) => (
                  <span key={i} className="px-2 py-1 text-sm rounded bg-brand/10 text-brand">{c}</span>
                ))}
              </div>
            </div>
            
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="label">Contact Phone</label>
                <input className="input" value={agency.contact_phone || ''} readOnly placeholder="Not set" />
              </div>
              <div>
                <label className="label">Contact Email</label>
                <input className="input" value={agency.contact_email || ''} readOnly placeholder="Not set" />
              </div>
            </div>
            
            <div>
              <label className="label">Office Address</label>
              <textarea className="input" rows={3} value={agency.office_address || ''} readOnly placeholder="Not set" />
            </div>
            
            <div className="flex items-center gap-2">
              <span className={`px-3 py-1 rounded text-sm font-medium ${agency.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                {agency.is_active ? 'Active' : 'Inactive'}
              </span>
            </div>
          </form>
        </div>
        
        {/* WhatsApp Connection */}
        <div className="panel p-6">
          <h2 className="mb-4 font-bold flex items-center gap-2">
            <WifiOff className="w-5 h-5" /> WhatsApp Connection
          </h2>
          
          <div className="mb-6 p-4 rounded-lg bg-muted">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="font-medium">WhatsApp Status</p>
                <p className="text-sm text-muted">Agency bot connection</p>
              </div>
              <span className={`px-3 py-1 rounded text-sm font-medium ${agency.wa_connected ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                {agency.wa_connected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            
            {agency.wa_session_id && (
              <p className="text-xs text-muted font-mono">Session: {agency.wa_session_id}</p>
            )}
            
            {agency.wa_linked_at && (
              <p className="text-xs text-muted">Linked: {new Date(agency.wa_linked_at).toLocaleString()}</p>
            )}
          </div>
          
          {!agency.wa_session_id ? (
            <div className="p-4 rounded-lg bg-yellow-50 border border-yellow-200">
              <p className="text-sm text-yellow-800">
                <AlertCircle className="w-4 h-4 inline mr-1" /> No WhatsApp session configured.
                Contact your super admin to create a WhatsApp session for this agency.
              </p>
            </div>
          ) : agency.wa_connected ? (
            <div className="space-y-3">
              <button
                onClick={handleWhatsAppLogout}
                disabled={waLoading && waAction === 'logout'}
                className="btn-secondary w-full flex items-center justify-center gap-2"
              >
                {waLoading && waAction === 'logout' ? <Loader2 className="w-4 h-4 animate-spin" /> : <WifiOff className="w-4 h-4" />}
                Disconnect WhatsApp
              </button>
              <button
                onClick={handleShowQr}
                className="btn-secondary w-full flex items-center justify-center gap-2"
              >
                <QrCode className="w-4 h-4" /> View QR Code
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="label" htmlFor="phoneNumber">Phone Number (with country code)</label>
                <input
                  id="phoneNumber"
                  type="tel"
                  className="input"
                  value={phoneNumber}
                  onChange={e => setPhoneNumber(e.target.value)}
                  placeholder="2567XXXXXXXX"
                />
                <p className="text-xs text-muted">Enter the WhatsApp number to pair (e.g., 2567XXXXXXXX for Uganda)</p>
              </div>
              <button
                onClick={handleWhatsAppPair}
                disabled={waLoading || !phoneNumber.trim()}
                className="btn-primary w-full flex items-center justify-center gap-2"
              >
                {waLoading && waAction === 'pair' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />}
                Pair WhatsApp
              </button>
            </div>
          )}
        </div>
      </div>
      
      {/* QR Code Modal */}
      {showQr && qrCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={() => setShowQr(false)}>
          <div className="panel w-full max-w-sm p-6 text-center" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">WhatsApp QR Code</h3>
              <button onClick={() => setShowQr(false)} className="text-muted hover:text-foreground">
                <MoreHorizontal className="w-5 h-5" />
              </button>
            </div>
            <img src={qrCode} alt="WhatsApp QR Code" className="mx-auto mb-4" style={{ maxWidth: '256px', maxHeight: '256px' }} />
            <p className="text-sm text-muted">Scan with WhatsApp on your phone</p>
            <p className="text-xs text-muted mt-2">Settings → Linked Devices → Link a Device</p>
          </div>
        </div>
      )}
    </>
  )
}