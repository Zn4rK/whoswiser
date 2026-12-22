package com.whoswiser

import kotlinx.coroutines.*
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.Assert.*
import org.junit.Test
import java.util.concurrent.TimeUnit

class AnswerStreamTest : SwedishTextTest() {
    private val first = """{"questionId":"abc","correct":true,"timedOut":false,"correctChoice":1,"elapsedMs":3251,"explanation":null,"source":null,"opponent":null,"done":false}"""
    private val second = first.dropLast(1) + ""","stats":{"difficulty":"easy","correctShare":0.84}}"""

    private fun stream(text: String) = MockResponse()
        .setHeader("Content-Type", "application/x-ndjson; charset=UTF-8")
        .setBody(text)

    @Test fun delayedStatsDoNotDelayTheVerdict() = runBlocking {
        MockWebServer().use { server ->
            val line = first + "\n"
            server.enqueue(stream(line + second + "\n").throttleBody(line.toByteArray().size.toLong(), 1, TimeUnit.SECONDS))
            val url = server.url("/api/duels/d/answer").toUrl()
            val delivered = CompletableDeferred<Answer>()
            val finalStats = async {
                postAnswer(url, "guest", emptyBody) { delivered.complete(it) }
            }
            val answer = withTimeout(5_000) { delivered.await() }
            assertTrue(answer.correct)
            assertNull(answer.stats)
            assertFalse(finalStats.isCompleted)
            val request = server.takeRequest()
            assertEquals("application/x-ndjson", request.getHeader("Accept"))
            assertEquals("android", request.getHeader("X-WhosWiser-Client"))
            assertEquals("Bearer guest", request.getHeader("Authorization"))
            // The mock server has sent only the first line. Reading the whole body would fail this.
            delay(100)
            assertFalse(finalStats.isCompleted)
            assertEquals(Stats("easy", .84), finalStats.await())
            assertEquals(1, server.requestCount)
        }
    }

    @Test fun absentOrInvalidStatsNeverRepeatOrInvalidateAnAnswer() = runBlocking {
        MockWebServer().use { server ->
            val url = server.url("/api/pool/sets/s1/answer").toUrl()
            val tails = listOf("", "{", second.replace("abc", "different"))
            for (tail in tails) {
                server.enqueue(stream(first + "\n" + tail))
                var calls = 0
                val stats = postAnswer(url, "guest", emptyBody) { answer ->
                    calls++
                    assertEquals("abc", answer.questionId)
                }
                assertEquals(1, calls)
                assertNull(stats)
            }
            assertEquals(tails.size, server.requestCount)
        }
    }

    @Test fun ordinaryJsonAndErrorsStillWork() = runBlocking {
        MockWebServer().use { server ->
            val url = server.url("/api/pool/sets/s1/answer").toUrl()
            server.enqueue(MockResponse().setHeader("Content-Type", "application/json").setBody(second))
            var answer: Answer? = null
            assertNull(postAnswer(url, "guest", emptyBody) { answer = it })
            assertEquals(Stats("easy", .84), answer?.stats)
            server.enqueue(MockResponse().setResponseCode(409).setHeader("Content-Type", "application/json")
                .setBody("""{"error":{"code":"wrong_question","message":"Fel fråga"}}"""))
            val failure = runCatching { postAnswer(url, "guest", emptyBody) { fail("Unexpected verdict") } }.exceptionOrNull()
            assertEquals("wrong_question", (failure as ApiError).code)
        }
    }
}
