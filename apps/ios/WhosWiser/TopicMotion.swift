import Foundation

struct QuizTime {
    let fraction: CGFloat
    let seconds: Int

    init(remaining: Duration, limitMs: Double) {
        let time = remaining.components
        let milliseconds = Double(time.seconds) * 1000 + Double(time.attoseconds) / 1e15
        let left = min(max(0, limitMs), max(0, milliseconds))
        fraction = CGFloat(left / max(1, limitMs))
        seconds = Int(ceil(left / 1000))
    }
}

/// The first server snapshot for this slot defines one pair of local instants.
/// A later tally, reconnect or result must not move either of them.
struct RoomQuestionClock: Equatable {
    let code: String
    let game, index: Int
    let start, deadline: ContinuousClock.Instant

    init(code: String, game: Int, index: Int, startsAt: Double, serverNow: Double, limitMs: Double,
         previous: Self?, now: ContinuousClock.Instant = .now) {
        if let previous, previous.code == code, previous.game == game, previous.index == index {
            self = previous
            return
        }
        self.code = code
        self.game = game
        self.index = index
        start = now.advanced(by: .milliseconds(startsAt - serverNow))
        deadline = start.advanced(by: .milliseconds(limitMs))
    }

    func isOpen(at now: ContinuousClock.Instant = .now) -> Bool {
        start <= now && now < deadline
    }

    func secondsLeft(at now: ContinuousClock.Instant = .now) -> Double {
        let time = max(start, now).duration(to: deadline).components
        return max(0, Double(time.seconds) + Double(time.attoseconds) / 1e18)
    }
}

/// Layout below the measured heading. Portrait phones can give each answer
/// the entire row. Keep four tappable cells even on a short landscape screen.
struct RoomGrid {
    let columns, rows: Int
    let gap, rowHeight, questionHeight: CGFloat

    init(available: CGSize) {
        columns = available.width >= 460 || available.height < 270 ? 2 : 1
        rows = 4 / columns
        gap = min(16, max(4, available.height * 0.029))
        let space = max(0, available.height - gap * CGFloat(rows))
        rowHeight = max(44, floor(space * (columns == 1 ? 0.68 : 0.66) / CGFloat(rows)))
        questionHeight = max(0, space - CGFloat(rows) * rowHeight)
    }
}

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

    init(words: [CGFloat], gap: CGFloat, width: CGFloat, height: CGFloat, singleLine: Bool = false) {
        let usable = max(1, width - 12)
        func length(_ row: Range<Int>) -> CGFloat {
            words[row].reduce(0, +) + gap * CGFloat(max(0, row.count - 1))
        }

        var lines = [words.indices]
        var longest = length(words.indices)
        if !singleLine, words.count > 1, longest * 1.4 > usable {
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
