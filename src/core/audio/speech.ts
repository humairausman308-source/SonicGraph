export function stopSpeech() {
  globalThis.speechSynthesis?.cancel();
}

export function speak(text: string, volume: number, rate: number): boolean {
  const synth = globalThis.speechSynthesis;
  if (!synth) return false;
  synth.cancel(); // newest message wins; speak() does not block
  const u = new SpeechSynthesisUtterance(text);
  u.volume = volume;
  u.rate = rate;
  synth.speak(u);
  return true;
}