import { api, date } from '../api'
import { PageHead, useLoad } from '../components/ui'
import { useState } from 'react'
import { Bell, Check, BellOff, MoreHorizontal, Eye, AlertCircle, Info, CheckCircle, MessageSquare, DollarSign, FileText, User, Clock } from 'lucide-react'

const typeLabels: Record<string, string> = {
  candidate_applied: 'Candidate Applied',
  document_uploaded: 'Document Uploaded',
  document_verified: 'Document Verified',
  document_rejected: 'Document Rejected',
  payment_received: 'Payment Received',
  payment_failed: ' Payment Failed',
  stage_advanced: 'Stage Advanced',
  interview_scheduled: 'Interview Scheduled',
  message_received: 'Message Received',
  system_alert: 'System Alert',
}

const typeIcons: Record<string, React.ReactNode> = {
  candidate_applied: <User className="w-4 h-4" />,
  document_uploaded: <FileText className="w-4 h-4" />,
  document_verified: <CheckCircle className="w-4 h-4" />,
  document_rejected: <AlertCircle className="w-4 h-4" />,
  payment_received: <DollarSign className="w-4 h-4" />,
  payment_failed: <AlertCircle className="w-4 h-4" />,
  stage_advanced: <Info className="w-4 h-4" />,
  interview_scheduled: <MessageSquare className="w-4 h-4" />,
  message_received: <MessageSquare className="w-4 h-4" />,
  system_alert: <AlertCircle className="w-4 h-4" />,
}

export default function CompanyNotifications() {
  const [notifications, setNotifications] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [unreadOnly, setUnreadOnly] = useState(false)
  
  const { data, error, reload } = useLoad(
    async () => {
      const res = await api(`/overseas/company/notifications?unreadOnly=${unreadOnly}&limit=100`)
      setNotifications(res)
      setLoading(false)
      return res
    },
    [unreadOnly]
  )
  
  if (error) return <p className="text-danger">{error}</p>
  
  const handleMarkRead = async (id: string) => {
    try {
      await api(`/overseas/company/notifications/${id}/read`, { method: 'POST' })
      reload()
    } catch (e) {
      console.error('Failed to mark as read', e)
    }
  }
  
  const handleMarkAllRead = async () => {
    const unread = notifications.filter(n => !n.read)
    for (const n of unread) {
      try {
        await api(`/overseas/company/notifications/${n.id}/read`, { method: 'POST' })
      } catch (e) {
        console.error('Failed to mark as read', e)
      }
    }
    reload()
  }
  
  const handleSendWhatsApp = async (id: string) => {
    try {
      const res = await api(`/overseas/company/notifications/${id}/send-whatsapp`, { method: 'POST' })
      if (res.sent) {
        alert('Notification sent via WhatsApp')
      } else {
        alert('Failed to send via WhatsApp')
      }
    } catch (e) {
      console.error('Failed to send WhatsApp', e)
      alert('Failed to send via WhatsApp')
    }
  }
  
  return (
    <>
      <PageHead title="Notifications" hint="System and candidate notifications." />
      
      <div className="panel mb-6 p-4 flex flex-wrap gap-4 items-center">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={unreadOnly} onChange={e => setUnreadOnly(e.target.checked)} />
          <span>Unread only</span>
        </label>
        {notifications.some(n => !n.read) && (
          <button className="btn-secondary btn-sm" onClick={handleMarkAllRead}>
            <Check className="w-4 h-4 mr-1" /> Mark All Read
          </button>
        )}
      </div>
      
      <div className="space-y-3">
        {notifications.length === 0 ? (
          <div className="panel p-12 text-center">
            <Bell className="w-16 h-16 mx-auto text-muted mb-4" />
            <h3 className="text-lg font-medium mb-2">{unreadOnly ? 'No unread notifications' : 'No notifications yet'}</h3>
            <p className="text-muted">Notifications will appear here when candidates interact with your agency.</p>
          </div>
        ) : (
          notifications.map((notification: any) => (
            <div key={notification.id} className={`panel p-4 flex flex-col md:flex-row md:items-start gap-4 ${!notification.read ? 'border-l-4 border-brand bg-brand/5' : ''}`}>
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: notification.read ? 'var(--muted)' : 'var(--brand)', color: notification.read ? 'var(--muted-foreground)' : 'white' }}>
                  {typeIcons[notification.type] || <Bell className="w-5 h-5" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium">{typeLabels[notification.type] || notification.type}</span>
                    {!notification.read && <span className="px-2 py-0.5 text-xs rounded bg-brand text-white">Unread</span>}
                  </div>
                  <p className="mt-1 text-sm">{notification.message}</p>
                  <div className="mt-2 text-xs text-muted flex flex-wrap gap-4">
                    <span>Candidate: <span className="font-mono">{notification.candidate_id?.slice(0, 8) || '—'}</span></span>
                    <span>{date(notification.created_at)}</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {!notification.read && (
                  <button onClick={() => handleMarkRead(notification.id)} className="btn-secondary btn-sm">
                    <Check className="w-4 h-4 mr-1" /> Mark Read
                  </button>
                )}
                <button onClick={() => handleSendWhatsApp(notification.id)} className="btn-secondary btn-sm">
                  <MessageSquare className="w-4 h-4 mr-1" /> Send WhatsApp
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </>
  )
}