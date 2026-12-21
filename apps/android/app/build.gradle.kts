plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

val hostedQuiz = "https://whoswiser.com"
val origin = providers.gradleProperty("quizOrigin").orElse(hostedQuiz).get().trimEnd('/')
val castId = providers.gradleProperty("castAppId").orElse(if (origin == hostedQuiz) "DF92C4B2" else "").get()
require(origin.matches(Regex("https?://[a-zA-Z0-9._-]+(:[0-9]+)?")))
require(castId.isEmpty() || castId.matches(Regex("[0-9A-Fa-f]{8}")))

val prepareBrand = tasks.register<Sync>("prepareBrand") {
    from(rootProject.file("../../brand")) {
        include("owl.png", "wordmark.png", "play-sofa.webp", "play-trophy.webp", "play-duel.webp", "friends.png", "code.png",
            "google.png", "apple.png")
        rename { it.removePrefix("play-") }
        into("drawable-nodpi")
    }
    from(rootProject.file("../../brand")) {
        include("owl.bin", "duel.bin", "sofa.bin", "trophy.bin", "friends.bin", "code.bin", "owl.vert", "owl.frag")
        rename { it.replace(".", "_") }
        into("raw")
    }
    from(rootProject.file("../../brand/topics")) {
        include("*.bin")
        rename { "topic_" + it.removeSuffix(".bin").replace("-", "_") + "_bin" }
        into("raw")
    }
    from(rootProject.file("../../brand/Categories.xcassets")) {
        include("*.imageset/*.png")
        includeEmptyDirs = false
        eachFile { path = "drawable-nodpi/topic_" + name.replace("-", "_") }
    }
    from(rootProject.file("../../brand/familjen_grotesk.ttf")) { into("font") }
    from(rootProject.file("../../brand/familjen_ofl.txt")) { into("raw") }
    from(rootProject.file("../../brand/google_sans.ttf")) { into("font") }
    from(rootProject.file("../../brand/google_ofl.txt")) { into("raw") }
    into(layout.buildDirectory.dir("generated/brand"))
}

android {
    namespace = "com.whoswiser"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.whoswiser"
        minSdk = 26
        targetSdk = 35
        versionCode = 37
        versionName = "0.8.10"
        buildConfigField("String", "ORIGIN", "\"$origin\"")
        buildConfigField("String", "CAST_ID", "\"$castId\"")
    }
    sourceSets["main"].res.srcDir(layout.buildDirectory.dir("generated/brand"))
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

tasks.named("preBuild").configure { dependsOn(prepareBrand) }
kotlin { compilerOptions.jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }

dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.05.01"))
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.browser:browser:1.8.0")
    implementation("com.google.android.gms:play-services-cast-framework:22.0.0")
    implementation("com.google.zxing:core:3.5.3")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.8.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("com.squareup.okhttp3:mockwebserver:4.12.0")
}
