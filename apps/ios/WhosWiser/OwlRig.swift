import MetalKit
import SwiftUI

enum RigModel: Hashable, Sendable {
    case owl, piece(GameIcon), topic(String)

    var resource: URL? {
        switch self {
        case .owl: Bundle.main.url(forResource: "owl", withExtension: "bin")
        case .piece(let piece): Bundle.main.url(forResource: piece.rawValue, withExtension: "bin")
        case .topic(let id): Bundle.main.url(forResource: id, withExtension: "bin", subdirectory: "topics")
        }
    }

    var isTopic: Bool {
        if case .topic = self { return true }
        return false
    }

    func duration(clip: Int) -> Duration {
        switch self {
        case .piece: .milliseconds(1500)
        case .topic: .milliseconds(420)
        case .owl:
            switch clip {
            case 1: OwlSpin.duration
            case 3: .milliseconds(2450)
            case 6: .milliseconds(3500)
            case 4...: .milliseconds(1450)
            default: .milliseconds(1870)
            }
        }
    }
}

/// All views use the same Metal device, compiled shaders and queue. The first mesh
/// load initializes these on a background task while the still image is visible.
private final class RigPipeline {
    static let shared = RigPipeline()
    let device: MTLDevice
    let queue: MTLCommandQueue
    let pipeline: MTLRenderPipelineState
    let depth: MTLDepthStencilState
    let samples: Int

    // Depth and unresolved poster samples never need to leave the GPU tile.
    #if targetEnvironment(simulator) || targetEnvironment(macCatalyst)
    static let transientStorage = MTLStorageMode.private
    #else
    static let transientStorage = MTLStorageMode.memoryless
    #endif

    private init?() {
        guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue(),
              let library = device.makeDefaultLibrary() else { return nil }
        self.device = device
        self.queue = queue
        let config = MTLRenderPipelineDescriptor()
        config.vertexFunction = library.makeFunction(name: "owlVertex")
        config.fragmentFunction = library.makeFunction(name: "owlFragment")
        config.colorAttachments[0].pixelFormat = .bgra8Unorm
        config.depthAttachmentPixelFormat = .depth32Float
        let z = MTLDepthStencilDescriptor()
        z.depthCompareFunction = .less
        z.isDepthWriteEnabled = true
        guard let depth = device.makeDepthStencilState(descriptor: z) else { return nil }
        self.depth = depth
        // Choose once so every live view and cached icon uses matching attachments.
        for count in [4, 2, 1] where device.supportsTextureSampleCount(count) {
            config.rasterSampleCount = count
            if let pipeline = try? device.makeRenderPipelineState(descriptor: config) {
                self.samples = count
                self.pipeline = pipeline
                return
            }
        }
        return nil
    }
}

/// Each model has one immutable buffer, shared even across the phone and AirPlay.
/// The offscreen worker and live views only read the shared buffer and pipeline.
private final class RigMesh: @unchecked Sendable {
    @MainActor private static var loads: [RigModel: Task<RigMesh?, Never>] = [:]

    // Keep a small working set for a long mixed round. Live views retain their
    // own references, including any selections still visible in the ballot.
    @MainActor private static var recentTopics: [RigModel] = []

    @MainActor static func load(_ model: RigModel) async -> RigMesh? {
        if model.isTopic {
            recentTopics.removeAll { $0 == model }
            recentTopics.append(model)
            if recentTopics.count > 6 { loads.removeValue(forKey: recentTopics.removeFirst()) }
        }
        if let task = loads[model] { return await task.value }
        let task = Task.detached(priority: .userInitiated) { RigMesh(model) }
        loads[model] = task
        return await task.value
    }

    let renderer: RigPipeline
    let buffer: MTLBuffer
    let indices, bodyEnd, crownEnd, bloomEnd, poses, poseSize: Int

    private init?(_ model: RigModel) {
        guard let renderer = RigPipeline.shared,
              let url = model.resource,
              let data = try? Data(contentsOf: url), data.count >= 32 else { return nil }
        let info = data.withUnsafeBytes { Array($0.bindMemory(to: UInt32.self).prefix(8)).map(Int.init) }
        // OWL1 stores 36 poses per gesture, with a 4×4 matrix per joint.
        guard info[0] == 0x314c574f, (1...65535).contains(info[1]), info[2] > 0,
              info[2] <= info[3], info[3] <= info[4], (1...16).contains(info[5]),
              info[6] == (model == .owl ? 252 : 36), info[7] == 36 else { return nil }
        self.renderer = renderer
        indices = 32 + 48 * info[1]
        bodyEnd = info[2]
        crownEnd = info[3]
        bloomEnd = info[4]
        poses = (indices + 2 * bloomEnd + 3) & ~3
        poseSize = info[5] * 16
        guard data.count == poses + info[6] * poseSize * MemoryLayout<Float>.stride,
              let gpu = data.withUnsafeBytes({
                  renderer.device.makeBuffer(bytes: $0.baseAddress!, length: $0.count, options: .storageModeShared)
              }) else { return nil }
        buffer = gpu
    }

    func sample(clip: Int, progress: Double, into joints: inout [Float]) {
        let f = progress * 35
        let a = (clip * 36 + Int(f)) * poseSize
        let b = f >= 35 ? a : a + poseSize
        let t = Float(f - floor(f))
        let values = buffer.contents().advanced(by: poses).assumingMemoryBound(to: Float.self)
        for i in joints.indices {
            joints[i] = values[a+i] * (1-t) + values[b+i] * t
        }
    }

    func encode(_ encoder: MTLRenderCommandEncoder, joints: [Float], hat: String? = nil) {
        encoder.setRenderPipelineState(renderer.pipeline)
        encoder.setDepthStencilState(renderer.depth)
        encoder.setVertexBuffer(buffer, offset: 32, index: 0)
        joints.withUnsafeBytes { encoder.setVertexBytes($0.baseAddress!, length: $0.count, index: 1) }
        func drawRange(_ first: Int, _ end: Int) {
            encoder.drawIndexedPrimitives(type: .triangle, indexCount: end-first, indexType: .uint16,
                indexBuffer: buffer, indexBufferOffset: indices + 2*first)
        }
        drawRange(0, hat == "crown" ? crownEnd : bodyEnd)
        if hat == "bloom" { drawRange(crownEnd, bloomEnd) }
        encoder.endEncoding()
    }

    /// Resolving opaque samples against transparent black yields premultiplied
    /// BGRA. Only the single-sample result is read back on the serial poster queue.
    func restImage() -> UIImage? {
        let side = 160, stride = side * 4
        let samples = renderer.samples
        func target(_ format: MTLPixelFormat, _ storage: MTLStorageMode, count: Int = 1) -> MTLTexture? {
            let desc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: format, width: side, height: side,
                                                              mipmapped: false)
            if count > 1 {
                desc.textureType = .type2DMultisample
                desc.sampleCount = count
            }
            desc.usage = .renderTarget
            desc.storageMode = storage
            return renderer.device.makeTexture(descriptor: desc)
        }
        guard let color = target(.bgra8Unorm, .shared),
              let depth = target(.depth32Float, RigPipeline.transientStorage, count: samples),
              let commands = renderer.queue.makeCommandBuffer() else { return nil }
        let pass = MTLRenderPassDescriptor()
        if samples > 1 {
            guard let msaa = target(.bgra8Unorm, RigPipeline.transientStorage, count: samples) else { return nil }
            pass.colorAttachments[0].texture = msaa
            pass.colorAttachments[0].resolveTexture = color
            pass.colorAttachments[0].storeAction = .multisampleResolve
        } else {
            pass.colorAttachments[0].texture = color
            pass.colorAttachments[0].storeAction = .store
        }
        pass.colorAttachments[0].loadAction = .clear
        pass.colorAttachments[0].clearColor = MTLClearColorMake(0, 0, 0, 0)
        pass.depthAttachment.texture = depth
        pass.depthAttachment.loadAction = .clear
        pass.depthAttachment.clearDepth = 1
        pass.depthAttachment.storeAction = .dontCare
        guard let encoder = commands.makeRenderCommandEncoder(descriptor: pass) else { return nil }
        var joints = [Float](repeating: 0, count: poseSize)
        sample(clip: 0, progress: 1, into: &joints)
        encode(encoder, joints: joints)
        commands.commit()
        commands.waitUntilCompleted()
        guard commands.status == .completed else { return nil }
        var pixels = Data(count: side * stride)
        pixels.withUnsafeMutableBytes { bytes in
            color.getBytes(bytes.baseAddress!, bytesPerRow: stride,
                           from: MTLRegionMake2D(0, 0, side, side), mipmapLevel: 0)
        }
        let format = CGBitmapInfo.byteOrder32Little.union(CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedFirst.rawValue))
        guard let provider = CGDataProvider(data: pixels as CFData), let space = CGColorSpace(name: CGColorSpace.sRGB),
              let image = CGImage(width: side, height: side, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: stride,
                                  space: space, bitmapInfo: format, provider: provider, decode: nil,
                                  shouldInterpolate: true, intent: .defaultIntent) else { return nil }
        return UIImage(cgImage: image)
    }
}

/// A fixed catalogue of 26 topics and five pieces costs about 3 MiB at 160 px.
/// A second row asking for the same model shares the in-flight job as well.
@MainActor
private enum RigPosters {
    private static let queue = DispatchQueue(label: "com.whoswiser.posters", qos: .userInitiated)
    private static var pending: [RigModel: Task<UIImage?, Never>] = [:]
    private(set) static var images: [RigModel: UIImage] = [:]

    static func image(for model: RigModel) async -> UIImage? {
        if let image = images[model] { return image }
        if let existing = pending[model] { return await existing.value }
        let task = Task<UIImage?, Never> {
            guard let mesh = await RigMesh.load(model) else { return nil }
            return await withCheckedContinuation { result in
                queue.async { result.resume(returning: mesh.restImage()) }
            }
        }
        pending[model] = task
        let image = await task.value
        images[model] = image
        pending[model] = nil
        return image
    }
}

struct RigPoster: View {
    let model: RigModel
    var fallback: UIImage?
    @State private var loaded: UIImage?

    var body: some View {
        if let image = loaded ?? RigPosters.images[model] {
            Image(uiImage: image).renderingMode(.original).resizable().scaledToFit()
        } else {
            Group {
                if case .topic(let id) = model {
                    Image(id).renderingMode(.original).resizable().scaledToFit()
                } else if let fallback {
                    Image(uiImage: fallback).resizable().scaledToFit()
                }
            }
            .task(id: model) {
                let image = await RigPosters.image(for: model)
                if !Task.isCancelled { loaded = image }
            }
        }
    }
}

private struct Performance: Equatable {
    var clip = 0
    var spin = OwlSpin()
    var hat: String?
    var interactive = false
    var delay: Double = 0
    var pose: Double?
    let active: Bool
    var reduced = false
}

private final class RigCanvas: MTKView {
    private let model: RigModel
    private var mesh: RigMesh?
    private var performance: Performance?
    private var animation: Task<Void, Never>?
    private var joints = [Float]()
    private let fallback: UIImageView

    init(model: RigModel, still: UIImage?) {
        self.model = model
        if case .topic(let id) = model {
            fallback = UIImageView(image: RigPosters.images[model] ?? UIImage(named: id))
        } else {
            fallback = UIImageView(image: still)
        }
        super.init(frame: .zero, device: nil)
        isPaused = true
        enableSetNeedsDisplay = true
        depthStencilPixelFormat = .depth32Float
        clearColor = MTLClearColorMake(0,0,0,0)
        backgroundColor = .clear
        isOpaque = false
        isUserInteractionEnabled = false
        fallback.contentMode = .scaleAspectFit
        addSubview(fallback)
    }
    required init(coder: NSCoder) { fatalError("Use init(model:still:)") }

    override func layoutSubviews() {
        super.layoutSubviews()
        fallback.frame = bounds
        setNeedsDisplay()
    }

    func stop() { animation?.cancel(); animation = nil }

    func show(_ next: Performance) {
        guard performance != next else { return }
        let previous = performance
        performance = next
        // TopicTimeline already owns the clock. Advance an existing buffer in
        // place and let any in-flight load catch up to the latest pose.
        if let pose = next.pose, previous?.pose != nil, next.active, previous?.active == true {
            if window != nil, let mesh { render(mesh, clip: 0, progress: pose) }
            return
        }
        playIfVisible()
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        playIfVisible()
    }

    private func render(_ mesh: RigMesh, clip: Int, progress: Double) {
        if self.mesh == nil {
            device = mesh.renderer.device
            // MTKView resolves the multisampled color buffer into its drawable.
            depthStencilStorageMode = RigPipeline.transientStorage
            sampleCount = mesh.renderer.samples
            self.mesh = mesh
            joints = [Float](repeating: 0, count: mesh.poseSize)
        }
        mesh.sample(clip: clip, progress: progress, into: &joints)
        setNeedsDisplay()
    }

    private func playIfVisible() {
        stop()
        guard window != nil, let next = performance, next.active else {
            releaseDrawables()
            return
        }
        animation = Task { [weak self, model] in
            guard let mesh = await RigMesh.load(model), !Task.isCancelled else { return }
            if let pose = self?.performance?.pose {
                self?.render(mesh, clip: 0, progress: pose)
                return
            }
            if next.reduced || model.isTopic {
                self?.render(mesh, clip: 0, progress: 1)
                return
            }
            do {
                if next.delay > 0 {
                    self?.render(mesh, clip: 0, progress: 0)
                    try await Task.sleep(for: .seconds(next.delay))
                }
                // A reattached view catches up to the tap instead of replaying it.
                let spinStart = next.spin.activeStart()
                var start = spinStart ?? ContinuousClock.now
                var clip = spinStart == nil ? next.clip : 1
                while self != nil && !Task.isCancelled {
                    let duration = model.duration(clip: clip)
                    let interval = Duration.milliseconds(clip == 1 ? 16 : 32)
                    while self != nil && !Task.isCancelled {
                        let t = min(1, start.duration(to: .now) / duration)
                        self?.render(mesh, clip: clip, progress: t)
                        if t >= 1 { break }
                        try await Task.sleep(for: interval)
                    }
                    // A paused MTKView retains its last pose with no render loop.
                    switch model {
                    case .topic:
                        return
                    case .piece:
                        try await Task.sleep(for: .seconds(7))
                    case .owl:
                        guard next.interactive && clip < 3 else { return }
                        clip = clip < 2 ? 2 : 3
                        try await Task.sleep(for: .milliseconds(clip == 2 ? 4400 : 14000))
                    }
                    start = .now
                }
            } catch { return }
        }
    }

    override func draw(_ rect: CGRect) {
        guard let mesh, let performance, performance.active, bounds.width > 0, bounds.height > 0,
              let pass = currentRenderPassDescriptor, let display = currentDrawable,
              let commands = mesh.renderer.queue.makeCommandBuffer(),
              let encoder = commands.makeRenderCommandEncoder(descriptor: pass) else { return }
        let side = min(drawableSize.width, drawableSize.height)
        encoder.setViewport(MTLViewport(originX: (drawableSize.width-side)/2,
            originY: (drawableSize.height-side)/2, width: side, height: side, znear: 0, zfar: 1))
        mesh.encode(encoder, joints: joints, hat: performance.hat)
        commands.present(display)
        commands.commit()
        fallback.isHidden = true
    }
}

private struct RigView: UIViewRepresentable {
    let model: RigModel
    let still: UIImage?
    let performance: Performance
    func makeUIView(context: Context) -> RigCanvas { RigCanvas(model: model, still: still) }
    func updateUIView(_ uiView: RigCanvas, context: Context) { uiView.show(performance) }
    static func dismantleUIView(_ uiView: RigCanvas, coordinator: ()) { uiView.stop() }
}

struct AnimatedPiece: View {
    let model: RigModel
    let still: UIImage
    let delay: Double
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        if reduced {
            RigPoster(model: model, fallback: still).id(model)
        } else {
            RigView(model: model, still: still, performance: Performance(delay: delay, active: phase == .active))
                .id(model)
                .allowsHitTesting(false)
        }
    }
}

/// The rest pose is an ordinary SwiftUI image. Only the pressed row or an
/// active question gets a Metal surface, for the duration of its movement.
struct CategoryIcon: View {
    let category: String?
    var size: CGFloat = Layout.rowArt
    var press: TopicPress?
    var progress: Double?
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduced

    var body: some View {
        let model = RigModel.topic(CategoryArtwork.name(for: category))
        let tap = press?.title == category ? press : nil
        Group {
            if reduced || phase != .active {
                RigPoster(model: model)
            } else if let progress {
                let pose = press?.pose(for: category, intro: progress) ?? progress
                RigView(model: model, still: nil, performance: Performance(pose: pose, active: true))
            } else if let tap {
                PressedTopicIcon(tap: tap, model: model).id(tap)
            } else {
                RigPoster(model: model)
            }
        }
        .id(model)
        .frame(width: size, height: size)
        .accessibilityHidden(true)
        .allowsHitTesting(false)
    }

    @ViewBuilder fileprivate static func pose(_ model: RigModel, at progress: Double) -> some View {
        if progress < 1 {
            RigView(model: model, still: nil, performance: Performance(pose: progress, active: true))
        } else {
            RigPoster(model: model)
        }
    }
}

/// Poll only the short gesture that follows a button action. Reappearing rows
/// sample the original press instant, so neither scrolling nor restoring replays it.
private struct PressedTopicIcon: View {
    let tap: TopicPress
    let model: RigModel
    @State private var frame = 0.0

    var body: some View {
        CategoryIcon.pose(model, at: max(frame, tap.progress()))
            .task {
                while !Task.isCancelled {
                    frame = tap.progress()
                    if frame >= 1 { return }
                    do { try await Task.sleep(for: .milliseconds(32)) } catch { return }
                }
            }
    }
}

extension EnvironmentValues {
    @Entry var owlAccessory: String? = nil
}

/// The jump provides the feedback. Keep the owl fully visible during rapid taps.
private struct OwlButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View { configuration.label }
}

struct Owl: View {
    @Environment(\.owlAccessory) private var selectedAccessory
    var interactive = false
    var reaction: Mark?
    var accessory: String?
    var mood: String?
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var spin = OwlSpin()

    private var clip: Int {
        if mood == "cheer" { return 4 }
        if mood == "worry" { return 6 }
        if reaction == .wrong { return 5 }
        return 0
    }

    var body: some View {
        let artwork = RigView(model: .owl, still: Artwork.owl, performance: Performance(
            clip: clip, spin: spin, hat: accessory ?? selectedAccessory, interactive: interactive,
            active: phase == .active, reduced: reduced))
            .aspectRatio(1, contentMode: .fit).contentShape(Rectangle())
        Group {
            if interactive {
                // Keep the entire hit target above the underlying Play button.
                Button {
                    if !reduced && phase == .active { spin.tap() }
                } label: { artwork }
                    .buttonStyle(OwlButtonStyle())
                    .accessibilityHidden(reduced)
                    .accessibilityLabel("Snurra på ugglan")
                    .accessibilityIdentifier("owl-spin")
            } else {
                artwork.accessibilityHidden(true)
            }
        }.arrive()
    }
}
