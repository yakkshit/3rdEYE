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

/**
 * Lightweight local voice-to-transcript hook using browser/Electron Web Speech
 * or microphone VAD, feeding finalized phrases into the rolling 3-min context window.
 */
export function useVoiceContext(
  enabled: boolean,
  onTranscript?: (phrase: string) => void
): { listening: boolean; lastPhrase: string } {
  const [listening, setListening] = useState(false);
  const [lastPhrase, setLastPhrase] = useState("");

  useEffect(() => {
    if (!enabled || !window.thirdEye) {
      setListening(false);
      return;
    }

    const SpeechCtor =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
        .SpeechRecognition ??
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => SpeechRecognitionLike;
        }
      ).webkitSpeechRecognition;

    if (!SpeechCtor) {
      setListening(false);
      return;
    }

    let stopped = false;
    const recognition = new SpeechCtor();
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
      setListening(false);
    };

    recognition.onend = () => {
      if (!stopped) {
        try {
          recognition.start();
        } catch {
          setListening(false);
        }
      }
    };

    try {
      recognition.start();
      setListening(true);
    } catch {
      setListening(false);
    }

    return () => {
      stopped = true;
      setListening(false);
      try {
        recognition.stop();
      } catch {
        // ignore stop errors
      }
    };
  }, [enabled]);

  return { listening, lastPhrase };
}
