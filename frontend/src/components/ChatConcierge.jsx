import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  Languages,
  MessageCircle,
  Mic,
  MicOff,
  PhoneCall,
  Search,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react'
import { streamChat } from '../lib/api'
import { INDIAN_LANGUAGES, QUICK_LANGUAGE_IDS } from '../lib/indianLanguages'
import { useAuth } from '../context/AuthContext'
import { useToast } from './Toast'

const QUICK_CHIPS = [
  'Book a cardiologist tomorrow morning',
  'Order Paracetamol 500mg',
  'Request an ambulance',
]

export function ChatConcierge() {
  const { user } = useAuth()
  const { pushToast } = useToast()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false)
  const [language, setLanguage] = useState('en')
  const [langPickerOpen, setLangPickerOpen] = useState(false)
  const [langSearch, setLangSearch] = useState('')
  const [voiceOut, setVoiceOut] = useState(false)
  const [listening, setListening] = useState(false)
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hi! I am MediPilot Multilingual Triage supporting English + all 22 Indian regional languages (Kashmir to Kanyakumari). Speak or type—I route to 112 emergencies, ambulance dispatch, specialty booking, or pharmacy orders without diagnosing.',
      tools: [],
    },
  ])
  const scrollRef = useRef(null)
  const recognitionRef = useRef(null)

  useEffect(() => {
    const onOpenTriage = (event) => {
      if (
        event?.detail?.language &&
        INDIAN_LANGUAGES.some((l) => l.id === event.detail.language)
      ) {
        setLanguage(event.detail.language)
      }
      setOpen(true)
    }
    window.addEventListener('medipilot:open-triage', onOpenTriage)
    return () => window.removeEventListener('medipilot:open-triage', onOpenTriage)
  }, [])

  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight
      }
    })
  }

  const speakText = (text) => {
    if (!voiceOut || !('speechSynthesis' in window) || !text.trim()) return
    try {
      window.speechSynthesis.cancel()
      const utt = new SpeechSynthesisUtterance(text.replace(/\*\*/g, ''))
      const langObj = INDIAN_LANGUAGES.find((l) => l.id === language)
      utt.lang = langObj?.speechLang || 'en-IN'
      window.speechSynthesis.speak(utt)
    } catch {
      // ignore TTS errors
    }
  }

  const toggleVoiceInput = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRec) {
      pushToast('Voice input is not supported in this browser. Please type instead.', 'error')
      return
    }
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop()
      setListening(false)
      return
    }
    const rec = new SpeechRec()
    const langObj = INDIAN_LANGUAGES.find((l) => l.id === language)
    rec.lang = langObj?.speechLang || 'en-IN'
    rec.interimResults = false
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || ''
      if (transcript) {
        setInput(transcript)
        sendMessage(transcript)
      }
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    recognitionRef.current = rec
    setListening(true)
    rec.start()
  }

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? input).trim()
    if (!text || streaming) return

    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: text, tools: [] }
    const assistantId = `a-${Date.now()}`
    const historySnapshot = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, content: m.content }))

    setMessages((prev) => [
      ...prev,
      userMsg,
      { id: assistantId, role: 'assistant', content: '', tools: [] },
    ])
    if (!textOverride) setInput('')
    setStreaming(true)
    scrollToBottom()

    let fullReply = ''
    try {
      await streamChat({
        message: text,
        history: historySnapshot,
        language,
        onToken: (token) => {
          fullReply += token
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + token } : m))
          )
          scrollToBottom()
        },
        onToolResult: (toolResult) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, tools: [...(m.tools || []), toolResult] } : m
            )
          )
          scrollToBottom()
        },
      })
      speakText(fullReply)
    } catch (err) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                content:
                  err.message ||
                  'Unable to reach MediPilot Concierge right now. Please sign in or try again.',
              }
            : m
        )
      )
    } finally {
      setStreaming(false)
      scrollToBottom()
    }
  }

  const activeLangObj = INDIAN_LANGUAGES.find((l) => l.id === language) || INDIAN_LANGUAGES[0]
  const quickLangs = INDIAN_LANGUAGES.filter(
    (l) => QUICK_LANGUAGE_IDS.includes(l.id) || l.id === language
  )
  const filteredAllLangs = INDIAN_LANGUAGES.filter((l) => {
    const q = langSearch.trim().toLowerCase()
    if (!q) return true
    return (
      l.name.toLowerCase().includes(q) ||
      l.label.toLowerCase().includes(q) ||
      l.zone.toLowerCase().includes(q) ||
      l.id.toLowerCase().includes(q)
    )
  })

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open MediPilot AI Concierge"
          className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] hover:brightness-110 text-white dark:text-[#042030] px-5 py-3.5 shadow-xl shadow-teal-500/30 ring-1 ring-white/25 font-bold text-sm transition hover:-translate-y-0.5 min-h-[46px]"
        >
          <Sparkles className="w-4 h-4" aria-hidden="true" />
          <span>Voice &amp; AI Triage</span>
        </button>
      )}

      {open && (
        <section
          aria-label="MediPilot AI Concierge"
          className="w-[calc(100vw-2.5rem)] sm:w-[410px] h-[560px] max-h-[82vh] rounded-2xl bg-white/95 dark:bg-[#07283D]/95 backdrop-blur-xl shadow-2xl ring-1 ring-teal-500/30 dark:ring-[#2DD4BF]/35 flex flex-col overflow-hidden"
        >
          <div className="bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#0A4D68] dark:to-[#088395] text-white px-4 py-3 flex items-center justify-between gap-2 border-b border-teal-300/20">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 dark:bg-[#14B8A6] text-white dark:text-[#042030] flex items-center justify-center">
                <Bot className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display font-bold text-sm leading-tight">
                  Multilingual AI Triage
                </h2>
                <p className="text-[11px] text-teal-50 dark:text-[#CCFBF1]">
                  Routes, books &amp; orders · Never diagnoses or treats
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVoiceOut((v) => !v)}
                aria-label="Toggle voice response"
                title={voiceOut ? 'Mute Voice Replies' : 'Enable Voice Replies'}
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                {voiceOut ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <a
                href="tel:112"
                className="inline-flex items-center gap-1 rounded-full bg-[#D7263D] hover:bg-[#c11f34] px-2.5 py-1 text-[11px] font-bold"
              >
                <PhoneCall className="w-3 h-3" aria-hidden="true" />
                112
              </a>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Concierge"
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Pan-India Language Switcher (Kashmir to Kanyakumari) */}
          <div className="bg-[#EBF9F7] dark:bg-[#051F30] border-b border-teal-500/20 dark:border-teal-300/20">
            <div className="px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                <Languages className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#5EEAD4] shrink-0" />
                {quickLangs.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setLanguage(l.id)
                      setLangPickerOpen(false)
                    }}
                    title={`${l.name} (${l.zone})`}
                    className={`px-2 py-1 rounded-full text-[11px] font-bold transition whitespace-nowrap shrink-0 ${
                      language === l.id
                        ? 'bg-[#0E7C7B] dark:bg-[#14B8A6] text-white dark:text-[#042030]'
                        : 'bg-white dark:bg-[#09344E] text-[#06283D] dark:text-[#CCFBF1]'
                    }`}
                  >
                    {l.short}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setLangPickerOpen((v) => !v)}
                aria-expanded={langPickerOpen}
                className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#0B3954] px-2.5 py-1 text-[11px] font-bold text-[#0E7C7B] dark:text-[#5EEAD4] ring-1 ring-teal-500/30"
              >
                <span>All {INDIAN_LANGUAGES.length}</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform ${langPickerOpen ? 'rotate-180' : ''}`}
                />
              </button>
            </div>

            {langPickerOpen && (
              <div className="px-3 pb-3 space-y-2 border-t border-teal-500/15 pt-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#5EEAD4] absolute left-2.5 top-2" />
                  <input
                    type="text"
                    value={langSearch}
                    onChange={(e) => setLangSearch(e.target.value)}
                    placeholder="Search Kashmir to Kanyakumari (Tamil, Bengali, Kashmiri...)"
                    className="w-full rounded-lg bg-white dark:bg-[#09344E] pl-8 pr-2.5 py-1.5 text-xs text-[#06283D] dark:text-white ring-1 ring-teal-500/25"
                  />
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {filteredAllLangs.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => {
                        setLanguage(l.id)
                        setLangPickerOpen(false)
                      }}
                      className={`text-left rounded-lg px-2.5 py-1.5 text-[11px] transition ring-1 ${
                        language === l.id
                          ? 'bg-[#0E7C7B] dark:bg-[#14B8A6] text-white dark:text-[#042030] ring-[#0E7C7B]'
                          : 'bg-white/90 dark:bg-[#09344E]/90 text-[#06283D] dark:text-[#CCFBF1] ring-teal-500/20 hover:ring-[#0E7C7B]'
                      }`}
                    >
                      <div className="font-bold leading-tight truncate">{l.label}</div>
                      <div className="text-[9px] opacity-80 truncate">
                        {l.name} · {l.zone}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#EBF9F7]/75 dark:bg-[#051F30]/60"
          >
            {!user && (
              <div className="rounded-xl bg-white dark:bg-[#0A354F] p-3 ring-1 ring-teal-500/25 dark:ring-teal-300/25 text-xs text-[#0B3954] dark:text-[#CCFBF1] flex items-center justify-between gap-2">
                <span>Sign in to use multilingual triage, booking &amp; voice chat.</span>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="shrink-0 rounded-full bg-[#0E7C7B] dark:bg-[#14B8A6] text-white dark:text-[#042030] font-bold px-3 py-1.5"
                >
                  Sign in
                </Link>
              </div>
            )}

            {messages.map((msg) => {
              const routeTool = msg.tools?.find(
                (t) => t.tool === 'emergency_triage' || t.tool === 'triage_route'
              )
              const outcome = routeTool?.result?.outcome

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  {msg.tools?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-1.5 max-w-[90%]">
                      {msg.tools.map((t, i) => (
                        <span
                          key={`${msg.id}-t-${i}`}
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${
                            t.tool === 'emergency_triage'
                              ? 'bg-[#FFF0F2] dark:bg-[#D7263D]/25 text-[#D7263D] dark:text-[#FDA4AF] ring-[#D7263D]/30'
                              : 'bg-teal-500/15 dark:bg-[#14B8A6]/20 text-[#0E7C7B] dark:text-[#99F6E4] ring-teal-500/30'
                          }`}
                        >
                          {t.result?.error ? (
                            <Wrench className="w-3 h-3" />
                          ) : (
                            <CheckCircle2 className="w-3 h-3 text-[#0E7C7B] dark:text-[#2DD4BF]" />
                          )}
                          {t.tool}
                        </span>
                      ))}
                    </div>
                  )}

                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed max-w-[88%] whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] font-medium rounded-br-sm'
                        : 'bg-white dark:bg-[#0B3954] text-[#06283D] dark:text-[#F0FDFA] ring-1 ring-teal-500/20 dark:ring-teal-300/25 rounded-bl-sm'
                    }`}
                  >
                    {msg.content || (streaming ? 'Thinking...' : '')}
                  </div>

                  {outcome === 'CALL_112_NOW' && (
                    <a
                      href="tel:112"
                      className="mt-1.5 inline-flex items-center gap-1.5 rounded-xl bg-[#D7263D] text-white font-bold px-3.5 py-2 text-xs shadow"
                    >
                      <PhoneCall className="w-3.5 h-3.5" /> Route: Call 112 Now
                    </a>
                  )}
                  {(outcome === 'BOOK_SPECIALTY' || outcome === 'SELF_CARE_INFO') && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false)
                        navigate(
                          `/book?specialty=${routeTool?.result?.specialty || routeTool?.result?.suggested_specialty || 'general'}`
                        )
                      }}
                      className="mt-1.5 inline-flex items-center gap-1.5 rounded-xl bg-[#0E7C7B] text-white font-bold px-3.5 py-2 text-xs"
                    >
                      Route: Open Specialty Booking &rarr;
                    </button>
                  )}
                  {outcome === 'REQUEST_AMBULANCE' && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false)
                        navigate('/ambulance')
                      }}
                      className="mt-1.5 inline-flex items-center gap-1.5 rounded-xl bg-[#D7263D] text-white font-bold px-3.5 py-2 text-xs"
                    >
                      Route: Open Live Ambulance Tracker &rarr;
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          <div className="px-3 py-2 bg-white dark:bg-[#062538] border-t border-teal-500/20 dark:border-teal-300/20 flex gap-1.5 overflow-x-auto">
            {[activeLangObj.chip, ...QUICK_CHIPS].map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={!user || streaming}
                onClick={() => sendMessage(chip)}
                className="shrink-0 rounded-full bg-teal-500/10 dark:bg-[#0C3B57] hover:bg-[#0E7C7B] dark:hover:bg-[#14B8A6] hover:text-white dark:hover:text-[#042030] text-[#06283D] dark:text-[#CCFBF1] text-xs font-medium px-3 py-1.5 transition disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          <div className="p-3 bg-white dark:bg-[#062538] border-t border-teal-500/20 dark:border-teal-300/20 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleVoiceInput}
              disabled={!user || streaming}
              aria-label="Voice input"
              title={`Speak in ${activeLangObj.name} (${activeLangObj.label})`}
              className={`rounded-xl p-2.5 min-h-[40px] min-w-[40px] flex items-center justify-center transition ${
                listening
                  ? 'bg-[#D7263D] text-white animate-pulse'
                  : 'bg-[#EBF9F7] dark:bg-[#0A354F] text-[#0E7C7B] dark:text-[#5EEAD4]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  sendMessage()
                }
              }}
              placeholder={
                user
                  ? `Speak or type in ${activeLangObj.name} (${activeLangObj.short})...`
                  : 'Sign in first...'
              }
              disabled={!user || streaming}
              aria-label="Message MediPilot Concierge"
              className="flex-1 rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#0A354F] px-3 py-2 text-sm text-[#06283D] dark:text-white placeholder:text-[#0E7C7B]/60 dark:placeholder:text-teal-200/50 disabled:opacity-60 min-h-[40px]"
            />
            <button
              type="button"
              onClick={() => sendMessage()}
              disabled={!user || streaming || !input.trim()}
              aria-label="Send message"
              className="rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] hover:brightness-110 text-white dark:text-[#042030] p-2.5 disabled:opacity-50 transition min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              {streaming ? (
                <MessageCircle className="w-4 h-4 animate-pulse" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
