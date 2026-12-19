import GoogleCastDynamic
import SwiftUI

enum Cast {
    static func configure() {
        guard !Settings.castID.isEmpty else { return }
        let criteria = GCKDiscoveryCriteria(applicationID: Settings.castID)
        let options = GCKCastOptions(discoveryCriteria: criteria)
        // The SDK dialog otherwise defaults to leaving the receiver running.
        options.stopReceiverApplicationWhenEndingSession = true
        GCKCastContext.setSharedInstanceWith(options)
    }

    static func chooseTV() {
        guard !Settings.castID.isEmpty else { return }
        let context = GCKCastContext.sharedInstance()
        context.discoveryManager.startDiscovery()
        context.presentCastDialog()
    }
}

// The receiver only gets the public room code and TV sound setting.
private final class RoomChannel: GCKCastChannel {
    private struct Message: Encodable {
        let code: String
        let sound: Bool
    }

    var onReady: (() -> Void)?

    override func didConnect() {
        super.didConnect()
        onReady?()
    }

    func send(code: String, sound: Bool) -> Bool {
        let room = Message(code: code, sound: sound)
        guard let data = try? JSONEncoder().encode(room),
              let message = String(data: data, encoding: .utf8) else { return false }
        var error: GCKError?
        return sendTextMessage(message, error: &error)
    }
}

/// Keep the Cast session independent of the quiz socket and the host's local screen.
final class RoomCast: NSObject, ObservableObject, GCKSessionManagerListener {
    enum State { case idle, connected, stopping }
    @Published private(set) var state = State.idle
    @Published var error: String?

    private lazy var manager = GCKCastContext.sharedInstance().sessionManager
    private weak var session: GCKCastSession?
    private weak var ending: GCKCastSession?
    private var channel: RoomChannel?
    private var code = ""
    private var sound = true
    private var attached = false

    func attach(code: String, sound: Bool) {
        self.code = code
        self.sound = sound
        attached = true
        manager.add(self)
        if let current = manager.currentCastSession { bind(current) }
    }

    func detach() {
        attached = false
        manager.remove(self)
        unbind()
    }

    private func unbind() {
        if let channel {
            channel.onReady = nil
            session?.remove(channel)
        }
        channel = nil
        session = nil
    }

    func update(code: String, sound: Bool) {
        guard code != self.code || sound != self.sound else { return }
        self.code = code
        self.sound = sound
        publish()
    }

    func stop() {
        guard state == .connected, let session,
              session === manager.currentCastSession, session !== ending else { return }
        // Block room updates immediately, even before the SDK delivers willEnd.
        ending = session
        state = .stopping
        error = nil
        if !manager.endSessionAndStopCasting(true) {
            if manager.currentCastSession === session && manager.hasConnectedCastSession() {
                ending = nil
                state = .connected
                error = "Kunde inte stoppa cast. Försök igen."
            } else {
                unbind()
                state = .idle
            }
        }
    }

    private func bind(_ next: GCKCastSession) {
        guard attached, next === manager.currentCastSession, next !== ending,
              manager.hasConnectedCastSession() else { return }
        if next !== session {
            unbind()
            session = next
            let channel = RoomChannel(namespace: "urn:x-cast:com.whoswiser.room")
            self.channel = channel
            channel.onReady = { [weak self] in self?.publish() }
            if !next.add(channel) { reportSendFailure(for: next) }
        } else {
            publish()
        }
        // A pre-existing session can be attached during makeUIView.
        DispatchQueue.main.async { [weak self, weak next] in
            guard let self, let next, self.isCurrent(next) else { return }
            self.state = .connected
        }
    }

    private func isCurrent(_ candidate: GCKCastSession) -> Bool {
        attached && candidate === session && candidate !== ending &&
            candidate === manager.currentCastSession && manager.hasConnectedCastSession()
    }

    private func publish() {
        guard let session, isCurrent(session), let channel, channel.isConnected else { return }
        if !channel.send(code: code, sound: sound) { reportSendFailure(for: session) }
    }

    private func reportSendFailure(for session: GCKCastSession) {
        DispatchQueue.main.async { [weak self, weak session] in
            guard let self, let session, self.isCurrent(session) else { return }
            self.error = "Kunde inte visa rummet. Anslut igen eller prova skärmdubblering."
        }
    }

    func sessionManager(_ sessionManager: GCKSessionManager, didStart session: GCKSession) {
        if let cast = session as? GCKCastSession { bind(cast) }
    }

    func sessionManager(_ sessionManager: GCKSessionManager, didResumeSession session: GCKSession) {
        if let cast = session as? GCKCastSession { bind(cast) }
    }

    func sessionManager(_ sessionManager: GCKSessionManager, willEnd session: GCKSession) {
        guard session === self.session else { return }
        ending = self.session
        state = .stopping
    }

    func sessionManager(_ sessionManager: GCKSessionManager, didEnd session: GCKSession, withError error: Error?) {
        guard session === self.session else { return }
        ending = self.session
        unbind()
        state = .idle
        self.error = error == nil ? nil : "Anslutningen till tv:n bröts. Kontrollera tv:n."
    }
}

struct CastButton: UIViewRepresentable {
    let code: String
    let sound: Bool
    let cast: RoomCast

    func makeCoordinator() -> RoomCast { cast }
    func makeUIView(context: Context) -> GCKUICastButton {
        let button = GCKUICastButton(frame: CGRect(x: 0, y: 0, width: 48, height: 48))
        context.coordinator.attach(code: code, sound: sound)
        return button
    }
    func updateUIView(_ uiView: GCKUICastButton, context: Context) {
        context.coordinator.update(code: code, sound: sound)
    }
    static func dismantleUIView(_ uiView: GCKUICastButton, coordinator: RoomCast) { coordinator.detach() }
}
