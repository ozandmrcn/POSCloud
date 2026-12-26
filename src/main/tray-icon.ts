import { deflateSync } from 'node:zlib'
import { nativeImage, type NativeImage } from 'electron'
import { STATUS_TONES, type ConnectionStatus, type StatusTone } from '../shared/connection-status'

const SIZE = 16

const TONE_COLORS: Record<StatusTone, [number, number, number]> = {
  success: [21, 128, 61],
  warning: [180, 83, 9],
  danger: [185, 28, 28],
}

export function createStatusIcon(status: ConnectionStatus): NativeImage {
  const [red, green, blue] = TONE_COLORS[STATUS_TONES[status]]
  const pixels = Buffer.alloc(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = x - (SIZE - 1) / 2
      const dy = y - (SIZE - 1) / 2
      const distance = Math.sqrt(dx * dx + dy * dy)
      let alpha = 0
      if (distance <= 5.5) alpha = 255
      else if (distance < 6.5) alpha = Math.round(255 * (6.5 - distance))
      const index = (y * SIZE + x) * 4
      pixels[index] = red
      pixels[index + 1] = green
      pixels[index + 2] = blue
      pixels[index + 3] = alpha
    }
  }
  return nativeImage.createFromBuffer(encodePng(pixels, SIZE, SIZE))
}

function encodePng(rgb: Buffer, width: number, height: number): Buffer {
  const stride = width * 4
  const raw = Buffer.alloc(height * (stride + 1))
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeBytes = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])))
  return Buffer.concat([length, typeBytes, data, crc])
}

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}
