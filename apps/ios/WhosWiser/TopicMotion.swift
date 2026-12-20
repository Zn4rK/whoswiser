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

/// The button and the Metal renderer share one clock. Repeated taps can't
/// extend the flight or queue another spin, even if a frame runs late.
struct OwlSpin: Equatable {
    static let duration = Duration.milliseconds(1160)
    private var start: ContinuousClock.Instant?

    func activeStart(at instant: ContinuousClock.Instant = .now) -> ContinuousClock.Instant? {
        guard let start, instant < start.advanced(by: Self.duration) else { return nil }
        return start
    }

    mutating func tap(at instant: ContinuousClock.Instant = .now) {
        if activeStart(at: instant) == nil { start = instant }
    }
}

/// Created only by a successful button activation. Keeping the original instant
/// through the preview lets the question catch up without replaying the gesture.
struct TopicPress: Hashable {
    let title: String
    let start: ContinuousClock.Instant

    init(_ category: String?, at instant: ContinuousClock.Instant = .now) {
        title = category ?? "Blandat"
        start = instant
    }

    func progress(at instant: ContinuousClock.Instant = .now) -> Double {
        let age = start.duration(to: instant).components
        return min(1, max(0, (Double(age.seconds) * 1_000 + Double(age.attoseconds) / 1e15) / 420))
    }

    func pose(for category: String?, intro: Double, at instant: ContinuousClock.Instant = .now) -> Double {
        title == category ? max(intro, progress(at: instant)) : intro
    }
}

/// One server-relative timeline. A resumed question jumps straight to its current frame.
struct TopicMotion {
    private let elapsed: CGFloat
    private let reduced: Bool
    let previewed: Bool

    init(remaining: Duration, reduced: Bool, previewed: Bool = false) {
        let time = remaining.components
        let milliseconds = Double(time.seconds) * 1_000 + Double(time.attoseconds) / 1e15
        self.reduced = reduced
        self.previewed = previewed
        elapsed = CGFloat(650 - milliseconds)
    }

    private func ease(_ begin: CGFloat, _ end: CGFloat) -> CGFloat {
        let t = min(1, max(0, (elapsed - begin) / (end - begin)))
        return 1 - (1 - t) * (1 - t) * (1 - t)
    }

    /// The selection preview holds the first pose. A question already in progress
    /// stays on the last one, even across a tally update or a reconnect.
    var iconProgress: Double {
        if reduced { return 1 }
        let start = previewed ? 230.0 : 0.0
        return min(1, max(0, (Double(elapsed) - start) / (650 - start)))
    }

    var eyebrow: CGFloat { reduced || previewed ? 1 : ease(0, 130) }
    func word(_ index: Int) -> CGFloat {
        if reduced { return 1 }
        let delay = min(60, CGFloat(index) * 20)
        // The category is already in place. Only the newly received words enter.
        return previewed ? ease(230 + delay * 0.6, 335) : ease(delay, 180)
    }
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
    let width: CGFloat

    init(words: [CGFloat], gap: CGFloat, width: CGFloat, height: CGFloat, singleLine: Bool = false) {
        let usable = max(1, width - 12)
        func length(_ row: Range<Int>) -> CGFloat {
            words[row].reduce(0, +) + gap * CGFloat(max(0, row.count - 1))
        }

        var lines = [words.indices]
        var longest = length(words.indices)
        if !singleLine, words.count > 1, longest > usable {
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
        self.width = longest
    }
}

/// Keep a repeated category or placeholder out of the visible and spoken heading.
struct TopicLabels {
    let category, topic: String

    init(category: String, topic: String) {
        func clean(_ name: String) -> String {
            let value = name.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
            return value.caseInsensitiveCompare("Kategori") == .orderedSame ? "" : value
        }
        let first = clean(category), second = clean(topic)
        self.category = first.isEmpty ? (second.isEmpty ? "Blandat" : second) : first
        self.topic = self.category.caseInsensitiveCompare(second) == .orderedSame ? "" : second
    }
}

/// The category and topic move horizontally while on separate lines. They only
/// join after both are at their final x positions, so they cannot cross in flight.
struct TopicLayout {
    let lines: TopicLines
    let stacked: Bool
    let categoryWidth, height, icon, scale, indent, separator: CGFloat
    private let width, distance, lineHeight: CGFloat
    private let hasTopic: Bool

    init(content: CGSize, size: CGFloat, category: CGFloat, words: [CGFloat],
         gap: CGFloat, lineHeight: CGFloat, compact: Bool) {
        scale = max(1, size)
        icon = (compact ? 24 : 26) * scale
        width = max(1, content.width - 12 * scale) // Leave room for the corner fold.
        categoryWidth = min(width, category + icon + 8 * scale)
        separator = 22 * scale
        hasTopic = !words.isEmpty
        let natural = words.reduce(0, +) + gap * CGFloat(max(0, words.count - 1))
        stacked = hasTopic && categoryWidth + separator + natural > width
        indent = stacked ? icon + 8 * scale : categoryWidth + separator
        lines = TopicLines(words: words, gap: gap, width: width - (stacked ? indent : 0) + 12,
                           height: content.height, singleLine: compact || !stacked)
        self.lineHeight = lineHeight
        height = icon + (stacked ? 2 * scale + lineHeight * CGFloat(lines.rows.count) * lines.restingScale : 0)
        distance = min(195, max(0, min(content.height * 0.25, content.height - height - 80 * scale)))
    }

    struct Frame {
        let category, topic: CGRect
        let categoryScale, topicScale, chevron: CGFloat
    }

    func frame(travel: CGFloat, previewed: Bool = false) -> Frame {
        let across = max(0, (travel - 0.3) / 0.7)
        let down = min(1, travel / 0.3)
        let categoryZoom = min(hasTopic || previewed ? 1.2 : 1.65, width / max(1, categoryWidth))
        let catScale = 1 + (categoryZoom - 1) * across
        let cat = CGRect(x: (width - categoryWidth * catScale) * across / 2, y: distance * travel,
                         width: categoryWidth * catScale, height: icon * catScale)
        let zoom = lines.restingScale + (lines.zoom - lines.restingScale) * across
        let topicWidth = lines.width * zoom
        let restY = stacked ? icon + 2 * scale : (icon - lineHeight * lines.restingScale) / 2
        let title = CGRect(x: indent * (1 - across) + (width - lines.width * lines.zoom) * across / 2,
                           y: cat.minY + restY * (1 - down) + (cat.height + 6 * scale) * down,
                           width: topicWidth, height: lineHeight * CGFloat(lines.rows.count) * zoom)
        return Frame(category: cat, topic: title, categoryScale: catScale, topicScale: zoom,
                     chevron: hasTopic ? max(0, 1 - down * 2) : 0)
    }
}
