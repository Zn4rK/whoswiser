import SwiftUI
import UIKit

/// Only a public snapshot crosses from the host view to the TV scene. This
/// channel has no credentials, game object, or way to send a room command.
@MainActor @Observable
final class TelevisionChannel {
    struct Frame {
        let room: Room
        let qr: UIImage?
        let clock: RoomQuestionClock?
        let origin: URL
    }

    private(set) var frame: Frame?
    var reconnecting = false
    var paused = false
    var active = false
    var soundEnabled = true

    func publish(_ room: Room, qr: UIImage?, clock: RoomQuestionClock?, origin: URL) {
        frame = Frame(room: room.publicDisplay, qr: qr, clock: clock, origin: origin)
    }

    func clear() {
        frame = nil
        reconnecting = false
        paused = false
    }
}

/// A display may arrive before a host opens a room, or reconnect after a
/// rematch. Keep the screen separate from the lifetime of a particular host.
@MainActor @Observable
final class Television {
    static let shared = Television()
    private var screens = Set<UUID>()
    private(set) var channel: TelevisionChannel?
    var connected: Bool { !screens.isEmpty }

    func connect(_ screen: UUID) { screens.insert(screen) }
    func disconnect(_ screen: UUID) { screens.remove(screen) }
    func show(_ channel: TelevisionChannel) { self.channel = channel }
    func end(_ channel: TelevisionChannel) {
        channel.clear()
        if self.channel === channel { self.channel = nil }
    }
}

struct TelevisionView: View {
    private let television = Television.shared
    @State private var screen: UUID

    init(screen: UUID = UUID()) { _screen = State(initialValue: screen) }

    var body: some View {
        ZStack {
            if let channel = television.channel, !channel.paused, let frame = channel.frame {
                ExternalBoard(room: frame.room, qr: frame.qr, clock: frame.clock, origin: frame.origin,
                              reconnecting: channel.reconnecting)
                    .televisionSounds(room: frame.room, clock: frame.clock,
                                      enabled: channel.soundEnabled && channel.active && !channel.reconnecting)
            } else {
                // Leaving or pausing the room must never reveal the phone UI,
                // name forms, invitation links or the QR of the previous room.
                GeometryReader { geo in
                    let size = min(geo.size.width, geo.size.height)
                    VStack(spacing: size * 0.045) {
                        Owl().frame(width: size * 0.35, height: size * 0.35)
                        BrandTitle(size: size * 0.09)
                        Text(television.channel?.paused == true ? String(localized: "Paus på tv:n") : String(localized: "Öppna Soffquiz i appen"))
                            .font(.heading(size * 0.05)).foregroundStyle(Color.accentPlum)
                    }.frame(width: geo.size.width, height: geo.size.height)
                }
                .background { MirroredBackdrop() }
                .accessibilityIdentifier("airplay-standby")
            }
        }
        // UIKit's noninteractive scene can remain foreground-inactive on TV.
        // The phone's lifecycle controls animation and the public game clock.
        .environment(\.scenePhase, television.channel?.active == true ? .active : .inactive)
        .ignoresSafeArea()
        .background(LinearGradient.gameBackground.ignoresSafeArea())
        .foregroundStyle(Color.ink)
        .font(.gameBody)
        .dynamicTypeSize(.large)
        .environment(\.locale, AppLanguage.current.locale)
        .preferredColorScheme(.light)
        .allowsHitTesting(false)
        .onAppear { television.connect(screen) }
        .onDisappear { television.disconnect(screen) }
    }
}

// iOS 17–26 connects a noninteractive window scene for an AirPlay or cable
// display. SwiftUI remains responsible for every interactive app window.
@MainActor
final class DisplayAppDelegate: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        #if compiler(>=6.4)
        // The scene accessory supplies its own delegate on current SDKs.
        if #available(iOS 27.0, *) { return UISceneConfiguration(name: nil, sessionRole: session.role) }
        #endif
        // SwiftUI wraps the interactive delegate itself. Returning its
        // existing session.configuration here makes it delegate to itself.
        guard session.role == .windowExternalDisplayNonInteractive else {
            return UISceneConfiguration(name: nil, sessionRole: session.role)
        }
        let configuration = UISceneConfiguration(name: "Soffquiz", sessionRole: session.role)
        configuration.delegateClass = TelevisionSceneDelegate.self
        return configuration
    }
}

@MainActor
final class TelevisionSceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let screen = UUID()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard session.role == .windowExternalDisplayNonInteractive,
              let display = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: display)
        window.rootViewController = UIHostingController(rootView: TelevisionView(screen: screen))
        self.window = window
        window.makeKeyAndVisible()
    }

    func sceneDidDisconnect(_ scene: UIScene) {
        Television.shared.disconnect(screen)
        window?.isHidden = true
        window?.rootViewController = nil
        window = nil
    }
}

extension View {
    /// With the iOS 27 SDK the system only supplies an external scene to an
    /// app that has registered the corresponding scene accessory.
    @ViewBuilder func externalTelevision() -> some View {
        #if compiler(>=6.4)
        if #available(iOS 27.0, *) {
            self.sceneAccessory {
                ExternalNonInteractiveAccessory { TelevisionView() }
            }
        } else {
            self
        }
        #else
        self
        #endif
    }
}
