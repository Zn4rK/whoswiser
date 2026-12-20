import XCTest

final class TopicMotionTests: XCTestCase {
    func testOwlTapsDoNotRestartExtendOrQueueASpin() {
        var spin = OwlSpin()
        let start = ContinuousClock.now
        XCTAssertNil(spin.activeStart(at: start))
        spin.tap(at: start)
        let first = spin
        for ms in [0, 40, 440, 780, 1159] {
            let now = start.advanced(by: .milliseconds(ms))
            spin.tap(at: now)
            XCTAssertEqual(spin, first)
            XCTAssertEqual(spin.activeStart(at: now), start)
        }
        let landed = start.advanced(by: .milliseconds(1160))
        XCTAssertNil(spin.activeStart(at: landed))
        spin.tap(at: landed)
        XCTAssertEqual(spin.activeStart(at: landed), landed)
        XCTAssertNil(spin.activeStart(at: landed.advanced(by: .seconds(2))))
    }

    func testStreaksIgnoreDuplicatesAndResetAfterMissesOrNewGames() {
        var runs = AnswerRuns()
        let key = "room/ABCD/1"
        for i in 0...1 { _ = runs.record(key, round: 0, index: i, correct: true) }
        let third = runs.record(key, round: 0, index: 2, correct: true)
        XCTAssertEqual(third?.count, 3)
        let duplicate = runs.record(key, round: 0, index: 2, correct: true)
        XCTAssertEqual(duplicate?.awardedAt, third?.awardedAt)
        XCTAssertNotNil(third?.awardedAt)
        XCTAssertNil(runs.record(key, round: 0, index: 1, correct: false))
        let replay = runs.record("room/ABCD/2", round: 0, index: 0, correct: true, submitted: false)
        XCTAssertEqual(replay?.count, 1)
        XCTAssertNil(replay?.awardedAt)
        XCTAssertEqual(runs.record(key, round: 0, index: 4, correct: true)?.count, 1)
        let miss = runs.record(key, round: 0, index: 5, correct: false)
        XCTAssertEqual(miss?.count, 0)
        XCTAssertNil(miss?.awardedAt)
    }

    func testTimerRingClampsIntroAndExpiresAtDeadline() {
        let intro = QuizTime(remaining: .milliseconds(20650), limitMs: 20000)
        XCTAssertEqual(intro.fraction, 1)
        XCTAssertEqual(intro.seconds, 20)
        let midway = QuizTime(remaining: .milliseconds(10000), limitMs: 20000)
        XCTAssertEqual(midway.fraction, 0.5)
        XCTAssertEqual(midway.seconds, 10)
        XCTAssertEqual(QuizTime(remaining: .milliseconds(1), limitMs: 20000).seconds, 1)
        let done = QuizTime(remaining: .milliseconds(-150), limitMs: 20000)
        XCTAssertEqual(done.fraction, 0)
        XCTAssertEqual(done.seconds, 0)
    }

    func testRoomClockKeepsOneServerStartFromIntroToReveal() {
        let now = ContinuousClock.now
        let clock = RoomQuestionClock(code: "ABC123", game: 1, index: 0, startsAt: 1650,
                                      serverNow: 1000, limitMs: 20000, previous: nil, now: now)
        XCTAssertEqual(clock.start, now.advanced(by: .milliseconds(650)))
        XCTAssertEqual(clock.secondsLeft(at: now), 20)
        XCTAssertFalse(clock.isOpen(at: now.advanced(by: .milliseconds(649))))
        XCTAssertTrue(clock.isOpen(at: clock.start))
        XCTAssertFalse(clock.isOpen(at: clock.deadline))
        XCTAssertEqual(clock.secondsLeft(at: now.advanced(by: .milliseconds(1650))), 19)
        XCTAssertEqual(clock.secondsLeft(at: clock.deadline.advanced(by: .seconds(2))), 0)
        for ms in [50, 450, 700, 5000, 20800] {
            let receipt = now.advanced(by: .milliseconds(ms + 120))
            let next = RoomQuestionClock(code: "ABC123", game: 1, index: 0, startsAt: 1650,
                                         serverNow: 1000 + Double(ms), limitMs: 20000, previous: clock, now: receipt)
            XCTAssertEqual(next, clock)
            if ms >= 650 {
                let motion = TopicMotion(remaining: receipt.duration(to: next.start), reduced: false)
                XCTAssertEqual(motion.travel, 0)
                XCTAssertEqual(motion.iconProgress, 1)
                XCTAssertEqual(motion.answer(3), 1)
            }
        }
    }

    func testTapContinuesAcrossPreviewAndServerHandoff() {
        let start = ContinuousClock.now
        let tap = TopicPress("Djur", at: start)
        let halfway = start.advanced(by: .milliseconds(210))
        XCTAssertEqual(tap.progress(at: start), 0)
        XCTAssertEqual(tap.progress(at: halfway), 0.5, accuracy: 0.001)
        XCTAssertEqual(tap.pose(for: "Djur", intro: 0.1, at: halfway), 0.5, accuracy: 0.001)
        XCTAssertEqual(tap.pose(for: "Djur", intro: 0.9, at: halfway), 0.9)
        XCTAssertEqual(tap.pose(for: "Djur", intro: 1, at: halfway), 1)
        XCTAssertEqual(tap.pose(for: "Djur", intro: 0, at: start.advanced(by: .seconds(2))), 1)
        // The mixed die must not consume any of the actual category's movement.
        let mixed = TopicPress(nil, at: start)
        XCTAssertEqual(mixed.title, "Blandat")
        XCTAssertEqual(mixed.pose(for: "Djur", intro: 0.1, at: halfway), 0.1)
    }

    func testOnlyAnotherTapRestartsTheSelectedAvatarOrVote() {
        let start = ContinuousClock.now
        let first = TopicPress("Film", at: start)
        let again = start.advanced(by: .milliseconds(420))
        XCTAssertEqual(first.progress(at: again), 1)
        XCTAssertEqual(first.progress(at: again.advanced(by: .seconds(60))), 1)
        let second = TopicPress("Film", at: again)
        XCTAssertNotEqual(first, second)
        XCTAssertEqual(second.progress(at: again), 0)
        XCTAssertEqual(second.progress(at: again.advanced(by: .milliseconds(105))), 0.25, accuracy: 0.001)
    }

    func testCategoryModelUsesTheQuestionClockAndHoldsTheFinalPose() {
        for previewed in [false, true] {
            let duration = previewed ? 420 : 650
            func pose(_ remaining: Int, reduced: Bool = false) -> Double {
                TopicMotion(remaining: .milliseconds(remaining), reduced: reduced, previewed: previewed).iconProgress
            }
            XCTAssertEqual(pose(duration + 100), 0)
            XCTAssertEqual(pose(duration), 0)
            XCTAssertEqual(pose(duration / 2), 0.5, accuracy: 0.001)
            XCTAssertEqual(pose(0), 1)
            XCTAssertEqual(pose(-5100), 1)
            XCTAssertEqual(pose(duration, reduced: true), 1)
        }
    }

    func testReopeningMidQuestionAndChangingSlot() {
        let now = ContinuousClock.now
        let first = RoomQuestionClock(code: "ABC123", game: 1, index: 0, startsAt: 1650,
                                      serverNow: 6650, limitMs: 20000, previous: nil, now: now)
        XCTAssertTrue(first.isOpen(at: now))
        XCTAssertEqual(first.secondsLeft(at: now), 15)
        for (code, game, index) in [("ABC123", 1, 1), ("ABC123", 2, 0), ("DEF456", 1, 0)] {
            let next = RoomQuestionClock(code: code, game: game, index: index, startsAt: 7200,
                                         serverNow: 6900, limitMs: 20000, previous: first, now: now)
            XCTAssertFalse(next.isOpen(at: now))
            XCTAssertEqual(now.duration(to: next.start), .milliseconds(300))
        }
    }

    func testSharedScreenFitsFourAnswersBelowHeading() {
        for size in [CGSize(width: 277, height: 298), CGSize(width: 350, height: 510),
                     CGSize(width: 524, height: 156), CGSize(width: 690, height: 223),
                     CGSize(width: 900, height: 498)] {
            let grid = RoomGrid(available: size)
            XCTAssertEqual(grid.columns * grid.rows, 4)
            XCTAssertGreaterThanOrEqual(grid.rowHeight, 44)
            XCTAssertGreaterThanOrEqual(grid.questionHeight, 44)
            XCTAssertEqual(CGFloat(grid.rows) * (grid.rowHeight + grid.gap) + grid.questionHeight,
                           size.height, accuracy: 0.01)
        }
        let inline = TopicLines(words: [126, 35, 155], gap: 6, width: 270, height: 200, singleLine: true)
        XCTAssertEqual(inline.rows, [0..<3])
        XCTAssertLessThanOrEqual(inline.restingScale * 328, 270)
    }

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
        }
        for ms in [650, 2000, 25_000] {
            XCTAssertEqual(frame(ms).travel, 0)
            XCTAssertEqual(frame(ms).question, 1)
            XCTAssertEqual(frame(ms).answer(3), 1)
        }
    }

    func testChoiceHandsOffWithoutReplayingTheCategory() {
        let picked = TopicMotion(remaining: .milliseconds(420), reduced: false, previewed: true)
        XCTAssertEqual(picked.eyebrow, 1)
        XCTAssertEqual(picked.travel, 1)
        XCTAssertEqual(picked.word(0), 0)
        let settling = TopicMotion(remaining: .milliseconds(300), reduced: false, previewed: true)
        XCTAssertLessThan(settling.travel, 1)
        XCTAssertEqual(settling.word(2), 1)
        XCTAssertEqual(settling.question, 0)

        for width in [238, 320, 610] {
            func frame(_ words: [CGFloat]) -> CGRect {
                let layout = TopicLayout(content: CGSize(width: CGFloat(width), height: 480), size: 1,
                                         category: 128, words: words, gap: 5, lineHeight: 21, compact: false)
                return layout.frame(travel: picked.travel, previewed: true).category
            }
            XCTAssertEqual(frame([]), frame([75]))
            XCTAssertEqual(frame([]), frame([105, 28, 122]))
        }
        let still = TopicMotion(remaining: .milliseconds(420), reduced: true, previewed: true)
        XCTAssertEqual(still.travel, 0)
        XCTAssertEqual(still.answer(0), 0)
        for left in [0, -5000] {
            let live = TopicMotion(remaining: .milliseconds(left), reduced: false, previewed: true)
            XCTAssertEqual(live.travel, 0)
            XCTAssertEqual(live.answer(3), 1)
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

    func testOneLabelForRepeatedOrMissingTopics() {
        XCTAssertEqual(TopicLabels(category: "Sport", topic: " SPORT ").topic, "")
        XCTAssertEqual(TopicLabels(category: "Historia", topic: "Kategori").topic, "")
        let generic = TopicLabels(category: "Kategori", topic: "Vikingar")
        XCTAssertEqual(generic.category, "Vikingar")
        XCTAssertEqual(generic.topic, "")
        XCTAssertEqual(TopicLabels(category: "Musik", topic: "Opera").topic, "Opera")
    }

    func testTopicDoesNotCrossCategoryDuringTheIntro() {
        for width in [228, 295, 350, 492, 700] {
            let layout = TopicLayout(content: CGSize(width: width, height: 205), size: 1,
                                     category: 185, words: [130, 77], gap: 5, lineHeight: 21, compact: width > 400)
            XCTAssertEqual(layout.stacked, width < 400)
            for i in 0...100 {
                let frame = layout.frame(travel: CGFloat(i) / 100)
                XCTAssertFalse(frame.category.intersects(frame.topic))
                XCTAssertLessThanOrEqual(max(frame.category.maxX, frame.topic.maxX), CGFloat(width))
                if i == 0 {
                    XCTAssertEqual(frame.category.minX, 0)
                    XCTAssertLessThanOrEqual(frame.topic.maxY, layout.height + 0.01)
                }
            }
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
