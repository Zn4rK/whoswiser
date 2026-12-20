import XCTest

final class TopicMotionTests: XCTestCase {
    func testOneContinuousHeadingAndNoDelayAfterStart() {
        func frame(_ elapsed: Int) -> TopicMotion {
            TopicMotion(remaining: .milliseconds(650 - elapsed), reduced: false)
        }
        XCTAssertGreaterThan(frame(35).word(0), frame(35).word(2))
        XCTAssertEqual(frame(180).word(8), 1)
        XCTAssertEqual(frame(235).travel, 1)
        XCTAssertGreaterThan(frame(250).travel, 0.98)
        XCTAssertLessThan(frame(475).travel, 0.08)
        XCTAssertEqual(frame(560).travel, 0)
        XCTAssertEqual(frame(475).question, 0)
        XCTAssertGreaterThan(frame(540).answer(0), frame(540).answer(3))
        XCTAssertEqual(frame(620).travel, 0)
        for ms in stride(from: 235, through: 650, by: 10) {
            XCTAssertLessThanOrEqual(frame(ms).travel, frame(ms - 1).travel)
            XCTAssertEqual(frame(ms).word(0), 1)
            XCTAssertEqual(frame(ms).underline, 1)
        }
        for ms in [650, 2000, 25_000] {
            XCTAssertEqual(frame(ms).travel, 0)
            XCTAssertEqual(frame(ms).question, 1)
            XCTAssertEqual(frame(ms).answer(3), 1)
        }
    }

    func testReduceMotionKeepsHeaderStillAndAnswersInSync() {
        for ms in [650, 375, 1, 0, -250] {
            let frame = TopicMotion(remaining: .milliseconds(ms), reduced: true)
            XCTAssertEqual(frame.travel, 0)
            XCTAssertEqual(frame.word(2), 1)
            XCTAssertEqual(frame.answer(0), ms > 0 ? 0 : 1)
            XCTAssertEqual(frame.question, frame.answer(3))
        }
    }

    func testLongTopicsFitAtBothSizes() {
        let short = TopicLines(words: [70, 50], gap: 6, width: 272, height: 600)
        XCTAssertEqual(short.rows, [0..<2])
        XCTAssertEqual(short.zoom, 1.8)
        let long = TopicLines(words: [126, 35, 155], gap: 6, width: 272, height: 600)
        XCTAssertEqual(long.rows, [0..<2, 2..<3])
        XCTAssertLessThanOrEqual(long.zoom * 167, 272)
        XCTAssertEqual(long.restingScale, 1)
        let single = TopicLines(words: [345], gap: 6, width: 272, height: 210)
        XCTAssertLessThanOrEqual(single.zoom * 345, 272)
        XCTAssertLessThanOrEqual(single.restingScale * 345, 272)
    }
}
