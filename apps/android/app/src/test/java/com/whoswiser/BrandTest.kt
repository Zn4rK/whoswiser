package com.whoswiser

import androidx.compose.ui.graphics.Color
import java.io.File
import java.nio.ByteBuffer
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class BrandTest : SwedishTextTest() {
    @Test fun launcherUsesItsOwnAdaptivePortraitAndThemedMask() {
        val launcher = File("src/main/res/mipmap-anydpi-v26/ic_launcher.xml").readText()
        assertTrue(launcher.contains("@drawable/launcher_owl\""))
        assertTrue(launcher.contains("@drawable/launcher_owl_mono\""))
        val icon = File("build/generated/brand/drawable-nodpi/launcher_owl.png")
        val header = ByteBuffer.wrap(icon.readBytes())
        assertEquals(108 * 4, header.getInt(16))
        assertEquals(108 * 4, header.getInt(20))
        assertEquals(6, header.get(25).toInt()) // RGBA, so the adaptive background can show.
    }

    @Test fun antiAliasingTriesMultisamplingBeforeIncreasingTheBufferSize() {
        val attempts = mutableListOf<Int>()
        val mode = RigSampling.choose(360, 360) { attempts.add(it.samples); it.samples == 2 }
        assertEquals(listOf(4, 2), attempts)
        assertEquals(1, mode.scale(360, 360))
        assertEquals(RigSampling.MSAA4, RigSampling.choose(144, 144) { true })
    }

    @Test fun devicesWithoutMultisamplingSupersampleSmallViewsAndKeepTheIconCacheSize() {
        val side = RigIcons.SIDE
        val mode = RigSampling.choose(side, side) { it.samples == 0 }
        assertEquals(2, mode.scale(side, side))
        assertEquals(2, mode.scale(360, 400))
        assertEquals(1, mode.scale(1080, 400))
        assertEquals(RigSampling.NATIVE, RigSampling.choose(400, 1080) { it.samples == 0 })
        assertEquals(RigSampling.NATIVE, RigSampling.choose(side, side) { it == RigSampling.NATIVE })
    }

    @Test fun livePiecesMoveAndReturnToRestWithTheirOwnMatrixStride() {
        for (model in listOf("duel", "sofa", "trophy")) {
            val mesh = RigMesh(File("../../../brand/$model.bin").readBytes())
            fun pose(t: Float) = FloatArray(mesh.bones * 16).also { mesh.interpolate(0, t, it) }
            val start = pose(0f)
            assertArrayEquals(model, start, pose(1f), .00001f)
            val mid = pose(.5f)
            assertTrue(model, mid.indices.any { kotlin.math.abs(mid[it] - start[it]) > .01f })
            val before = pose(17f / 35f)
            val after = pose(18f / 35f)
            val expected = FloatArray(mid.size) { (before[it] + after[it]) / 2f }
            assertArrayEquals(model, expected, mid, .00001f)
        }
    }

    @Test fun owlKeepsAllSevenGesturesAndSeparateAccessoryRanges() {
        val mesh = RigMesh(File("../../../brand/owl.bin").readBytes())
        assertTrue(mesh.body < mesh.crown && mesh.crown < mesh.flower)
        val pose = FloatArray(mesh.bones * 16)
        for (clip in 0..6) {
            pose.fill(Float.NaN)
            mesh.interpolate(clip, 1f, pose)
            assertTrue(pose.all { it.isFinite() })
        }
    }

    @Test fun repeatedOwlPressesKeepOneAnimationUntilItLands() {
        val first = OwlSpin.request(null)
        val initial = RigAnimation(spin = first, hat = "crown", idle = true)
        repeat(30) {
            assertEquals(initial, initial.copy(spin = OwlSpin.request(first)))
        }
        first.finish()
        val next = OwlSpin.request(first)
        assertNotSame(first, next)
        // A late cancellation on the old surface cannot unlock the new spin.
        first.finish()
        assertSame(next, OwlSpin.request(next))
    }

    @Test fun everyTopicUsesItsOwnBundled3dPosterAndMatchingMesh() {
        val categories = Json.parseToJsonElement(File("../../../questions/taxonomy.json").readText())
            .jsonObject.getValue("categories").jsonArray.associate {
                it.jsonObject.getValue("sv").jsonPrimitive.content to it.jsonObject.getValue("id").jsonPrimitive.content
            }
        assertEquals(categories.keys, bundledTopics.toSet())
        val topics = categories + mapOf(MIXED to "mixed", "Framtida ämne" to "unknown")
        for ((name, id) in topics) {
            val resource = "topic_" + id.replace('-', '_')
            val still = R.drawable::class.java.getField(resource).getInt(null)
            val model = R.raw::class.java.getField(resource + "_bin").getInt(null)
            for (key in listOf(name, id)) {
                assertEquals(key, still, topicIcon(key))
                assertEquals(key, model, topicModel(key))
            }
            val poster = File("build/generated/brand/drawable-nodpi/$resource.png")
            val original = File("../../../brand/Categories.xcassets/$id.imageset/$id.png")
            val bytes = poster.readBytes()
            assertArrayEquals(name, original.readBytes(), bytes)
            // PNG IHDR stores width, height and colour type in network byte order.
            val header = ByteBuffer.wrap(bytes)
            assertEquals(name, 192, header.getInt(16))
            assertEquals(name, 192, header.getInt(20))
            assertEquals(name, 6, header.get(25).toInt()) // RGBA
        }
        assertFalse(File("src/main/res").walkTopDown().any { it.name.startsWith("topic_") && it.extension == "xml" })
    }

    @Test fun oldNamesUseTheSame3dArtAsCurrentCategories() {
        val aliases = mapOf("Djur och natur" to "Djur", "Språk" to "Språk och ord",
            "Konst och kultur" to "Konst och design", "Film och tv" to "Film", "Film & TV" to "Film",
            "Sport och spel" to "Sport", "Samhälle" to "Vardag och traditioner")
        for ((old, current) in aliases) {
            assertEquals(old, topicIcon(current), topicIcon(old))
            assertEquals(old, topicModel(current), topicModel(old))
        }
    }

    @Test fun activeTopicRigsIncludeEverySubjectAndTheMixedAndUnknownFallbacks() {
        val categories = Json.parseToJsonElement(File("../../../questions/taxonomy.json").readText())
            .jsonObject.getValue("categories").jsonArray.associate {
                it.jsonObject.getValue("sv").jsonPrimitive.content to it.jsonObject.getValue("id").jsonPrimitive.content
            } + mapOf(MIXED to "mixed", "Framtida ämne" to "unknown")
        val ids = categories.keys.map(::topicModel)
        assertEquals(ids.size, ids.toSet().size)
        assertEquals(R.raw.topic_mixed_bin, topicModel(MIXED))
        assertEquals(R.raw.topic_unknown_bin, topicModel("Framtida ämne"))
        val rigs = categories.values.map { "topics/$it" } + listOf("friends", "code")
        for (name in rigs) {
            val mesh = RigMesh(File("../../../brand/$name.bin").readBytes())
            val pose = FloatArray(mesh.bones * 16)
            mesh.interpolate(0, 0f, pose)
            val initial = pose.copyOf()
            val moved = (1..35).map { frame ->
                mesh.interpolate(0, frame / 35f, pose)
                assertTrue(name, pose.all { it.isFinite() })
                !initial.contentEquals(pose)
            }
            assertTrue(name, moved.any { it })
            assertArrayEquals(name, initial, pose, .00001f)
        }
    }

    @Test fun allFiveGamePiecesFitInTheSharedRestPoseCache() {
        assertTrue(5 * RigIcons.SIDE * RigIcons.SIDE * 4 <= RigIcons.BUDGET)
    }

    @Test fun paperFollowsTheTaxonomyEvenWhenThePickerIsAlphabetical() {
        val colors = listOf(Color(0xFFFFE5D4), Color(0xFFE9E2FF), Color(0xFFD4F5E9), Color(0xFFFFEEBB))
        val categories = Json.parseToJsonElement(File("../../../questions/taxonomy.json").readText())
            .jsonObject.getValue("categories").jsonArray.map { it.jsonObject.getValue("sv").jsonPrimitive.content }
        categories.forEachIndexed { index, name ->
            assertEquals(name, colors[index % 4], topicPaper(name))
        }
        assertEquals(topicPaper("Djur"), topicPaper("Djur och natur"))
        assertEquals(topicPaper("Språk och ord"), topicPaper("Språk"))
        assertEquals(colors[1], topicPaper(MIXED))
        assertEquals(colors[1], topicPaper("Framtida ämne"))
    }

    @Test fun countdownAndQuestionNarrationAreSharedAcrossModes() {
        assertEquals("Fråga 1 av 10", questionLabel(1, 10))
        assertEquals("Fråga 21 av 120", questionLabel(21, 120))
        assertEquals(listOf(10L, 10L, 2L, 1L, 1L, 0L, 0L),
            listOf(10_000L, 9_999L, 1_001L, 1_000L, 1L, 0L, -50L).map(::secondsLeft))
    }

    @Test fun categoriesAreSelectableBeforeCountsAndStayInPlaceWhenTheyArrive() {
        val local = PoolChoices(null)
        assertTrue(local.shelves.isEmpty())
        assertTrue(local.available(null))
        assertTrue(local.topics.all(local::available))
        val server = Pool(Shelf(setsPlayed = 3, setsTotal = 3), listOf(
            Shelf("Film", 1, 2), Shelf("Djur", 2, 2), Shelf("Nytt ämne", 0, 4)
        ))
        val refreshed = PoolChoices(server)
        assertEquals(local.topics + "Nytt ämne", refreshed.topics)
        assertTrue(refreshed.available("Film"))
        assertTrue(refreshed.available("Nytt ämne"))
        assertFalse(refreshed.available("Djur"))
        assertFalse(refreshed.available("Sport"))
        assertFalse(refreshed.available(null))
        assertNotSame(Screen.Browse(server), Screen.Browse(server))
    }

    @Test fun shareLinksUseTheSameServerAsTheGame() {
        val origin = "https://whoswiser.com"
        assertEquals("$origin/join/ABCD2", duelLink(origin, "ABCD2"))
        assertEquals("$origin/play/ABCD23", guestLink(origin, "ABCD23"))
        assertEquals("http://10.0.2.2:8787/play/ABC234", guestLink("http://10.0.2.2:8787", "ABC234"))
    }

    @Test fun onlyDuelLinksOpenTheInvitation() {
        assertEquals("ABC23", inviteCodeFrom("whoswiser", "join", listOf("abc23")))
        assertEquals("ABC23", inviteCodeFrom("https", "whoswiser.com", listOf("join", "ABC23")))
        assertNull(inviteCodeFrom("https", "whoswiser.com", listOf("play", "ABC234")))
        assertNull(inviteCodeFrom("https", "whoswiser.com", listOf("join", "ABC234")))
        assertNull(inviteCodeFrom("https", "other.example", listOf("join", "ABC23")))
    }
}
