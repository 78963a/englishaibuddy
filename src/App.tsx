import { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Send, Languages, Volume2, Trash2, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getAIResponse, AIResponse } from './services/gemini';

type Language = 'ko' | 'ja' | 'en';

interface Interaction {
  id: string;
  timestamp: number;
  userLang: Language;
  userInput: string;
  aiResponse: AIResponse;
}

export default function App() {
  const [selectedLang, setSelectedLang] = useState<Language>('ko');
  const [inputText, setInputText] = useState('');
  const [history, setHistory] = useState<Interaction[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  const lastMessageRef = useRef<HTMLDivElement>(null);

  // Initialize Speech Recognition
  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInputText(transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        setError(`Speech recognition error: ${event.error}`);
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  // Update recognition language when selectedLang changes
  useEffect(() => {
    if (recognitionRef.current) {
      const langMap: Record<Language, string> = {
        ko: 'ko-KR',
        ja: 'ja-JP',
        en: 'en-US'
      };
      recognitionRef.current.lang = langMap[selectedLang];
    }
  }, [selectedLang]);

  // Scroll to the top of the latest message when history updates
  useEffect(() => {
    if (lastMessageRef.current) {
      // Use a small timeout to ensure the DOM has rendered and animations have started
      const timer = setTimeout(() => {
        lastMessageRef.current?.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'start' 
        });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [history]);

  const getContext = async () => {
    const now = new Date();
    const timeStr = now.toLocaleString('ko-KR', { 
      year: 'numeric', month: 'long', day: 'numeric', 
      weekday: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit' 
    });

    let locationStr = 'Unknown';
    let weatherStr = 'Unknown';

    try {
      // Try to get Geolocation first
      let latLong = '';
      try {
        const pos: any = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { 
            timeout: 3000,
            maximumAge: 60000 
          });
        });
        latLong = `${pos.coords.latitude},${pos.coords.longitude}`;
      } catch (geoErr) {
        console.warn('Geolocation failed, falling back to IP-based weather:', geoErr);
      }

      // Get Weather (using wttr.in)
      // If latLong is empty, wttr.in uses IP location
      const weatherRes = await fetch(`https://wttr.in/${latLong}?format=j1`);
      if (weatherRes.ok) {
        const weatherData = await weatherRes.json();
        const current = weatherData.current_condition[0];
        const area = weatherData.nearest_area[0];
        locationStr = `${area.areaName[0].value}, ${area.region[0].value}, ${area.country[0].value}`;
        weatherStr = `${current.weatherDesc[0].value}, ${current.temp_C}°C (Feels like ${current.FeelsLikeC}°C), Humidity: ${current.humidity}%`;
      }
    } catch (err) {
      console.warn('Weather fetch failed:', err);
    }

    return { time: timeStr, location: locationStr, weather: weatherStr };
  };

  const handleSend = async () => {
    if (!inputText.trim() || isLoading) return;

    setIsLoading(true);
    setError(null);
    try {
      const context = await getContext();
      const aiResponse = await getAIResponse(inputText, selectedLang, context);
      const newInteraction: Interaction = {
        id: crypto.randomUUID(),
        timestamp: Date.now(),
        userLang: selectedLang,
        userInput: inputText,
        aiResponse
      };
      
      setHistory(prev => [...prev, newInteraction]);
      setInputText('');
      
      // Auto-speak the entire English answer
      const fullEnglishText = aiResponse.answerSentences.map(s => s.en).join(' ');
      speak(fullEnglishText);
    } catch (err) {
      console.error(err);
      setError('AI response failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
    } else {
      setError(null);
      recognitionRef.current?.start();
      setIsListening(true);
    }
  };

  const speak = (text: string, lang: Language = 'en') => {
    // Cancel any ongoing speech
    window.speechSynthesis.cancel();
    
    const utterance = new SpeechSynthesisUtterance(text);
    const langMap: Record<Language, string> = {
      ko: 'ko-KR',
      ja: 'ja-JP',
      en: 'en-US'
    };
    utterance.lang = langMap[lang];
    
    // Find a nice voice if available
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(v => v.lang === langMap[lang] && v.name.includes('Google'));
    if (preferredVoice) utterance.voice = preferredVoice;
    
    window.speechSynthesis.speak(utterance);
  };

  const clearHistory = () => {
    if (confirm('Clear all history?')) {
      setHistory([]);
    }
  };

  const langLabels: Record<Language, string> = {
    ko: '한국어',
    ja: '日本語',
    en: 'English'
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] flex flex-col font-sans text-slate-900">
      {/* Header / Input Area */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-6xl mx-auto p-3 md:p-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="bg-blue-600 p-2 rounded-lg">
                  <Languages className="text-white w-5 h-5" />
                </div>
                <h1 className="text-xl font-bold tracking-tight text-slate-800">Kids English AI Buddy</h1>
              </div>
              
              <div className="flex bg-slate-100 p-1 rounded-xl border border-slate-200">
                {(['ko', 'ja', 'en'] as Language[]).map((lang) => (
                  <button
                    key={lang}
                    onClick={() => setSelectedLang(lang)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      selectedLang === lang 
                        ? 'bg-white text-blue-600 shadow-sm' 
                        : 'text-slate-500 hover:text-slate-700'
                    }`}
                  >
                    {langLabels[lang]}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative flex items-center gap-2">
              <div className="flex-1 relative">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder={
                    selectedLang === 'ko' ? '질문을 입력하세요...' : 
                    selectedLang === 'ja' ? '質問を入力してください...' : 
                    'Type your question...'
                  }
                  className="w-full pl-4 pr-12 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all text-lg"
                />
                <button
                  onClick={toggleListening}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-xl transition-all ${
                    isListening 
                      ? 'bg-red-500 text-white animate-pulse' 
                      : 'text-slate-400 hover:bg-slate-200 hover:text-slate-600'
                  }`}
                  title="Voice Input"
                >
                  {isListening ? <MicOff size={20} /> : <Mic size={20} />}
                </button>
              </div>
              
              <button
                onClick={handleSend}
                disabled={!inputText.trim() || isLoading}
                className="bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white p-3.5 rounded-2xl transition-all shadow-md shadow-blue-200 flex items-center justify-center min-w-[56px]"
              >
                {isLoading ? <Loader2 className="animate-spin" size={24} /> : <Send size={24} />}
              </button>
            </div>

            {error && (
              <motion.p 
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-red-500 text-sm font-medium px-2"
              >
                {error}
              </motion.p>
            )}
          </div>
        </div>
      </header>

      {/* Answer Area / History */}
      <main 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-3 md:p-4 bg-slate-50"
      >
        <div className="max-w-4xl mx-auto space-y-4 pb-24">
          <AnimatePresence initial={false}>
            {history.length === 0 ? (
              <motion.div 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center justify-center py-20 text-slate-400 text-center"
              >
                <div className="bg-white p-6 rounded-full shadow-sm mb-4">
                  <Languages size={48} className="text-slate-200" />
                </div>
                <p className="text-lg font-medium">질문을 시작해보세요!</p>
                <p className="text-sm">한국어, 일본어, 영어로 무엇이든 물어보세요.</p>
              </motion.div>
            ) : (
              history.map((item, index) => (
                <motion.div
                  key={item.id}
                  ref={index === history.length - 1 ? lastMessageRef : null}
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden scroll-mt-32 md:scroll-mt-40"
                >
                  {/* User Question Section */}
                  <div className="bg-slate-100 p-4 border-b border-slate-200">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-xs font-bold uppercase tracking-widest text-slate-400">Question</span>
                      <span className="text-[10px] text-slate-400 font-mono ml-auto">
                        {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-start gap-3 group">
                        <span className="text-[10px] font-bold text-red-400 mt-1.5 w-6 shrink-0">KO</span>
                        <p className="text-slate-800 font-medium flex-1">{item.aiResponse.questionTranslated.ko}</p>
                        <button 
                          onClick={() => speak(item.aiResponse.questionTranslated.ko, 'ko')}
                          className="p-1.5 hover:bg-yellow-100 rounded-full text-yellow-600 transition-colors"
                          title="Listen to Korean question"
                        >
                          <Volume2 size={14} />
                        </button>
                      </div>
                      <div className="flex items-start gap-3 group">
                        <span className="text-[10px] font-bold text-red-600 mt-1.5 w-6 shrink-0">JA</span>
                        <p className="text-slate-800 font-medium flex-1">{item.aiResponse.questionTranslated.ja}</p>
                        <button 
                          onClick={() => speak(item.aiResponse.questionTranslated.ja, 'ja')}
                          className="p-1.5 hover:bg-yellow-100 rounded-full text-yellow-600 transition-colors"
                          title="Listen to Japanese question"
                        >
                          <Volume2 size={14} />
                        </button>
                      </div>
                      <div className="flex items-start gap-3 group">
                        <span className="text-[10px] font-bold text-blue-600 mt-1.5 w-6 shrink-0">EN</span>
                        <p className="text-slate-800 font-medium italic flex-1">{item.aiResponse.questionTranslated.en}</p>
                        <button 
                          onClick={() => speak(item.aiResponse.questionTranslated.en)}
                          className="p-1.5 hover:bg-blue-100 rounded-full text-blue-600 transition-colors"
                          title="Listen to question"
                        >
                          <Volume2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* AI Answer Section - Sequential Layout */}
                  <div className="p-4 space-y-4">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-widest text-slate-400">AI Answer</span>
                      <button 
                        onClick={() => speak(item.aiResponse.answerSentences.map(s => s.en).join(' '))}
                        className="ml-auto p-2 hover:bg-blue-50 rounded-full text-blue-600 transition-colors flex items-center gap-2 text-xs font-bold"
                      >
                        <Volume2 size={16} />
                        전체 듣기
                      </button>
                    </div>

                    <div className="space-y-6">
                      {item.aiResponse.answerSentences.map((sentence, sIdx) => (
                        <div key={sIdx} className="space-y-1 relative">
                          <div className="absolute -left-4 top-0 bottom-0 w-1 bg-blue-100 rounded-full"></div>
                          
                          {/* Korean Sentence */}
                          <div className="flex items-start gap-3 group">
                            <span className="text-[10px] font-bold text-red-400 mt-1.5 w-6 shrink-0">KO</span>
                            <p className="text-slate-700 leading-relaxed flex-1">{sentence.ko}</p>
                            <button 
                              onClick={() => speak(sentence.ko, 'ko')}
                              className="p-1.5 hover:bg-yellow-100 rounded-full text-yellow-600 transition-colors"
                              title="Listen to Korean"
                            >
                              <Volume2 size={14} />
                            </button>
                          </div>

                          {/* Japanese Sentence */}
                          <div className="flex items-start gap-3 group">
                            <span className="text-[10px] font-bold text-red-600 mt-1.5 w-6 shrink-0">JA</span>
                            <p className="text-slate-700 leading-relaxed flex-1">{sentence.ja}</p>
                            <button 
                              onClick={() => speak(sentence.ja, 'ja')}
                              className="p-1.5 hover:bg-yellow-100 rounded-full text-yellow-600 transition-colors"
                              title="Listen to Japanese"
                            >
                              <Volume2 size={14} />
                            </button>
                          </div>

                          {/* English Sentence with Speaker */}
                          <div className="flex items-start gap-3 bg-blue-50/50 p-2 rounded-xl border border-blue-100/50 group">
                            <span className="text-[10px] font-bold text-blue-600 mt-1.5 w-6 shrink-0">EN</span>
                            <p className="text-slate-900 font-medium text-lg leading-relaxed flex-1">{sentence.en}</p>
                            <button 
                              onClick={() => speak(sentence.en)}
                              className="p-2 bg-white shadow-sm hover:bg-blue-600 hover:text-white rounded-full text-blue-600 transition-all"
                              title="Listen to this sentence"
                            >
                              <Volume2 size={16} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              ))
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Floating Action Button for Clearing History */}
      {history.length > 0 && (
        <button
          onClick={clearHistory}
          className="fixed bottom-6 right-6 p-4 bg-white border border-slate-200 rounded-full shadow-lg text-slate-400 hover:text-red-500 hover:border-red-200 transition-all z-20"
          title="Clear History"
        >
          <Trash2 size={24} />
        </button>
      )}
    </div>
  );
}
