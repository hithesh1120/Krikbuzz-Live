import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Mic, MicOff, Send, Volume2, VolumeX } from 'lucide-react';
import { api, ApiError, type AskResponse } from '../../lib/api';

interface AskPanelProps {
  matchId: string;
  cycleNumber?: number;
}

interface Entry {
  id: number;
  question: string;
  response?: AskResponse;
  error?: string;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

const PRESETS = [
  { label: 'Top scorer', q: 'Who is the top scorer?' },
  { label: 'Best economy', q: 'Who is the best economy bowler?' },
  { label: 'How many extras?', q: 'How many extras?' },
  { label: 'Run rate', q: 'What is the current run rate?' },
  { label: 'Last wicket', q: 'When did the last wicket fall?' },
];

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function AskPanel({ matchId, cycleNumber }: AskPanelProps) {
  const [question, setQuestion] = useState('');
  const [interimText, setInterimText] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const entryIdRef = useRef(0);

  const hasSpeechApi = Boolean(getSpeechRecognitionCtor());
  const hasTts = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      if (hasTts) window.speechSynthesis.cancel();
    };
  }, [hasTts]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [entries.length]);

  useEffect(() => {
    setEntries([]);
    setVoiceNote(null);
  }, [cycleNumber]);

  const speakAnswer = (text: string) => {
    if (!speakEnabled || !hasTts) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore TTS errors
    }
  };

  const ask = async (raw: string) => {
    const q = raw.trim();
    if (!q || loading) return;
    entryIdRef.current += 1;
    const id = entryIdRef.current;
    setEntries((prev) => [...prev.slice(-9), { id, question: q }]);
    setQuestion('');
    setInterimText('');
    setVoiceNote(null);
    setLoading(true);
    try {
      const response = await api.ask(matchId, q);
      setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, response } : e)));
      speakAnswer(response.answer);
    } catch (err) {
      setEntries((prev) =>
        prev.map((e) =>
          e.id === id
            ? { ...e, error: err instanceof ApiError ? err.message : 'Request failed.' }
            : e,
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const toggleVoice = () => {
    setVoiceNote(null);
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setVoiceNote('Voice input is not supported in this browser.');
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = 'en-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let latestFinal = '';

      rec.onresult = (ev) => {
        let interim = '';
        for (let i = 0; i < ev.results.length; i++) {
          const item = ev.results[i];
          if (!item) continue;
          const chunk = item[0]?.transcript ?? '';
          if (item.isFinal) latestFinal += chunk;
          else interim += chunk;
        }
        setInterimText(interim.trim());
        if (latestFinal.trim()) {
          setQuestion(latestFinal.trim());
        }
      };

      rec.onerror = () => {
        setListening(false);
        setInterimText('');
        setVoiceNote('Microphone access denied or speech unavailable.');
      };

      rec.onend = () => {
        setListening(false);
        setInterimText('');
        if (latestFinal.trim()) {
          void ask(latestFinal.trim());
        }
      };

      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceNote('Could not start voice recognition.');
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void ask(question);
  };

  return (
    <div className="flex flex-col h-full min-h-[340px] max-h-[65dvh] lg:min-h-0 lg:max-h-none">
      {/* Header + Speak Answer toggle */}
      <div className="flex items-start justify-between gap-2 pb-2.5 border-b shrink-0" style={{ borderColor: 'var(--border)' }}>
        <div>
          <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Ask the Match
          </h3>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Answers from live match stats.
          </p>
        </div>

        {hasTts && (
          <button
            type="button"
            onClick={() => {
              setSpeakEnabled((prev) => {
                if (prev) window.speechSynthesis.cancel();
                return !prev;
              });
            }}
            aria-pressed={speakEnabled}
            aria-label={speakEnabled ? 'Mute spoken answers' : 'Speak answers aloud'}
            title={speakEnabled ? 'Speak answers: ON' : 'Speak answers: OFF'}
            className="h-9 w-9 sm:w-auto sm:h-8 sm:px-2 rounded-lg border inline-flex items-center justify-center gap-1 text-[11px] font-semibold shrink-0 cursor-pointer"
            style={
              speakEnabled
                ? { backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)', color: 'var(--brand)' }
                : { backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }
            }
          >
            {speakEnabled ? <Volume2 className="w-3.5 h-3.5" aria-hidden="true" /> : <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />}
            <span className="hidden sm:inline">{speakEnabled ? 'Voice ON' : 'Speak'}</span>
          </button>
        )}
      </div>

      {/* Scrollable Q&A area */}
      <div className="flex-1 min-h-0 overflow-y-auto slim-scroll py-3 pr-1.5 space-y-3">
        {entries.length === 0 ? (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Ask about scores, batters, bowlers, overs, or pick a quick question below.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={loading}
                  onClick={() => void ask(p.q)}
                  className="text-xs px-2.5 py-1.5 rounded-full border transition-colors hover:border-[var(--brand)] disabled:opacity-50 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-muted)',
                    borderColor: 'var(--border)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {entries.map((entry) => (
              <div key={entry.id} className="space-y-1.5 text-xs">
                <div className="flex justify-end">
                  <div
                    className="rounded-xl rounded-tr-sm px-3 py-1.5 max-w-[90%] font-medium"
                    style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--text-primary)' }}
                  >
                    {entry.question}
                  </div>
                </div>
                <div className="flex justify-start">
                  <div
                    className="rounded-xl rounded-tl-sm px-3 py-2 max-w-[94%] border space-y-1"
                    style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)' }}
                  >
                    {entry.error ? (
                      <p style={{ color: 'var(--danger)' }}>{entry.error}</p>
                    ) : !entry.response ? (
                      <p style={{ color: 'var(--text-muted)' }}>Checking live stats…</p>
                    ) : (
                      <>
                        <p className="text-[13px] leading-snug" style={{ color: 'var(--text-primary)' }}>
                          {entry.response.answer}
                        </p>
                        <p className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                          Live as of ball #{entry.response.grounded_seq}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </>
        )}
      </div>

      {/* Pinned bottom chips + Voice Mic + Input */}
      <div className="pt-2.5 border-t space-y-2 shrink-0" style={{ borderColor: 'var(--border)' }}>
        {entries.length > 0 && (
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 sm:overflow-x-auto sm:no-scrollbar">
            {PRESETS.slice(0, 3).map((p) => (
              <button
                key={p.label}
                type="button"
                disabled={loading}
                onClick={() => void ask(p.q)}
                className="text-[11px] px-2.5 py-1 rounded-full border whitespace-nowrap shrink-0 cursor-pointer hover:border-[var(--brand)]"
                style={{
                  backgroundColor: 'var(--bg-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-secondary)',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        {(listening || interimText || voiceNote) && (
          <div
            className="flex items-center gap-2 text-[11px] px-2.5 py-1.5 rounded-lg"
            style={{
              backgroundColor: listening ? 'var(--danger-soft)' : 'var(--bg-muted)',
              color: listening ? 'var(--danger)' : 'var(--text-muted)',
            }}
          >
            {listening && (
              <span className="w-2 h-2 rounded-full live-dot shrink-0" style={{ backgroundColor: 'var(--danger)' }} />
            )}
            <span className="truncate">
              {listening
                ? interimText
                  ? `Listening: "${interimText}"`
                  : 'Listening… speak your match question'
                : voiceNote}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex gap-1.5">
          <label htmlFor="ask-input" className="sr-only">
            Question about the match
          </label>
          <input
            id="ask-input"
            type="text"
            maxLength={300}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask the match…"
            className="flex-1 min-w-0 min-h-[44px] lg:min-h-[40px] rounded-lg border px-3 text-[13px]"
            style={{
              backgroundColor: 'var(--bg-muted)',
              borderColor: 'var(--border)',
              color: 'var(--text-primary)',
            }}
          />
          <button
            type="button"
            onClick={toggleVoice}
            disabled={!hasSpeechApi}
            aria-label={listening ? 'Stop voice input' : 'Ask by voice'}
            title={hasSpeechApi ? (listening ? 'Stop recording' : 'Ask by voice') : 'Voice input unsupported in this browser'}
            className={`min-w-[44px] min-h-[44px] lg:min-w-[40px] lg:min-h-[40px] rounded-lg border flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 ${listening ? 'live-dot' : ''}`}
            style={
              listening
                ? { backgroundColor: 'var(--danger)', borderColor: 'var(--danger)', color: '#ffffff' }
                : { backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border)', color: 'var(--text-secondary)' }
            }
          >
            {listening ? <MicOff className="w-4 h-4" aria-hidden="true" /> : <Mic className="w-4 h-4" aria-hidden="true" />}
          </button>
          <button
            type="submit"
            disabled={loading || !question.trim()}
            aria-label="Ask question"
            className="btn-brand min-w-[44px] min-h-[44px] lg:min-w-[40px] lg:min-h-[40px] rounded-lg flex items-center justify-center disabled:opacity-45 shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
