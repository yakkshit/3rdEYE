import { useEffect, useState } from "react";

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

const TARGET_SAMPLE_RATE = 16000;
const VAD_RMS_THRESHOLD = 0.004;
const MAX_CHUNK_SAMPLES = TARGET_SAMPLE_RATE * 3;
const MIN_SPEECH_SAMPLES = TARGET_SAMPLE_RATE * 0.35;
const SILENCE_FLUSH_MS = 650;

/**
 * Real-time voice capture hook combining Web Audio VAD (16kHz mono WAV chunks
 * routed to Whisper / Gemini / OpenAI transcription in the main process) with
 * Web Speech interim recognition when supported.
 */
export function useVoiceContext(
  enabled: boolean,
  onTranscript?: (phrase: string) => void
): { listening: boolean; lastPhrase: string; micError: string } {
  const [listening, setListening] = useState(false);
  const [lastPhrase, setLastPhrase] = useState("");
  const [micError, setMicError] = useState("");

  useEffect(() => {
    if (!enabled || !window.thirdEye) {
      setListening(false);
      return;
    }

    const unsubMainTranscript = window.thirdEye.onTranscript?.((phrase) => {
      if (phrase) {
        setLastPhrase(phrase);
        onTranscript?.(phrase);
      }
    });

    let stopped = false;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    let processor: ScriptProcessorNode | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let resumeTimer: ReturnType<typeof setInterval> | null = null;

    // Start Web Audio VAD + 16kHz WAV chunking for Whisper/Cloud transcription
    const startVadAudio = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        setMicError("");
        audioCtx = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE });
        if (audioCtx.state === "suspended") {
          await audioCtx.resume().catch(() => {});
        }
        resumeTimer = setInterval(() => {
          if (audioCtx && audioCtx.state === "suspended") {
            void audioCtx.resume().catch(() => {});
          }
        }, 2000);

        source = audioCtx.createMediaStreamSource(stream);
        processor = audioCtx.createScriptProcessor(4096, 1, 1);

        let chunks: Float32Array[] = [];
        let totalSamples = 0;
        let speechSamples = 0;
        let lastSpeechAt = 0;

        const flushAudio = () => {
          if (speechSamples >= MIN_SPEECH_SAMPLES && totalSamples > 0) {
            const wavBase64 = encodeWavBase64(chunks, totalSamples, TARGET_SAMPLE_RATE);
            void window.thirdEye?.sendAudioChunk(wavBase64);
            void window.thirdEye?.pushFriendAudioChunk(wavBase64);
          }
          chunks = [];
          totalSamples = 0;
          speechSamples = 0;
        };

        processor.onaudioprocess = (e) => {
          if (stopped) return;
          const input = e.inputBuffer.getChannelData(0);
          let sumSq = 0;
          for (let i = 0; i < input.length; i++) {
            const s = input[i] ?? 0;
            sumSq += s * s;
          }
          const rms = Math.sqrt(sumSq / input.length);
          const now = Date.now();

          if (rms >= VAD_RMS_THRESHOLD) {
            lastSpeechAt = now;
            speechSamples += input.length;
            chunks.push(new Float32Array(input));
            totalSamples += input.length;
          } else if (totalSamples > 0) {
            chunks.push(new Float32Array(input));
            totalSamples += input.length;
            if (now - lastSpeechAt >= SILENCE_FLUSH_MS) {
              flushAudio();
              return;
            }
          }

          if (totalSamples >= MAX_CHUNK_SAMPLES) {
            flushAudio();
          }
        };

        source.connect(processor);
        processor.connect(audioCtx.destination);
        setListening(true);
      } catch (err) {
        setMicError(
          err instanceof Error
            ? `Mic blocked: ${err.message}`
            : "Microphone access denied — enable in System Settings."
        );
      }
    };

    void startVadAudio();

    // Optional Web Speech API fast path when supported by the runtime
    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ??
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).webkitSpeechRecognition;

    let recognition: SpeechRecognitionLike | null = null;
    if (SpeechCtor) {
      recognition = new SpeechCtor();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = "en-US";

      recognition.onresult = (event) => {
        const lastIdx = event.results.length - 1;
        const item = event.results[lastIdx]?.[0];
        if (item?.transcript) {
          const clean = item.transcript.trim();
          setLastPhrase(clean);
          onTranscript?.(clean);
          void window.thirdEye?.appendTranscript(clean);
        }
      };

      recognition.onerror = () => {
        // VAD audio pipeline remains active even if Web Speech fails
      };

      recognition.onend = () => {
        if (!stopped && recognition) {
          try {
            recognition.start();
          } catch {
            // ignore restart error
          }
        }
      };

      try {
        recognition.start();
      } catch {
        // ignore Web Speech init error
      }
    }

    return () => {
      stopped = true;
      setListening(false);
      if (resumeTimer) clearInterval(resumeTimer);
      unsubMainTranscript?.();
      try {
        processor?.disconnect();
        source?.disconnect();
        void audioCtx?.close();
        stream?.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore audio teardown errors
      }
      try {
        recognition?.stop();
      } catch {
        // ignore stop errors
      }
    };
  }, [enabled]);

  return { listening, lastPhrase, micError };
}

function encodeWavBase64(
  chunks: Float32Array[],
  totalSamples: number,
  sampleRate: number
): string {
  const byteLength = 44 + totalSamples * 2;
  const buffer = new ArrayBuffer(byteLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const clamped = Math.max(-1, Math.min(1, chunk[i] ?? 0));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}
