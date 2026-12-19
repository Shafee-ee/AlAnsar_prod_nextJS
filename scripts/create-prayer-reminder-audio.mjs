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
  const samples = new Float32Array(Math.floor(SAMPLE_RATE * 1.25));
  const notes = [
    { start: 0, hz: 659.25, duration: 0.32 },
    { start: 0.28, hz: 783.99, duration: 0.34 },
    { start: 0.58, hz: 987.77, duration: 0.55 },
  ];
  for (let index = 0; index < samples.length; index += 1) {
    const time = index / SAMPLE_RATE;
    for (const note of notes) {
      const elapsed = time - note.start;
      if (elapsed < 0 || elapsed >= note.duration) continue;
      const attack = Math.min(1, elapsed / 0.012);
      const release = Math.min(1, (note.duration - elapsed) / 0.09);
      const envelope = Math.min(attack, release) * Math.exp(-elapsed * 1.2);
      samples[index] += Math.sin(2 * Math.PI * note.hz * elapsed) * envelope * 0.22;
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
writeFileSync(`${androidRaw}/prayer_silence.wav`, makeSilence());
