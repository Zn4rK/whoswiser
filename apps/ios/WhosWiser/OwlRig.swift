import MetalKit
import SwiftUI

/// The mesh is shared by all owls. Hats are extra index ranges on the head joint.
/// Metal handles are created once on a background task, then only read on the main actor.
private final class OwlMesh: @unchecked Sendable {
    // Share one pipeline and buffer. The first screen can display the poster while Metal compiles.
    static let shared = Task.detached(priority: .userInitiated) { OwlMesh() }
    let device: MTLDevice
    let queue: MTLCommandQueue
    let pipeline: MTLRenderPipelineState
    let depth: MTLDepthStencilState
    let buffer: MTLBuffer
    let indices, bodyEnd, crownEnd, bloomEnd, poses: Int

    private init?() {
        guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue(),
              let library = device.makeDefaultLibrary(),
              let url = Bundle.main.url(forResource: "owl", withExtension: "bin"),
              let data = try? Data(contentsOf: url), data.count >= 32 else { return nil }
        let info = data.withUnsafeBytes { Array($0.bindMemory(to: UInt32.self).prefix(8)).map(Int.init) }
        guard info[0] == 0x314c574f, info[5...] == [16,252,36] else { return nil }
        self.device = device
        self.queue = queue
        indices = 32 + 48 * info[1]
        bodyEnd = info[2]
        crownEnd = info[3]
        bloomEnd = info[4]
        poses = (indices + 2 * bloomEnd + 3) & ~3
        guard data.count == poses + 252 * 1024, let gpu = data.withUnsafeBytes({
            device.makeBuffer(bytes: $0.baseAddress!, length: $0.count, options: .storageModeShared)
        }) else { return nil }
        buffer = gpu
        let config = MTLRenderPipelineDescriptor()
        config.vertexFunction = library.makeFunction(name: "owlVertex")
        config.fragmentFunction = library.makeFunction(name: "owlFragment")
        config.colorAttachments[0].pixelFormat = .bgra8Unorm
        config.depthAttachmentPixelFormat = .depth32Float
        let z = MTLDepthStencilDescriptor()
        z.depthCompareFunction = .less
        z.isDepthWriteEnabled = true
        guard let pipeline = try? device.makeRenderPipelineState(descriptor: config),
              let depth = device.makeDepthStencilState(descriptor: z) else { return nil }
        self.pipeline = pipeline
        self.depth = depth
    }
}

private struct Performance: Equatable {
    let clip, tap: Int
    let hat: String?
    let interactive, active, reduced: Bool
}

private final class OwlCanvas: MTKView {
    private var mesh: OwlMesh?
    private var performance: Performance?
    private var animation: Task<Void, Never>?
    private var joints = [Float](repeating: 0, count: 256)
    private let fallback = UIImageView(image: Artwork.owl)

    init() {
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
    required init(coder: NSCoder) { fatalError("Use init()") }

    override func layoutSubviews() {
        super.layoutSubviews()
        fallback.frame = bounds
        setNeedsDisplay()
    }

    func stop() { animation?.cancel(); animation = nil }

    func show(_ next: Performance) {
        guard performance != next else { return }
        performance = next
        playIfVisible()
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        playIfVisible()
    }

    private func playIfVisible() {
        stop()
        guard window != nil, let next = performance, next.active else { return }
        animation = Task { [weak self] in
            guard let mesh = await OwlMesh.shared.value, !Task.isCancelled else { return }
            if self?.mesh == nil {
                self?.device = mesh.device
                self?.mesh = mesh
            }
            var clip = next.reduced ? 0 : next.clip
            while !Task.isCancelled {
                let start = CACurrentMediaTime()
                let duration = clip == 3 ? 2.45 : clip == 6 ? 3.5 : clip >= 4 ? 1.45 : 1.87
                while !Task.isCancelled {
                    guard let view = self else { return }
                    let f = next.reduced ? 35 : min(35, (CACurrentMediaTime()-start) * 35 / duration)
                    let a = (clip * 36 + Int(f)) * 256
                    let b = f >= 35 ? a : a + 256
                    let t = Float(f - floor(f))
                    let values = mesh.buffer.contents().advanced(by: mesh.poses).assumingMemoryBound(to: Float.self)
                    for i in view.joints.indices {
                        view.joints[i] = values[a+i] * (1-t) + values[b+i] * t
                    }
                    view.setNeedsDisplay()
                    if f >= 35 { break }
                    do { try await Task.sleep(for: .milliseconds(32)) } catch { return }
                }
                guard next.interactive && !next.reduced && clip < 3 else { return }
                clip = clip < 2 ? 2 : 3
                do { try await Task.sleep(for: .milliseconds(clip == 2 ? 4400 : 14000)) } catch { return }
            }
        }
    }

    override func draw(_ rect: CGRect) {
        guard let mesh, let performance, performance.active, bounds.width > 0, bounds.height > 0,
              let pass = currentRenderPassDescriptor, let display = currentDrawable,
              let commands = mesh.queue.makeCommandBuffer(),
              let encoder = commands.makeRenderCommandEncoder(descriptor: pass) else { return }
        let side = min(drawableSize.width, drawableSize.height)
        encoder.setViewport(MTLViewport(originX: (drawableSize.width-side)/2,
            originY: (drawableSize.height-side)/2, width: side, height: side, znear: 0, zfar: 1))
        encoder.setRenderPipelineState(mesh.pipeline)
        encoder.setDepthStencilState(mesh.depth)
        encoder.setVertexBuffer(mesh.buffer, offset: 32, index: 0)
        joints.withUnsafeBytes { encoder.setVertexBytes($0.baseAddress!, length: $0.count, index: 1) }
        func drawRange(_ first: Int, _ end: Int) {
            encoder.drawIndexedPrimitives(type: .triangle, indexCount: end-first, indexType: .uint16,
                indexBuffer: mesh.buffer, indexBufferOffset: mesh.indices + 2*first)
        }
        drawRange(0, performance.hat == "crown" ? mesh.crownEnd : mesh.bodyEnd)
        if performance.hat == "bloom" { drawRange(mesh.crownEnd, mesh.bloomEnd) }
        encoder.endEncoding()
        commands.present(display)
        commands.commit()
        fallback.isHidden = true
    }
}

private struct OwlRig: UIViewRepresentable {
    let performance: Performance
    func makeUIView(context: Context) -> OwlCanvas { OwlCanvas() }
    func updateUIView(_ uiView: OwlCanvas, context: Context) { uiView.show(performance) }
    static func dismantleUIView(_ uiView: OwlCanvas, coordinator: ()) { uiView.stop() }
}

extension EnvironmentValues {
    @Entry var owlAccessory: String? = nil
}

struct Owl: View {
    @Environment(\.owlAccessory) private var selectedAccessory
    var interactive = false
    var reaction: Mark?
    var accessory: String?
    var mood: String?
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduced
    @State private var tap = 0

    private var clip: Int {
        if mood == "cheer" { return 4 }
        if mood == "worry" { return 6 }
        if reaction == .wrong { return 5 }
        return tap > 0 ? 1 : 0
    }

    var body: some View {
        let artwork = OwlRig(performance: Performance(clip: clip, tap: tap, hat: accessory ?? selectedAccessory,
            interactive: interactive, active: phase == .active, reduced: reduced))
            .aspectRatio(1, contentMode: .fit).contentShape(Rectangle())
        Group {
            if interactive && !reduced {
                Button { tap += 1 } label: { artwork }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Snurra på ugglan")
                    .accessibilityIdentifier("owl-spin")
            } else {
                artwork.accessibilityHidden(true)
            }
        }.arrive()
    }
}
