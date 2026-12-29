import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Stethoscope, Volume2, VolumeX, Square } from 'lucide-react';

interface Props {
  initialContext: string;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'Contrast CTFPHC vs USPSTF screening cutoffs here',
  'Explain the Canadian next best step and key distractor',
  'Convert key labs to SI units and highlight critical thresholds',
  'Summarize the CanMEDS / CLEO ethics rule being tested',
];

export default function TutorTab({ initialContext }: Props) {
  const [context, setContext] = useState(initialContext);
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [loading, setLoading] = useState(false);

  // Live Voice Tutor state (browser-native Web Speech API — zero dependencies)
  const [listening, setListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [rate, setRate] = useState<number>(1.0);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    if (initialContext) setContext(initialContext);
  }, [initialContext]);

  useEffect(() => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) setVoiceSupported(false);
    return () => {
      try {
        recognitionRef.current?.stop();
        window.speechSynthesis?.cancel();
      } catch {}
    };
  }, []);

  function speakText(text: string) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[*#`]/g, ''));
    utter.rate = rate;
    utter.lang = 'en-CA';
    utter.onstart = () => setSpeaking(true);
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utter);
  }

  function stopSpeaking() {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  }

  async function submitPrompt(rawText: string) {
    const text = rawText.trim();
    if (!text) return;
    setMessages((prev) => [...prev, { role: 'user', text }]);
    setPrompt('');
    setLoading(true);
    try {
      const res = await fetch('/api/tutor/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: text, context }),
      });
      const data = await res.json();
      const replyText = data.reply || data.error || 'No response.';
      setMessages((prev) => [...prev, { role: 'assistant', text: replyText }]);
      if (autoSpeak) speakText(replyText);
    } catch {
      const offlineMsg = 'You appear to be offline. Reconnect to ask Dr. ITZ live.';
      setMessages((prev) => [...prev, { role: 'assistant', text: offlineMsg }]);
    } finally {
      setLoading(false);
    }
  }

  function toggleVoice() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setVoiceSupported(false);
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    stopSpeaking();
    const rec = new SR();
    rec.lang = 'en-CA';
    rec.interimResults = true;
    rec.continuous = false;
    let finalTranscript = '';

    rec.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalTranscript += chunk;
        else interim += chunk;
      }
      setPrompt((finalTranscript + interim).trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      setListening(false);
      if (finalTranscript.trim()) {
        submitPrompt(finalTranscript.trim());
      }
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 itz-animate-in">
      {/* Left: Voice + Prompt Controls */}
      <div className="lg:col-span-5 itz-card rounded-2xl p-5 space-y-4 h-fit">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-[#4A154B]">
            <Sparkles className="w-4 h-4 text-teal-600" /> Dr. ITZ · Voice &amp; Text
          </div>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200/80 text-teal-800">
            en-CA · SI Units
          </span>
        </div>

        {/* Live Voice Push-to-Talk Control */}
        <div className="rounded-2xl bg-gradient-to-br from-[#4A154B] to-[#4A154B] text-white p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={toggleVoice}
              disabled={!voiceSupported}
              className={`relative w-12 h-12 rounded-2xl flex items-center justify-center transition shrink-0 disabled:opacity-40 ${
                listening
                  ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/40 animate-pulse'
                  : 'bg-teal-400 hover:bg-teal-300 text-teal-950'
              }`}
              title={listening ? 'Stop listening' : 'Speak your question'}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>
            <div className="min-w-0">
              <div className="font-display text-sm font-bold leading-tight">
                {listening ? 'Listening...' : speaking ? 'Speaking...' : 'Live Voice Mode'}
              </div>
              <div className="text-[11px] text-sky-200/80 truncate">
                {voiceSupported
                  ? listening
                    ? 'Tap mic again to finish'
                    : 'Tap mic to ask aloud hands-free'
                  : 'Voice not supported in this browser'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {speaking && (
              <button
                type="button"
                onClick={stopSpeaking}
                className="p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white"
                title="Stop speaking"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setAutoSpeak((v) => !v)}
              className={`p-2 rounded-lg border transition ${
                autoSpeak
                  ? 'bg-white/15 border-white/25 text-teal-200'
                  : 'bg-transparent border-white/10 text-slate-400'
              }`}
              title={autoSpeak ? 'Auto-speak ON' : 'Auto-speak OFF'}
            >
              {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span>Voice speed</span>
          <div className="flex gap-1">
            {[0.9, 1.0, 1.15].map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRate(r)}
                className={`px-2 py-0.5 rounded-md font-mono font-bold border ${
                  rate === r ? 'bg-[#4A154B] border-[#4A154B] text-white' : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {r}x
              </button>
            ))}
          </div>
        </div>

        <textarea
          value={context}
          onChange={(e) => setContext(e.target.value)}
          rows={4}
          placeholder="Optional question vignette / SI lab values context..."
          className="w-full px-3.5 py-2 rounded-xl bg-[#f6f4f8]/80 border border-slate-200 text-xs font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B]"
        />

        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => setPrompt(q)}
              className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-sky-50 hover:text-[#4A154B] border border-slate-200/70 text-slate-600 transition"
            >
              {q}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPrompt(prompt);
          }}
          className="space-y-2.5"
        >
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={2}
            placeholder="Ask by typing or tap the mic above..."
            className="w-full px-3.5 py-2 rounded-xl bg-[#f6f4f8]/80 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B]"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-[#4A154B] hover:bg-[#4A154B] disabled:opacity-50 text-white font-display font-bold text-sm shadow-sm transition"
          >
            <Send className="w-4 h-4" />
            {loading ? 'Thinking...' : 'Ask Dr. ITZ'}
          </button>
        </form>
      </div>

      {/* Right: Multi-turn Conversation Transcript */}
      <div className="lg:col-span-7 itz-card rounded-2xl p-5 flex flex-col min-h-[460px] max-h-[74vh]">
        <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-[#4A154B]" />
            <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-500">
              Live Attending Transcript
            </h3>
          </div>
          {messages.length > 0 && (
            <button
              onClick={() => {
                stopSpeaking();
                setMessages([]);
              }}
              className="text-[11px] font-semibold text-slate-400 hover:text-slate-700"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto space-y-3 pr-1">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-100 text-[#4A154B] flex items-center justify-center mb-3">
                <Mic className="w-6 h-6" />
              </div>
              <p className="font-display text-sm font-bold text-slate-800">Speak or type to start coaching</p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm leading-relaxed">
                Anchored in CTFPHC, SOGC, CPS, Health Canada, CanMEDS/CLEO ethics &amp; law, MCC Objectives, and Canadian SI lab units.
              </p>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`p-3.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#4A154B] text-white ml-8'
                    : 'bg-[#f6f4f8] border border-slate-200/80 text-slate-800 mr-6'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`text-[10px] font-bold uppercase tracking-wider ${m.role === 'user' ? 'text-sky-200' : 'text-teal-700'}`}>
                    {m.role === 'user' ? 'You' : 'Dr. ITZ'}
                  </span>
                  {m.role === 'assistant' && (
                    <button
                      onClick={() => speakText(m.text)}
                      className="text-slate-400 hover:text-[#4A154B]"
                      title="Read aloud"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {m.text}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
