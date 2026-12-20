import AVFAudio
import SwiftUI

extension View {
    func televisionSounds(room: Room, clock: RoomQuestionClock?, enabled: Bool) -> some View {
        modifier(TelevisionSounds(room: room, clock: clock, enabled: enabled))
    }
}

private struct TelevisionSounds: ViewModifier {
    // Tallies, votes and the host's private feedback cannot trigger playback.
    struct Event: Equatable {
        let code: String
        let game, index, lobbyCount: Int
        let phase: Room.Phase
        let active: Bool
    }

    let room: Room
    let clock: RoomQuestionClock?
    let enabled: Bool
    @Environment(\.scenePhase) private var phase
    @State private var speaker = TelevisionSpeaker()
    @State private var previous: Event?
    @State private var lastJoin: ContinuousClock.Instant?

    func body(content: Content) -> some View {
        let event = Event(code: room.code, game: room.gameNumber, index: room.index,
                          lobbyCount: room.phase == .lobby ? room.players.count : 0,
                          phase: room.phase, active: enabled && phase == .active)
        content
            .task(id: event) {
                guard !Task.isCancelled else { return }
                let old = previous
                previous = event
                guard event.active else { await speaker.stop(); return }
                if old?.code != event.code {
                    if event.phase == .lobby { await speaker.play([69, 76]) }
                } else if let old, old.active, old != event {
                    switch event.phase {
                    case .lobby:
                        if old.phase == .lobby, old.game == event.game, event.lobbyCount > old.lobbyCount,
                           lastJoin.map({ $0.duration(to: .now) > .milliseconds(450) }) ?? true {
                            lastJoin = .now
                            await speaker.play([76, 81], duration: 0.18, step: 0.065, volume: 0.075)
                        }
                    case .question: await speaker.play([62, 69, 74])
                    case .reveal: await speaker.play([74, 78, 81], duration: 0.36, step: 0.065)
                    case .finished: await speaker.play([62, 66, 69, 74, 73, 76, 81], duration: 0.52, step: 0.12)
                    }
                }
                guard event.phase == .question, let clock else { return }
                for second in [3, 2, 1] {
                    let tick = clock.deadline.advanced(by: .seconds(-second))
                    guard tick > .now else { continue }
                    do { try await Task.sleep(until: tick, clock: .continuous) }
                    catch { return }
                    // Skip missed ticks after a suspension instead of playing a burst.
                    if tick.duration(to: .now) < .milliseconds(250) {
                        await speaker.play([second == 1 ? 81 : 74], duration: 0.12, volume: 0.068)
                    }
                }
            }
            .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.routeChangeNotification)) { _ in
                Task { await speaker.stopIfDisconnected() }
            }
            .onReceive(NotificationCenter.default.publisher(for: AVAudioSession.interruptionNotification)) { _ in
                Task { await speaker.stop() }
            }
            .onDisappear { Task { await speaker.stop() } }
    }
}

/// Short, local mallet cues matching the Cast receiver. Synthesis and audio
/// setup run off the UI thread. No continuously running engine or route override.
struct GameplayAudioToggle: View {
    @AppStorage("gameplaySound") private var on = true
    var body: some View {
        Toggle("Ljud i Mot alla och dueller", isOn: $on).tint(.accentPlum).font(.gameLabel(16))
    }
}

actor TelevisionSpeaker {
    private let personal: Bool
    init(personal: Bool = false) { self.personal = personal }

    private var player: AVAudioPlayer?

    private var connected: Bool {
        let outputs = AVAudioSession.sharedInstance().currentRoute.outputs
        if personal {
            return !outputs.isEmpty && outputs.allSatisfy { $0.portType != .airPlay && $0.portType != .HDMI }
        }
        return !outputs.isEmpty && outputs.allSatisfy { $0.portType == .airPlay || $0.portType == .HDMI }
    }

    func stopIfDisconnected() {
        if player != nil && !connected { stop() }
    }

    func stop() {
        player?.stop()
        player = nil
    }

    func play(_ notes: [Double], duration: Double = 0.26, step: Double = 0.085, volume: Double = 0.105) {
        guard !Task.isCancelled, connected else { return }
        let session = AVAudioSession.sharedInstance()
        do {
            // Mix with music and respect the silent switch. Leave any other
            // session category (for example recording) completely alone.
            if session.category == .soloAmbient { try session.setCategory(.ambient) }
            guard session.category == .ambient else { return }
            let clip = wave(notes, duration, step, volume)
            let next = try AVAudioPlayer(data: clip)
            guard !Task.isCancelled, connected else { return }
            stop()
            player = next
            next.play()
        } catch { stop() }
    }

    private func wave(_ notes: [Double], _ duration: Double, _ step: Double, _ volume: Double) -> Data {
        let rate = 24_000.0
        let attack = Int(0.006 * rate)
        let frames = Int((duration + step * Double(notes.count - 1)) * rate) + 1
        var mix = [Double](repeating: 0, count: frames)
        for (i, note) in notes.enumerated() {
            let start = Int(Double(i) * step * rate)
            let frequency = 440 * pow(2, (note - 69) / 12)
            for h in [1.0, 2.0] {
                let length = Int(rate * duration / h)
                let peak = volume / (h * h * h)
                let decay = pow(0.0001 / peak, 1 / Double(length - attack))
                let increment = 2 * Double.pi * frequency * h / rate
                var amplitude = peak
                for n in 0..<length {
                    let gain = n < attack ? peak * Double(n) / Double(attack) : amplitude
                    mix[start + n] += gain * sin(increment * Double(n))
                    if n >= attack { amplitude *= decay }
                }
            }
        }

        // PCM wave header and mono samples, all little-endian on iOS.
        let samples = mix.map { Int16(clamping: Int($0 * 32767)) }
        let bytes = UInt32(samples.count * 2)
        var data = Data("RIFF".utf8)
        withUnsafeBytes(of: bytes + 36) { data.append(contentsOf: $0) }
        data.append(contentsOf: "WAVEfmt ".utf8)
        withUnsafeBytes(of: UInt32(16)) { data.append(contentsOf: $0) }
        [UInt16(1), 1].withUnsafeBytes { data.append(contentsOf: $0) } // PCM, mono
        [UInt32(rate), UInt32(rate * 2)].withUnsafeBytes { data.append(contentsOf: $0) }
        [UInt16(2), 16].withUnsafeBytes { data.append(contentsOf: $0) } // bytes per frame, bits per sample
        data.append(contentsOf: "data".utf8)
        withUnsafeBytes(of: bytes) { data.append(contentsOf: $0) }
        samples.withUnsafeBytes { data.append(contentsOf: $0) }
        return data
    }
}
