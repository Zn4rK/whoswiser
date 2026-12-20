package com.whoswiser

import java.io.File
import kotlinx.serialization.json.*
import org.junit.Assert.*
import org.junit.Test

class BrandTest {
    @Test fun allTopicsHaveDistinctIcons() {
        val categories = Json.parseToJsonElement(File("../../../questions/taxonomy.json").readText())
            .jsonObject.getValue("categories").jsonArray.map { it.jsonObject.getValue("sv").jsonPrimitive.content }
        assertEquals(categories.toSet(), bundledTopics.toSet())
        val icons = (categories + MIXED).map(::topicIcon)
        assertEquals(icons.size, icons.toSet().size)
        assertEquals(R.drawable.topic_die, topicIcon(MIXED))
        assertEquals(R.drawable.topic_sparkle, topicIcon("Framtida ämne"))
        assertFalse(topicIcon("Framtida ämne") in icons)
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
