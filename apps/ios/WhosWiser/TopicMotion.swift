import Foundation

/// One server-relative timeline. A resumed question jumps straight to its current frame.
struct TopicMotion {
    private let elapsed: CGFloat
    private let reduced: Bool

    init(remaining: Duration, reduced: Bool) {
        let time = remaining.components
        let milliseconds = Double(time.seconds) * 1_000 + Double(time.attoseconds) / 1e15
        self.reduced = reduced
        elapsed = CGFloat(650 - milliseconds)
    }

    private func ease(_ begin: CGFloat, _ end: CGFloat) -> CGFloat {
        let t = min(1, max(0, (elapsed - begin) / (end - begin)))
        return 1 - (1 - t) * (1 - t) * (1 - t)
    }

    var eyebrow: CGFloat { reduced ? 1 : ease(0, 130) }
    func word(_ index: Int) -> CGFloat { reduced ? 1 : ease(min(60, CGFloat(index) * 20), 180) }
    var underline: CGFloat { reduced ? 1 : ease(65, 200) }
    /// Start and finish at rest. The last part of the movement overlaps the prompt's entrance.
    var travel: CGFloat {
        if reduced { return 0 }
        let t = min(1, max(0, (elapsed - 235) / 325))
        return (1 - t) * (1 - t) * (1 - t) * (1 + 3 * t)
    }
    var question: CGFloat { reduced ? (elapsed < 650 ? 0 : 1) : ease(475, 610) }
    func answer(_ index: Int) -> CGFloat { reduced ? question : ease(505 + CGFloat(index) * 12, 650) }
}

/// Freeze balanced line breaks for the entire reveal. Scaling the same views keeps
/// long words from jumping between lines as the heading approaches its resting size.
struct TopicLines {
    let rows: [Range<Int>]
    let zoom: CGFloat
    let restingScale: CGFloat
    let distance: CGFloat

    init(words: [CGFloat], gap: CGFloat, width: CGFloat, height: CGFloat) {
        let usable = max(1, width - 12)
        func length(_ row: Range<Int>) -> CGFloat {
            words[row].reduce(0, +) + gap * CGFloat(max(0, row.count - 1))
        }

        var lines = [words.indices]
        var longest = length(words.indices)
        if words.count > 1, longest * 1.4 > usable {
            for split in 1..<words.count {
                let first = 0..<split, second = split..<words.count
                let widest = max(length(first), length(second))
                if widest < longest {
                    longest = widest
                    lines = [first, second]
                }
            }
        }
        rows = lines
        let fit = usable / max(longest, 1)
        restingScale = min(1, fit)
        zoom = min(height < 320 ? 1.4 : 1.8, fit)
        distance = min(210, max(0, min(height * 0.29, height - 150)))
    }
}
