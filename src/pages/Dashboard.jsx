import React, { useState, useEffect, useRef } from 'react';
import { useUserData, useSignOut } from '@nhost/react';

/**
 * VoiceFlow Main Dashboard.
 * Integrates browser MediaRecorder with Deepgram's streaming WebSockets API
 * to capture, stream, and transcribe speech in real time.
 */
export default function Dashboard() {
  const user = useUserData();
  const { signOut } = useSignOut();

  // Application session states
  const [isRecording, setIsRecording] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('Disconnected'); // 'Disconnected', 'Connecting', 'Connected', 'Error'
  const [completedTranscript, setCompletedTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [apiKeyWarning, setApiKeyWarning] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);

  // References to active media streams & socket streams
  const wsRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const transcriptEndRef = useRef(null);

  // Check Deepgram configuration on page mount
  const apiKey = (import.meta.env.VITE_DEEPGRAM_API_KEY || '').replace(/^["']|["']$/g, '');

  useEffect(() => {
    if (!apiKey) {
      setApiKeyWarning(true);
    }
  }, [apiKey]);

  // Keep transcript terminal scrolled to latest transcription lines
  useEffect(() => {
    if (transcriptEndRef.current) {
      transcriptEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [completedTranscript, interimTranscript]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecordingSession();
    };
  }, []);

  // Stops recording and releases all stream resources
  const stopRecordingSession = () => {
    // 1. Terminate browser MediaRecorder
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {
        console.error('Error stopping MediaRecorder:', e);
      }
      mediaRecorderRef.current = null;
    }

    // 2. Disable mic audio capture tracks (release hardware indicator light)
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (e) {
          console.error('Error stopping media track:', e);
        }
      });
      streamRef.current = null;
    }

    // 3. Terminate active Deepgram websocket
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.CONNECTING || wsRef.current.readyState === WebSocket.OPEN) {
        try {
          wsRef.current.close();
        } catch (e) {
          console.error('Error closing WebSocket:', e);
        }
      }
      wsRef.current = null;
    }

    setIsRecording(false);
    setConnectionStatus((prev) => (prev === 'Connected' ? 'Disconnected' : prev));
  };

  // Connects to Deepgram WebSocket and triggers browser MediaRecorder
  const startRecordingSession = async () => {
    if (!apiKey) {
      alert('Deepgram API Key is missing. Live speech-to-text requires setting VITE_DEEPGRAM_API_KEY in your env file.');
      return;
    }

    setConnectionStatus('Connecting');
    setInterimTranscript('');

    try {
      // 1. Capture microphone audio stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // 2. Instantiate connection to Deepgram's streaming endpoint (Nova-2 English India model)
      const url = 'wss://api.deepgram.com/v1/listen?model=nova-2&language=en-IN&interim_results=true&endpointing=300';
      
      // Deepgram allows credentials via WebSocket subprotocol parameters
      const socket = new WebSocket(url, ['token', apiKey]);
      wsRef.current = socket;

      socket.onopen = () => {
        setConnectionStatus('Connected');
        setIsRecording(true);

        // Determine optimal format container supported by user's browser
        let options = {};
        if (MediaRecorder.isTypeSupported('audio/webm')) {
          options = { mimeType: 'audio/webm' };
        } else if (MediaRecorder.isTypeSupported('audio/ogg')) {
          options = { mimeType: 'audio/ogg' };
        } else if (MediaRecorder.isTypeSupported('audio/wav')) {
          options = { mimeType: 'audio/wav' };
        }

        const recorder = new MediaRecorder(stream, options);
        mediaRecorderRef.current = recorder;

        // Stream captured microphone bytes to WebSocket at 250ms chunks
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0 && socket.readyState === WebSocket.OPEN) {
            socket.send(event.data);
          }
        };

        recorder.start(250);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          const transcript = data.channel?.alternatives?.[0]?.transcript || '';

          if (transcript) {
            if (data.is_final) {
              // Append final verified sentences
              setCompletedTranscript((prev) => prev + (prev ? ' ' : '') + transcript);
              setInterimTranscript('');
            } else {
              // Hold real-time interim guess results
              setInterimTranscript(transcript);
            }
          }
        } catch (err) {
          console.error('Error parsing transcript response message:', err);
        }
      };

      socket.onerror = (err) => {
        console.error('Deepgram Socket Connection Error:', err);
        setConnectionStatus('Error');
        stopRecordingSession();
      };

      socket.onclose = () => {
        setConnectionStatus((prev) => (prev === 'Error' ? 'Error' : 'Disconnected'));
        setIsRecording(false);
      };

    } catch (err) {
      console.error('Microphone capture device permission error:', err);
      setConnectionStatus('Error');
      stopRecordingSession();
      alert('Access to microphone was denied or connection errored. Verify input configurations.');
    }
  };

  const handleToggleRecording = () => {
    if (isRecording) {
      stopRecordingSession();
    } else {
      startRecordingSession();
    }
  };

  const handleCopyTranscript = () => {
    const text = completedTranscript + (interimTranscript ? ' ' + interimTranscript : '');
    if (!text) return;

    navigator.clipboard.writeText(text).then(() => {
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2000);
    });
  };

  const handleClearTranscript = () => {
    setCompletedTranscript('');
    setInterimTranscript('');
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col relative overflow-hidden">
      {/* Background gradients */}
      <div className="absolute top-[-30%] right-[-10%] w-[600px] h-[600px] rounded-full bg-indigo-900/10 blur-[130px] pointer-events-none"></div>
      <div className="absolute bottom-[-30%] left-[-10%] w-[600px] h-[600px] rounded-full bg-purple-900/10 blur-[130px] pointer-events-none"></div>

      {/* Header Bar */}
      <header className="border-b border-slate-900 bg-slate-950/60 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="h-9 w-9 flex items-center justify-center rounded-lg bg-indigo-600 text-white shadow-lg shadow-indigo-600/30">
              <svg className="h-5 w-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" x2="12" y1="19" y2="22" />
              </svg>
            </div>
            <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent">VoiceFlow</span>
          </div>

          <div className="flex items-center space-x-4">
            <div className="hidden sm:flex flex-col items-end">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Session Profile</span>
              <span className="text-sm text-slate-300 font-medium">{user?.email || 'Guest User'}</span>
            </div>
            <button
              onClick={() => {
                stopRecordingSession();
                signOut();
              }}
              className="flex items-center space-x-2 px-3.5 py-2 border border-slate-800 rounded-xl text-sm font-semibold text-slate-300 hover:text-white hover:bg-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-800"
            >
              <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 flex flex-col space-y-6 relative z-10">
        
        {/* API Warning alert if credentials missing */}
        {apiKeyWarning && (
          <div className="bg-amber-500/10 border border-amber-500/20 text-amber-400 rounded-xl p-4 text-sm flex items-start space-x-3 shadow-lg">
            <svg className="h-5 w-5 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div>
              <span className="font-semibold">Deepgram Key Warning:</span>
              <p className="mt-1 text-slate-300">
                The environment key `VITE_DEEPGRAM_API_KEY` is currently undefined. Live stream decoding will not work until you specify it in `.env`.
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          
          {/* Controls Console */}
          <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-between text-center space-y-6 shadow-xl">
            <div>
              <h2 className="text-xl font-bold text-white">Capture Session</h2>
              <p className="text-sm text-slate-400 mt-1">Control your recording stream here</p>
            </div>

            {/* Record / Stop pulsating buttons */}
            <div className="relative flex items-center justify-center h-44 w-44">
              {isRecording && (
                <>
                  <div className="absolute inset-0 bg-red-500/20 rounded-full animate-ping opacity-75"></div>
                  <div className="absolute inset-4 bg-red-500/10 rounded-full animate-pulse-slow"></div>
                </>
              )}
              <button
                onClick={handleToggleRecording}
                className={`h-28 w-28 rounded-full flex flex-col items-center justify-center shadow-2xl relative z-10 transition-all duration-300 focus:outline-none ${
                  isRecording
                    ? 'bg-red-600 hover:bg-red-500 text-white hover:scale-105 shadow-red-600/30'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white hover:scale-105 shadow-indigo-600/30'
                }`}
              >
                {isRecording ? (
                  <>
                    <svg className="h-8 w-8 animate-pulse" fill="currentColor" viewBox="0 0 24 24">
                      <rect x="6" y="6" width="12" height="12" rx="1.5" />
                    </svg>
                    <span className="text-[10px] uppercase font-bold tracking-widest mt-1.5">Stop</span>
                  </>
                ) : (
                  <>
                    <svg className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3z" />
                    </svg>
                    <span className="text-[10px] uppercase font-bold tracking-widest mt-1.5">Record</span>
                  </>
                )}
              </button>
            </div>

            {/* Connection state banner */}
            <div className="w-full bg-slate-900/60 rounded-xl px-4 py-3 border border-slate-900/80 flex items-center justify-between text-sm">
              <span className="text-slate-400 font-medium">Status</span>
              <div className="flex items-center space-x-2">
                <span className={`h-2.5 w-2.5 rounded-full ${
                  connectionStatus === 'Connected' ? 'bg-emerald-500 animate-pulse' :
                  connectionStatus === 'Connecting' ? 'bg-amber-500 animate-pulse' :
                  connectionStatus === 'Error' ? 'bg-red-500' : 'bg-slate-500'
                }`} />
                <span className={`font-semibold ${
                  connectionStatus === 'Connected' ? 'text-emerald-400' :
                  connectionStatus === 'Connecting' ? 'text-amber-400' :
                  connectionStatus === 'Error' ? 'text-red-400' : 'text-slate-300'
                }`}>{connectionStatus}</span>
              </div>
            </div>
          </div>

          {/* Transcription Dashboard */}
          <div className="md:col-span-2 flex flex-col bg-slate-900/25 border border-slate-900 rounded-2xl h-[500px] overflow-hidden shadow-xl">
            <div className="border-b border-slate-900 bg-slate-950/40 px-5 py-4 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="h-2.5 w-2.5 rounded-full bg-indigo-500"></div>
                <h3 className="font-bold text-white text-sm uppercase tracking-wider">Live Transcript</h3>
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleCopyTranscript}
                  disabled={!completedTranscript && !interimTranscript}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-slate-800 text-xs font-semibold text-white rounded-lg transition flex items-center space-x-1.5 focus:outline-none"
                >
                  {copyFeedback ? (
                    <>
                      <svg className="h-3.5 w-3.5 text-emerald-400" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                      </svg>
                      <span className="text-emerald-400 font-bold">Copied!</span>
                    </>
                  ) : (
                    <>
                      <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 7.5V6.108c0-1.135.845-2.098 1.976-2.192.373-.03.748-.057 1.123-.08M15.75 18H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08M15.75 18.75v-1.875a3.375 3.375 0 00-3.375-3.375h-1.5a1.125 1.125 0 01-1.125-1.125v-1.5A3.375 3.375 0 006.375 7.5H5.25m11.9-3.664A2.251 2.251 0 0015 2.25h-1.5a2.251 2.251 0 00-2.15 1.586m5.8 0c.065.21.1.433.1.664v.75h-6V4.5c0-.231.035-.454.1-.664M6.75 7.5H4.875c-.621 0-1.125.504-1.125 1.125v12c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V16.5a9 9 0 00-9-9z" />
                      </svg>
                      <span>Copy</span>
                    </>
                  )}
                </button>
                <button
                  onClick={handleClearTranscript}
                  disabled={!completedTranscript && !interimTranscript}
                  className="px-3 py-1.5 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:bg-slate-950 disabled:opacity-30 disabled:hover:bg-slate-900 text-xs font-semibold text-slate-300 rounded-lg transition flex items-center space-x-1.5 focus:outline-none"
                >
                  <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0" />
                  </svg>
                  <span>Clear</span>
                </button>
              </div>
            </div>

            {/* Transcript canvas area */}
            <div className="flex-1 bg-white p-6 overflow-y-auto text-base leading-relaxed relative">
              {(!completedTranscript && !interimTranscript) ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 p-6 pointer-events-none">
                  <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
                    <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />
                    </svg>
                  </div>
                  <p className="text-sm font-semibold uppercase tracking-wider text-slate-400">Awaiting audio input</p>
                  <p className="text-xs text-slate-400 mt-1 text-center">Click "Record" and begin speaking. Transcription renders live here.</p>
                </div>
              ) : (
                <div className="whitespace-pre-wrap select-text pr-2 text-slate-950">
                  {/* Completed Verified transcript block */}
                  <span className="text-slate-900 font-medium">{completedTranscript}</span>
                  
                  {/* Active Interim real-time block */}
                  {interimTranscript && (
                    <span className="text-slate-400 font-medium italic animate-pulse">
                      {' '}{interimTranscript}
                    </span>
                  )}
                </div>
              )}
              <div ref={transcriptEndRef} />
            </div>

            {/* Model Info bar */}
            <div className="bg-slate-950/40 border-t border-slate-900 px-5 py-3.5 text-xs text-slate-400 flex items-center justify-between shrink-0">
              <span className="font-semibold uppercase tracking-wider text-[10px]">Model: Nova-2 (Live Speech-to-Text)</span>
              <span className="font-medium text-slate-500">Locale: English (India)</span>
            </div>
          </div>
        </div>

        {/* How it works Information Panel */}
        <div className="glass-panel p-6 rounded-2xl shadow-lg">
          <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center space-x-2">
            <svg className="h-4 w-4 text-indigo-400 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 111.063.852l-.708 2.836a.75.75 0 001.063.852l.041-.028M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>How it works</span>
          </h4>
          <ul className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-400">
            <li className="flex items-start space-x-2">
              <span className="h-5 w-5 shrink-0 flex items-center justify-center rounded bg-slate-900 border border-slate-800 text-indigo-400 font-bold">1</span>
              <span><strong>Authorize Access:</strong> Grant browser microphone permission when starting a session to record audio chunks.</span>
            </li>
            <li className="flex items-start space-x-2">
              <span className="h-5 w-5 shrink-0 flex items-center justify-center rounded bg-slate-900 border border-slate-800 text-indigo-400 font-bold">2</span>
              <span><strong>WebSocket Stream:</strong> The application opens an active WebSocket connection to stream raw audio directly to Deepgram.</span>
            </li>
            <li className="flex items-start space-x-2">
              <span className="h-5 w-5 shrink-0 flex items-center justify-center rounded bg-slate-900 border border-slate-800 text-indigo-400 font-bold">3</span>
              <span><strong>Real-time Update:</strong> Interim guesses are pulsed in gray, while final sentences lock in dark text as processing finishes.</span>
            </li>
          </ul>
        </div>

      </main>
    </div>
  );
}
