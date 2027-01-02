import assert from 'node:assert/strict';
import { join } from 'node:path';

import {
  qwen3VoiceReferencePaths,
  validateQwen3ReferenceAudio,
  validateQwen3ReferenceTranscript,
} from './qwen3-voice-reference.ts';

function float32StereoWav(sampleRate: number): Buffer {
  const values = [0, 0.25, -0.25, 0.5, 0.125, -0.125, 0.75, -0.75];
  const audio = Buffer.alloc(values.length * 4);
  values.forEach((value, index) => audio.writeFloatLE(value, index * 4));
  const wav = Buffer.alloc(44 + audio.length);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVE', 8, 'ascii');
  wav.write('fmt ', 12, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(3, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 8, 28);
  wav.writeUInt16LE(8, 32);
  wav.writeUInt16LE(32, 34);
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(audio.length, 40);
  audio.copy(wav, 44);
  return wav;
}

const paths = qwen3VoiceReferencePaths('C:/OpenChatCutData');
assert.equal(paths.directory, join('C:/OpenChatCutData', 'voice-references'));
assert.equal(paths.audio, join('C:/OpenChatCutData', 'voice-references', 'reference.wav'));
assert.equal(paths.transcript, join('C:/OpenChatCutData', 'voice-references', 'reference.txt'));

const wav = float32StereoWav(48_000);
assert.equal(validateQwen3ReferenceAudio(wav), 48_000);
assert.throws(() => validateQwen3ReferenceAudio(Buffer.alloc(0)), /non-empty/);
assert.throws(() => validateQwen3ReferenceAudio(Buffer.from('not a wav')), /RIFF\/WAVE/);

assert.equal(validateQwen3ReferenceTranscript(Buffer.from(' reference words \n', 'utf8')), 'reference words');
assert.throws(() => validateQwen3ReferenceTranscript(Buffer.alloc(0)), /empty/);
assert.throws(() => validateQwen3ReferenceTranscript(Buffer.from([0xff, 0xfe, 0xfd])), /UTF-8/);
assert.throws(() => validateQwen3ReferenceTranscript(Buffer.from(' '.repeat(50_001))), /50000 bytes/);

console.log('qwen3-voice-reference verification passed');
