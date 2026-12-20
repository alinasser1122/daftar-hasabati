# دفتر حساباتي — Jetpack Compose

## الملفات
`MainActivity.kt` + مجلد `ui/` (Theme, Model, Components, Navigation, HomeScreen, PersonDetailScreen, NotesScreen, SettingsScreen, Overlays)
انسخها إلى `app/src/main/java/com/example/daftar/` (غيّر اسم الحزمة إن لزم).

## الخطوط
حمّل IBM Plex Sans Arabic وضع الملفات في `res/font/` بهذه الأسماء:
ibm_plex_sans_arabic_regular.ttf · _medium.ttf · _semibold.ttf · _bold.ttf

## build.gradle.kts (app)
```kotlin
val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
implementation(composeBom)
implementation("androidx.compose.material3:material3")
implementation("androidx.compose.material:material-icons-extended")
implementation("androidx.activity:activity-compose:1.9.3")
implementation("androidx.navigation:navigation-compose:2.8.5")
implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
```
minSdk 26 · `android:supportsRtl="true"` في AndroidManifest.
