class PCM extends AudioWorkletProcessor {
  buffer = new Float32Array(2048)
  size = 0
  process([input]) {
    if (!input[0]) return true
    for (const sample of input[0]) {
      this.buffer[this.size++] = sample
      if (this.size === this.buffer.length) {
        this.port.postMessage(this.buffer)
        this.size = 0
      }
    }
    return true
  }
}
registerProcessor('pcm', PCM)
