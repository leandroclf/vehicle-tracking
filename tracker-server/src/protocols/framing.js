const MAX_BUFFER_BYTES = 64 * 1024;

class FrameError extends Error {}

/** Cada extrator devolve { skip } para descartar bytes, { size } para um quadro, ou null se faltam dados. */
const extractors = {
  teltonika(buffer) {
    if (buffer[0] === 0xff) return { skip: 1 }; // keepalive
    if (buffer.length < 2) return null;
    if (buffer[0] !== 0) throw new FrameError('preâmbulo Teltonika inválido');
    if (buffer[1] !== 0) {
      if (buffer[1] > 17) throw new FrameError('tamanho de IMEI inválido');
      return { size: 2 + buffer[1] };
    }
    if (buffer.length < 8) return null;
    if (buffer.readUInt32BE(0) !== 0) throw new FrameError('preâmbulo Teltonika inválido');
    return { size: 12 + buffer.readUInt32BE(4) };
  },

  queclink(buffer) {
    if ([0x00, 0x0a, 0x0d].includes(buffer[0])) return { skip: 1 };
    if (buffer[0] !== 0x2b) throw new FrameError('início de mensagem Queclink inválido');
    const end = buffer.indexOf(0x24);
    return end === -1 ? null : { size: end + 1 };
  },

  concox(buffer) {
    if (buffer.length < 5) return null;
    const marker = buffer.readUInt16BE(0);
    if (marker === 0x7878) return { size: buffer[2] + 5 };
    if (marker === 0x7979) return { size: buffer.readUInt16BE(2) + 6 };
    throw new FrameError('início de pacote Concox inválido');
  },
};

/** Remonta quadros a partir de um fluxo TCP, que pode fragmentá-los ou agrupá-los. */
class FrameBuffer {
  constructor(protocol, maxBytes = MAX_BUFFER_BYTES) {
    this.extract = extractors[protocol];
    if (!this.extract) throw new Error(`Protocolo sem extrator: ${protocol}`);
    this.maxBytes = maxBytes;
    this.buffer = Buffer.alloc(0);
  }

  push(chunk) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    const frames = [];
    while (this.buffer.length > 0) {
      const found = this.extract(this.buffer);
      if (!found) break;
      if (found.skip) {
        this.buffer = this.buffer.subarray(found.skip);
        continue;
      }
      if (found.size > this.maxBytes) throw new FrameError('quadro excede o limite');
      if (this.buffer.length < found.size) break;
      frames.push(this.buffer.subarray(0, found.size));
      this.buffer = this.buffer.subarray(found.size);
    }
    if (this.buffer.length > this.maxBytes) throw new FrameError('buffer excede o limite');
    return frames;
  }
}

module.exports = { FrameBuffer, FrameError, MAX_BUFFER_BYTES };
