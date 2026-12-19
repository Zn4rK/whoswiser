import GoogleCastDynamic
import SwiftUI

enum Cast {
    static func configure() {
        guard !Settings.castID.isEmpty else { return }
        let criteria = GCKDiscoveryCriteria(applicationID: Settings.castID)
        GCKCastContext.setSharedInstanceWith(GCKCastOptions(discoveryCriteria: criteria))
    }

    static func chooseTV() {
        guard !Settings.castID.isEmpty else { return }
        let context = GCKCastContext.sharedInstance()
        context.discoveryManager.startDiscovery()
        context.presentCastDialog()
    }
}

// The receiver only gets the public room code and TV sound setting.
final class RoomChannel: GCKCastChannel {
    private struct Message: Encodable {
        let code: String
        let sound: Bool
    }

    var code = ""
    var sound = true
    var onConnection: ((Bool) -> Void)?
    var onFailure: (() -> Void)?

    override func didConnect() {
        super.didConnect()
        onConnection?(true)
        publish()
    }

    override func didDisconnect() {
        super.didDisconnect()
        onConnection?(false)
    }

    func publish() {
        let room = Message(code: code, sound: sound)
        guard isConnected, !code.isEmpty, let data = try? JSONEncoder().encode(room),
              let message = String(data: data, encoding: .utf8) else { return }
        var error: GCKError?
        if !sendTextMessage(message, error: &error) { onFailure?() }
    }
}

struct CastButton: UIViewRepresentable {
    let code: String
    let sound: Bool
    @Binding var connected: Bool
    let onFailure: () -> Void

    final class Coordinator: NSObject, GCKSessionManagerListener {
        private weak var session: GCKCastSession?
        private let channel = RoomChannel(namespace: "urn:x-cast:se.klokduell.room")
        private let manager = GCKCastContext.sharedInstance().sessionManager

        func attach(_ button: CastButton) {
            channel.code = button.code
            channel.sound = button.sound
            channel.onFailure = button.onFailure
            channel.onConnection = { connected in
                DispatchQueue.main.async { button.connected = connected }
            }
            manager.add(self)
            if let current = manager.currentCastSession { bind(current) }
        }

        func detach() {
            manager.remove(self)
            session?.remove(channel)
        }

        func update(code: String, sound: Bool) {
            guard code != channel.code || sound != channel.sound else { return }
            channel.code = code
            channel.sound = sound
            channel.publish()
        }

        private func bind(_ next: GCKCastSession) {
            if next === session { channel.publish(); return }
            session?.remove(channel)
            session = next
            if !next.add(channel) { channel.onFailure?() }
        }

        func sessionManager(_ sessionManager: GCKSessionManager, didStart session: GCKSession) {
            if let cast = session as? GCKCastSession { bind(cast) }
        }

        func sessionManager(_ sessionManager: GCKSessionManager, didResumeSession session: GCKSession) {
            if let cast = session as? GCKCastSession { bind(cast) }
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> GCKUICastButton {
        let button = GCKUICastButton(frame: CGRect(x: 0, y: 0, width: 48, height: 48))
        context.coordinator.attach(self)
        return button
    }
    func updateUIView(_ uiView: GCKUICastButton, context: Context) {
        context.coordinator.update(code: code, sound: sound)
    }
    static func dismantleUIView(_ uiView: GCKUICastButton, coordinator: Coordinator) { coordinator.detach() }
}
