import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSignOut, useUserData } from '@nhost/react';
import { Mic, MicOff, LogOut, RefreshCw, Copy, Check, AlertTriangle, User } from 'lucide-react';

type RecordingStatus = 'Idle' | 'Connecting' | 'Listening' | 'Stopped' | 'Error';

export const Dashboard: React.FC = () => {
  const user = useUserData();
  const { signOut } = useSignOut();
  const navigate = useNavigate();

  const [status, setStatus] = useState<RecordingStatus>('Idle');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [finalizedTranscripts, setFinalizedTranscripts] = useState<string[]>([]);
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);

  const socketRef = useRef<WebSocket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Auto scroll to bottom of transcripts
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [finalizedTranscripts, interimTranscript]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanupRecording();
    };
  }, []);

  const handleLogout = async () => {
    cleanupRecording();
    await signOut();
    navigate('/login');
  };

  const cleanupRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {
        console.error('Error stopping MediaRecorder:', e);
      }
    }
    mediaRecorderRef.current = null;

    if (socketRef.current) {
      try {
        socketRef.current.close();
      } catch (e) {
        console.error('Error closing WebSocket:', e);
      }
    }
    socketRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  const startRecording = async () => {
    setErrorMsg('');
    setInterimTranscript('');
    setStatus('Connecting');

    const apiKey = import.meta.env.VITE_DEEPGRAM_API_KEY;
    if (!apiKey || apiKey === 'your-deepgram-api-key') {
      setStatus('Error');
      setErrorMsg('Deepgram API Key is missing or invalid. Please check your .env file.');
      return;
    }

    try {
      // 1. Request microphone access
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 16000,
        },
      });
      streamRef.current = stream;

      // 2. Determine support codecs
      let mimeType = 'audio/webm;codecs=opus';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        if (MediaRecorder.isTypeSupported('audio/webm')) {
          mimeType = 'audio/webm';
        } else if (MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')) {
          mimeType = 'audio/ogg;codecs=opus';
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          mimeType = 'audio/mp4';
        } else {
          mimeType = ''; // Let browser choose
        }
      }

      // 3. Open WebSocket to Deepgram
      const wsUrl = 'wss://api.deepgram.com/v1/listen?model=nova-2&smart_format=true&interim_results=true&punctuate=true&endpointing=300&vad_events=true&language=en';
      const socket = new WebSocket(wsUrl, ['token', apiKey]);
      socketRef.current = socket;

      socket.onopen = () => {
        setStatus('Listening');
        
        // 4. Start MediaRecorder after socket is open
        try {
          const options = mimeType ? { mimeType } : undefined;
          const mediaRecorder = new MediaRecorder(stream, options);
          mediaRecorderRef.current = mediaRecorder;

          mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0 && socket.readyState === WebSocket.OPEN) {
              socket.send(event.data);
            }
          };

          mediaRecorder.onstop = () => {
            console.log('MediaRecorder stopped');
          };

          mediaRecorder.start(250); // Send chunks every 250ms
        } catch (err: any) {
          console.error('Failed to start MediaRecorder:', err);
          setStatus('Error');
          setErrorMsg(`Failed to initialize recorder: ${err.message || err}`);
          cleanupRecording();
        }
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          const transcript = data.channel?.alternatives?.[0]?.transcript;
          if (transcript) {
            if (data.is_final) {
              setFinalizedTranscripts((prev) => [...prev, transcript]);
              setInterimTranscript('');
            } else {
              setInterimTranscript(transcript);
            }
          }
        } catch (e) {
          console.error('Error parsing WebSocket message:', e);
        }
      };

      socket.onerror = (event) => {
        console.error('WebSocket error:', event);
        setStatus('Error');
        setErrorMsg('Deepgram WebSocket connection error.');
        cleanupRecording();
      };

      socket.onclose = (event) => {
        console.log('WebSocket closed:', event);
        setStatus((prev) => (prev === 'Listening' || prev === 'Connecting' ? 'Stopped' : prev));
        cleanupRecording();
      };

    } catch (err: any) {
      console.error('Microphone access denied or error:', err);
      setStatus('Error');
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setErrorMsg('Microphone access denied. Please allow microphone permissions in your browser.');
      } else {
        setErrorMsg(`Failed to access microphone: ${err.message || err}`);
      }
      cleanupRecording();
    }
  };

  const stopRecording = () => {
    cleanupRecording();
    setStatus('Stopped');
    setInterimTranscript('');
  };

  const toggleRecording = () => {
    if (status === 'Listening' || status === 'Connecting') {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const copyToClipboard = () => {
    const fullText = finalizedTranscripts.join(' ');
    if (!fullText) return;
    navigator.clipboard.writeText(fullText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const clearTranscript = () => {
    setFinalizedTranscripts([]);
    setInterimTranscript('');
  };

  return (
    <div className="dashboard-container">
      {/* Navigation Header */}
      <header className="dashboard-header">
        <div className="nav-brand">
          <Mic className="brand-logo" size={24} />
          <h2>DeepTranscribe</h2>
        </div>
        <div className="nav-user">
          <div className="user-info">
            <User size={16} />
            <span>{user?.email}</span>
          </div>
          <button onClick={handleLogout} className="btn btn-secondary btn-sm">
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="dashboard-content">
        <div className="dashboard-grid">
          {/* Controls Card */}
          <div className="card control-card">
            <h3>Speech to Text Controls</h3>
            <p className="card-description">
              Click the button below to start transcribing your speech in real-time.
            </p>

            <div className="status-container">
              <span className="status-label">Status:</span>
              <span className={`status-badge status-${status.toLowerCase()}`}>
                {status === 'Listening' && <span className="pulse-indicator"></span>}
                {status}
              </span>
            </div>

            <button
              onClick={toggleRecording}
              className={`btn btn-large btn-block ${
                status === 'Listening' || status === 'Connecting' ? 'btn-danger' : 'btn-primary'
              }`}
            >
              {status === 'Listening' || status === 'Connecting' ? (
                <>
                  <MicOff size={22} />
                  <span>Stop Recording</span>
                </>
              ) : (
                <>
                  <Mic size={22} />
                  <span>Start Recording</span>
                </>
              )}
            </button>

            {status === 'Error' && (
              <div className="alert alert-error mt-4">
                <AlertTriangle size={18} className="alert-icon" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Transcript Display Card */}
          <div className="card transcript-card">
            <div className="transcript-header">
              <h3>Live Transcript</h3>
              <div className="transcript-actions">
                <button
                  onClick={copyToClipboard}
                  disabled={finalizedTranscripts.length === 0}
                  className="btn btn-secondary btn-sm"
                  title="Copy Transcript"
                >
                  {copied ? <Check size={16} className="text-success" /> : <Copy size={16} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  onClick={clearTranscript}
                  disabled={finalizedTranscripts.length === 0 && !interimTranscript}
                  className="btn btn-secondary btn-sm"
                  title="Clear Transcript"
                >
                  <RefreshCw size={16} />
                  <span>Clear</span>
                </button>
              </div>
            </div>

            <div className="transcript-output">
              {finalizedTranscripts.length === 0 && !interimTranscript ? (
                <div className="empty-transcript">
                  <p>Your transcription will appear here in real-time once you start recording.</p>
                </div>
              ) : (
                <div className="transcript-log">
                  {finalizedTranscripts.map((text, index) => (
                    <span key={index} className="transcript-final">
                      {text}{' '}
                    </span>
                  ))}
                  {interimTranscript && (
                    <span className="transcript-interim">
                      {interimTranscript}
                    </span>
                  )}
                  <div ref={transcriptEndRef} />
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
