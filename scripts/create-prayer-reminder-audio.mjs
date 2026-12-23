import { mkdirSync, writeFileSync } from "node:fs";

const SAMPLE_RATE = 22_050;

function wavFromSamples(samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let index = 0; index < samples.length; index += 1) data.writeInt16LE(Math.max(-1, Math.min(1, samples[index])) * 32_767, index * 2);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

function makeChime() {
  const samples = new Float32Array(Math.floor(SAMPLE_RATE * 0.9));
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / SAMPLE_RATE;
    const attack = Math.min(1, time / 0.018);
    const release = Math.min(1, (0.9 - time) / 0.18);
    const envelope = Math.max(0, Math.min(attack, release)) * Math.exp(-time * 2.4);
    // One soft, stable tone with a weak upper partial; no tune or sequence.
    samples[index] = (Math.sin(2 * Math.PI * 740 * time) + Math.sin(2 * Math.PI * 1480 * time) * 0.12) * envelope * 0.19;
  }
  return wavFromSamples(samples);
}

function makeTraditionalChime() {
  const duration = 1.35;
  const samples = new Float32Array(Math.floor(SAMPLE_RATE * duration));
  const strikes = [{ start: 0, hz: 690, partial: 2.71, length: 0.76 }, { start: 0.38, hz: 690, partial: 2.37, length: 0.88 }];
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / SAMPLE_RATE;
    for (const strike of strikes) {
      const elapsed = time - strike.start;
      if (elapsed < 0 || elapsed >= strike.length) continue;
      const attack = Math.min(1, elapsed / 0.008);
      const release = Math.min(1, (strike.length - elapsed) / 0.12);
      const envelope = Math.max(0, Math.min(attack, release)) * Math.exp(-elapsed * 1.65);
      const bell = Math.sin(2 * Math.PI * strike.hz * elapsed) + 0.28 * Math.sin(2 * Math.PI * strike.hz * strike.partial * elapsed);
      samples[index] += bell * envelope * 0.14;
    }
  }
  return wavFromSamples(samples);
}

function makeSilence() {
  return wavFromSamples(new Float32Array(SAMPLE_RATE));
}

const publicAudio = "public/audio";
const androidRaw = "android/app/src/main/res/raw";
mkdirSync(publicAudio, { recursive: true });
mkdirSync(androidRaw, { recursive: true });
writeFileSync(`${publicAudio}/gentle-chime.wav`, makeChime());
writeFileSync(`${androidRaw}/gentle_chime.wav`, makeChime());
writeFileSync(`${androidRaw}/traditional_chime.wav`, makeTraditionalChime());
writeFileSync(`${publicAudio}/traditional-chime.wav`, makeTraditionalChime());
// Capacitor's iOS local notification sound resolver looks for custom files by
// their bundle-root filename; keep matching copies ready without creating an iOS project.
writeFileSync("public/prayer-gentle-chime.wav", makeChime());
writeFileSync("public/prayer-traditional-chime.wav", makeTraditionalChime());
writeFileSync(`${androidRaw}/prayer_silence.wav`, makeSilence());
