// Voice: the phone reads cards out loud and listens to your answer.
// Both run on the device's own speech engine, so they cost nothing and need no account.

export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Reads text out loud, cutting off anything still being read. */
export function speak(text: string) {
  if (!canSpeak || !text.trim()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (canSpeak) window.speechSynthesis.cancel();
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const RecognitionCtor: (new () => Recognition) | undefined =
  typeof window !== 'undefined' ? (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition : undefined;

export const canListen = !!RecognitionCtor;

/**
 * Listens once and reports what it hears as you talk. Returns a stop function.
 * `onText` gets the full transcript so far; `onDone` runs when listening ends, with an error message if it failed.
 */
export function listen(onText: (text: string) => void, onDone: (error?: string) => void): () => void {
  if (!RecognitionCtor) {
    onDone('This browser cannot listen. Use the microphone on your keyboard to dictate.');
    return () => {};
  }
  stopSpeaking();
  const r = new RecognitionCtor();
  r.lang = navigator.language || 'en-US';
  r.interimResults = true;
  r.continuous = false;
  let failed: string | undefined;
  r.onresult = (e: any) => {
    let text = '';
    for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
    onText(text);
  };
  r.onerror = (e: any) => {
    failed = e.error === 'not-allowed' || e.error === 'service-not-allowed'
      ? 'Microphone access is off. Allow it for this app in your phone settings, or use the microphone on your keyboard.'
      : 'Could not hear that. Try again, or use the microphone on your keyboard.';
  };
  r.onend = () => onDone(failed);
  try {
    r.start();
  } catch {
    onDone('Could not start listening. Use the microphone on your keyboard to dictate.');
  }
  return () => r.stop();
}
