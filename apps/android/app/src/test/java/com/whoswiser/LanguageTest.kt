package com.whoswiser

import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test
import org.w3c.dom.Element
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory

// Local JVM tests have generated R ids but no Android Resources instance.
private fun strings(folder: String): Map<Int, String> {
    val file = File("src/main/res/$folder/strings.xml")
    val rows = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(file).getElementsByTagName("string")
    return (0 until rows.length).associate { index ->
        val item = rows.item(index) as Element
        val id = R.string::class.java.getField(item.getAttribute("name")).getInt(null)
        id to item.textContent.removeSurrounding("\"").replace("\\n", "\n")
    }
}

private val sv by lazy { strings("values-sv") }
private val en by lazy { strings("values") }

abstract class SwedishTextTest {
    init { txt = GameText(sv::getValue) }
}

class LanguageTest : SwedishTextTest() {
    @Test fun catalogsHaveTheSameKeysAndArguments() {
        assertEquals(sv.keys, en.keys)
        val placeholder = Regex("%[1-9]\\$" + "s")
        fun args(text: String) = placeholder.findAll(text).map { it.value }.sorted().toList()
        for ((key, text) in sv) {
            assertEquals(text, args(text), args(en.getValue(key)))
            assertTrue(text.isNotBlank() && en.getValue(key).isNotBlank())
        }
    }

    @Test fun englishLabelsPreserveCategoryKeysAndAnswers() {
        val categories = Json.parseToJsonElement(File("../../../questions/taxonomy.json").readText())
            .jsonObject.getValue("categories").jsonArray.map { it.jsonObject }
        val swedish = bundledTopics
        assertEquals("sv", gameLocale.language)
        assertEquals("50 %", shareOf(.5))
        txt = GameText(en::getValue)
        assertEquals("en", gameLocale.language)
        assertEquals("50%", shareOf(.5))
        assertEquals("1.4 s", seconds(1400))
        assertEquals("Question 1 of 10", questionLabel(1, 10))
        assertEquals("Mixed", topicName(MIXED))
        assertEquals(swedish.toSet(), bundledTopics.toSet())
        assertEquals("Animals", topicName(bundledTopics.first()))
        for (row in categories) {
            val key = row.getValue("sv").jsonPrimitive.content
            val title = row.getValue("en").jsonPrimitive.content
            assertEquals(title, topicName(key))
            assertEquals(title, topicName(row.getValue("id").jsonPrimitive.content))
            assertEquals(key, openRequest(key).getValue("category").jsonPrimitive.content)
        }
        assertEquals("Djur (you)", AnswerVoter("Djur", true).label)
        assertEquals("Djur", ResultRow("What?", "X", "wrong", .2, yourAnswer = "Djur").mistake)
        assertEquals("This question has closed.", ApiError("wrong_question").message)
        assertEquals("https://whoswiser.com/support?lang=en", pageLink("https://whoswiser.com/support"))
    }

    @Test fun selectedLanguageTravelsWithoutChangingTheWireKeys() = runBlocking {
        txt = GameText(en::getValue)
        MockWebServer().use { server ->
            for (choice in listOf("", "sv", "en")) {
                QuestionLanguage.setPreference(choice)
                val code = choice.ifEmpty { "en" }
                server.enqueue(MockResponse().setBody("{}"))
                exchange(server.url("/api/duels/d/category").toUrl(), "token", openRequest("Djur")) {
                    it.inputStream.close()
                }
                val request = server.takeRequest()
                assertEquals(code, request.getHeader("X-Question-Language"))
                assertEquals(openRequest("Djur"), wire.parseToJsonElement(request.body.readUtf8()))
            }
        }
        txt = GameText(sv::getValue)
        QuestionLanguage.setPreference("")
    }
}
