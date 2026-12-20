package com.example.daftar.ui

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.daftar.R

/** ألوان ثابتة من tailwind-config */
object Tok {
    val Primary = Color(0xFFD72638)
    val OnPrimary = Color(0xFFFFFFFF)
    val PrimaryContainer = Color(0xFFFFEDEB)
    val OnPrimaryContainer = Color(0xFF680010)
    val SummarySurface = Color(0xFF761624)
    val OnSummary = Color(0xFFFFFFFF)
    val Positive = Color(0xFF21865B)
    val OnPositive = Color(0xFFFFFFFF)
    val PositiveContainer = Color(0xFFE7F5EE)
    val OnPositiveContainer = Color(0xFF003822)
    val DarkOutline = Color(0xFF2F3132)
    val Scrim = Color(0xFF252525).copy(alpha = 0.4f)
}

object Sp { val xs = 4.dp; val sm = 8.dp; val md = 16.dp; val lg = 20.dp; val xl = 24.dp; val page = 16.dp }

object Rad {
    val sm: Shape = RoundedCornerShape(6.dp)
    val md: Shape = RoundedCornerShape(12.dp)
    val lg: Shape = RoundedCornerShape(16.dp)
    val xl: Shape = RoundedCornerShape(20.dp)
    val full: Shape = CircleShape
}

/** transitionDuration / transitionTimingFunction من التصميم */
object Motion {
    val Enter = CubicBezierEasing(0.2f, 0f, 0f, 1f)   // surface-enter
    val Exit = CubicBezierEasing(0.3f, 0f, 1f, 1f)    // surface-exit
    val State = CubicBezierEasing(0f, 0f, 0.58f, 1f)  // state-change (ease-out)
    const val EnterMs = 200
    const val ExitMs = 150
    const val StateMs = 100
    const val PageMs = 300
}

@Immutable
class Palette(
    val background: Color, val onBackground: Color, val onSurface: Color,
    val container: Color, val containerLow: Color, val containerHigh: Color,
    val onVariant: Color, val outline: Color, val outlineVariant: Color,
)

val LightPalette = Palette(
    background = Color(0xFFF7F7F9), onBackground = Color(0xFF252525), onSurface = Color(0xFF252525),
    container = Color(0xFFFFFFFF), containerLow = Color(0xFFF0F0F2), containerHigh = Color(0xFFE8E8EC),
    onVariant = Color(0xFF5D5E60), outline = Color(0xFF8A8D94), outlineVariant = Color(0xFFC2C4CA),
)
val DarkPalette = Palette(
    background = Color(0xFF141517), onBackground = Color(0xFFF0F0F2), onSurface = Color(0xFFF0F0F2),
    container = Color(0xFF1E2022), containerLow = Color(0xFF191B1D), containerHigh = Color(0xFF282A2D),
    onVariant = Color(0xFFAAABAD), outline = Color(0xFF4C5058), outlineVariant = Color(0xFF383B40),
)

val LocalPalette = staticCompositionLocalOf { LightPalette }
val P: Palette @Composable get() = LocalPalette.current

val Plex = FontFamily(
    Font(R.font.ibm_plex_sans_arabic_regular, FontWeight.Normal),
    Font(R.font.ibm_plex_sans_arabic_medium, FontWeight.Medium),
    Font(R.font.ibm_plex_sans_arabic_semibold, FontWeight.SemiBold),
    Font(R.font.ibm_plex_sans_arabic_bold, FontWeight.Bold),
)

private fun ts(size: Int, lh: Int, w: FontWeight) =
    TextStyle(fontFamily = Plex, fontSize = size.sp, lineHeight = lh.sp, fontWeight = w, letterSpacing = 0.sp)

object Type {
    val displayLgMobile = ts(30, 38, FontWeight.Bold)
    val headlineLg = ts(24, 32, FontWeight.Bold)
    val headlineMd = ts(20, 28, FontWeight.SemiBold)
    val titleMd = ts(16, 24, FontWeight.SemiBold)
    val bodyMd = ts(15, 22, FontWeight.Normal)
    val bodySm = ts(13, 18, FontWeight.Normal)
    val labelLg = ts(15, 20, FontWeight.SemiBold)
    val labelSm = ts(12, 16, FontWeight.Medium)
}
/** tabular-nums */
fun TextStyle.num() = copy(fontFeatureSettings = "tnum")

@Composable
fun DaftarTheme(dark: Boolean, content: @Composable () -> Unit) {
    val scheme = if (dark) darkColorScheme(primary = Tok.Primary) else lightColorScheme(primary = Tok.Primary)
    CompositionLocalProvider(
        LocalPalette provides if (dark) DarkPalette else LightPalette,
        LocalLayoutDirection provides LayoutDirection.Rtl,
    ) { MaterialTheme(colorScheme = scheme, content = content) }
}
