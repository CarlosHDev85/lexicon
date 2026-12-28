import AVFoundation
import Speech

@MainActor
final class Voice {
    private var session: Int?
    private var engine: AVAudioEngine?
    private var task: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    var report: ((JSON) -> Void)?

    func start(_ id: Int) async throws {
        stop()
        session = id
        guard await AVCaptureDevice.requestAccess(for:.audio), session == id else { throw Failure.permission }
        let permission = await withCheckedContinuation { resume in
            SFSpeechRecognizer.requestAuthorization { resume.resume(returning:$0) }
        }
        guard session == id, permission == .authorized else { throw Failure.permission }
        let candidates = ["es-MX","es-ES","es-US"].compactMap { SFSpeechRecognizer(locale:Locale(identifier:$0)) }
        guard let local = candidates.first(where:{ $0.isAvailable && $0.supportsOnDeviceRecognition })
        else { throw Failure.unavailable }
        recognizer = local
        try recognize(id)
    }

    private func recognize(_ id: Int) throws {
        guard let recognizer, session == id else { throw Failure.unavailable }
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.requiresOnDeviceRecognition = true
        request.shouldReportPartialResults = false
        let device = AVAudioEngine()
        let input = device.inputNode
        let format = input.outputFormat(forBus:0)
        guard format.sampleRate > 0, format.channelCount > 0 else { throw Failure.unavailable }
        input.installTap(onBus:0, bufferSize:1024, format:format) { buffer,_ in request.append(buffer) }
        engine = device
        device.prepare()
        do { try device.start() } catch { stop(); throw error }
        task = recognizer.recognitionTask(with:request) { [weak self, weak device] result, error in
            guard result?.isFinal == true || error != nil else { return }
            let text = result?.bestTranscription.formattedString
            let silence = (error as NSError?)?.code == 1110
            Task { @MainActor in
                guard let self, self.session == id, let device, self.engine === device else { return }
                self.endPhrase()
                if let text, !text.isEmpty { self.report?(["session":id,"text":text]) }
                do {
                    guard text != nil || silence else { throw Failure.unavailable }
                    try self.recognize(id)
                } catch {
                    self.stop()
                    self.report?(["session":id,"failed":true])
                }
            }
        }
    }

    private func endPhrase() {
        engine?.stop()
        engine?.inputNode.removeTap(onBus:0)
        engine = nil
        task?.cancel()
        task = nil
    }

    func stop(_ id: Int? = nil) {
        guard id == nil || session == id else { return }
        session = nil
        endPhrase()
        recognizer = nil
    }
}
