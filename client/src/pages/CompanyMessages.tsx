import { api, ugx, date } from '../api'
import { PageHead, useLoad } from '../components/ui'
import { useState, useEffect } from 'react'
import { Send, MessageSquare, ArrowDown, ArrowUp, Check, CheckCheck, Clock, User, Bot } from 'lucide-react'

interface Message {
  id: string
  sender_type: 'agency' | 'candidate' | 'system'
  sender_id: string | null
  message: string
  message_type: string
  attachments: Record<string, any> | null
  read: boolean
  created_at: string
}

export default function CompanyMessages() {
  const [candidateId, setCandidateId] = useState<string>('')
  const [messages, setMessages] = useState<Message[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [polling, setPolling] = useState(false)
  
  const { data, error, reload } = useLoad(
    async () => {
      if (!candidateId) return []
      const res = await api(`/overseas/company/candidates/${candidateId}/messages`)
      setMessages(res)
      return res
    },
    [candidateId]
  )
  
  // Poll for new messages
  useEffect(() => {
    if (!candidateId || !polling) return
    
    const interval = setInterval(async () => {
      try {
        const res = await api(`/overseas/company/candidates/${candidateId}/messages`)
        setMessages(res)
      } catch (e) {
        console.error('Failed to poll messages', e)
      }
    }, 5000)
    
    return () => clearInterval(interval)
  }, [candidateId, polling])
  
  const handleSend = async () => {
    if (!newMessage.trim() || !candidateId) return
    
    setSending(true)
    try {
      await api(`/overseas/company/candidates/${candidateId}/messages`, {
        method: 'POST',
        body: {
          senderType: 'agency',
          message: newMessage,
          messageType: 'text',
        }
      })
      setNewMessage('')
      reload()
    } catch (e) {
      console.error('Failed to send message', e)
      alert('Failed to send message')
    } finally {
      setSending(false)
    }
  }
  
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }
  
  return (
    <>
      <PageHead title="Messages" hint="Communicate with candidates directly." />
      
      {!candidateId ? (
        <div className="panel p-8 text-center">
          <MessageSquare className="w-16 h-16 mx-auto text-muted mb-4" />
          <h3 className="text-lg font-medium mb-2">Select a candidate</h3>
          <p className="text-muted mb-6">Choose a candidate from the Candidates or Applications page to start messaging.</p>
          <div className="flex gap-3 justify-center">
            <button className="btn-primary" onClick={() => window.location.href = '/company/candidates'}>
              Go to Candidates
            </button>
            <button className="btn-secondary" onClick={() => window.location.href = '/company/applications'}>
              Go to Applications
            </button>
          </div>
        </div>
      ) : (
        <div className="panel flex flex-col h-[calc(100vh-280px)] min-h-[500px]">
          <div className="p-4 border-b border-line flex items-center justify-between">
            <div>
              <h3 className="font-medium">Conversation</h3>
              <p className="text-sm text-muted">Candidate: {candidateId}</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={polling}
                  onChange={e => setPolling(e.target.checked)}
                  className="rounded"
                />
                Auto-refresh (5s)
              </label>
              <button className="btn-secondary" onClick={() => window.location.href = '/company/candidates'}>
                Back
              </button>
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-4" id="messagesContainer">
            {messages.length === 0 ? (
              <div className="text-center text-muted py-12">
                <MessageSquare className="w-12 h-12 mx-auto mb-3" />
                <p>No messages yet. Start the conversation!</p>
              </div>
            ) : (
              messages.map((msg: Message) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.sender_type === 'agency' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[70%] rounded-2xl px-4 py-2 ${
                      msg.sender_type === 'agency'
                        ? 'bg-brand text-white rounded-br-md'
                        : msg.sender_type === 'candidate'
                        ? 'bg-canvas border border-line rounded-bl-md'
                        : 'bg-muted/20 text-muted text-center rounded'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs mb-1 opacity-70">
                      {msg.sender_type === 'agency' && <User className="w-3 h-3" />}
                      {msg.sender_type === 'candidate' && <User className="w-3 h-3" />}
                      {msg.sender_type === 'system' && <Bot className="w-3 h-3" />}
                      <span>{msg.sender_type === 'agency' ? 'You' : msg.sender_type === 'candidate' ? 'Candidate' : 'System'}</span>
                      <span>{date(msg.created_at)}</span>
                    </div>
                    <div className="whitespace-pre-wrap">{msg.message}</div>
                    {msg.attachments && (
                      <div className="mt-2 text-xs opacity-60">
                        Attachments: {Object.keys(msg.attachments).join(', ')}
                      </div>
                    )}
                    {msg.sender_type === 'agency' && (
                      <div className="flex items-center gap-1 mt-1 text-xs opacity-60">
                        {msg.read ? <CheckCheck className="w-3 h-3 text-green-400" /> : <Check className="w-3 h-3" />}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          
          <div className="p-4 border-t border-line">
            <form onSubmit={e => { e.preventDefault(); handleSend() }} className="flex gap-2">
              <textarea
                value={newMessage}
                onChange={e => setNewMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type a message… (Enter to send, Shift+Enter for new line)"
                className="input flex-1 min-h-[48px] max-h-32 resize-none"
                rows={1}
              />
              <button
                type="submit"
                disabled={!newMessage.trim() || sending}
                className="btn-primary self-end px-4"
              >
                {sending ? 'Sending…' : <Send className="w-5 h-5" />}
              </button>
            </form>
            <p className="text-xs text-muted mt-1">Press Enter to send, Shift+Enter for new line</p>
          </div>
        </div>
      )}
    </>
  )
}