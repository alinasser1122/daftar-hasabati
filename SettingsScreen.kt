package com.example.daftar.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp

@Composable
fun SettingsScreen(vm: LedgerViewModel) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 16.dp, bottom = 48.dp)) {
        Row(Modifier.fillMaxWidth().padding(top = 20.dp, bottom = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(36.dp).clip(Rad.md).background(Tok.PrimaryContainer), Alignment.Center) {
                Icon(Icons.Outlined.Settings, null, tint = Tok.Primary, modifier = Modifier.size(20.dp))
            }
            AppText("الإعدادات", Type.headlineLg, P.onSurface)
        }
        Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
            Group("المظهر والعملة") {
                Row2(Icons.Outlined.DarkMode, "الوضع الداكن", "التبديل بين الوضع الفاتح والداكن") {
                    AppSwitch(vm.dark, { vm.dark = it }, Tok.Primary, "تفعيل الوضع الداكن")
                }
                Divider()
                Row2(Icons.Outlined.Payments, "العملة الافتراضية", "تظهر بجانب جميع المبالغ") {
                    Box(Modifier.clip(Rad.md).background(P.containerLow).padding(horizontal = 8.dp, vertical = 4.dp)) { AppText("ر.ي (YER)", Type.labelSm, P.onSurface) }
                }
            }
            Group("الأمان والبيانات") {
                Row2(Icons.Outlined.Lock, "قفل التطبيق برمز سري", "حماية الحسابات برمز PIN") {
                    AppSwitch(vm.pinLock, { vm.pinLock = it }, Tok.Positive, "تفعيل القفل برمز سري")
                }
                Divider()
                Row2(Icons.Outlined.CloudUpload, "النسخ الاحتياطي", "حفظ نسخة من جميع الحسابات والحركات", Tok.PositiveContainer, Tok.OnPositiveContainer, onClick = {}) { Chevron() }
                Divider()
                Row2(Icons.Outlined.CloudDownload, "استعادة البيانات", "استيراد نسخة احتياطية سابقة", onClick = {}) { Chevron() }
            }
            Group("حول التطبيق") {
                Row2(Icons.Outlined.Info, "دفتر حساباتي", "الإصدار 1.0.0", Tok.PrimaryContainer, Tok.Primary) {
                    AppText("تطبيق محلي آمن", Type.bodySm, P.onVariant)
                }
            }
        }
    }
}

@Composable private fun Divider() = HorizontalDivider(color = P.outlineVariant)
@Composable private fun Chevron() = Icon(Icons.Outlined.ChevronLeft, null, tint = P.onVariant, modifier = Modifier.size(20.dp))

@Composable
private fun Group(title: String, content: @Composable ColumnScope.() -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        AppText(title, Type.labelSm, P.onVariant, Modifier.padding(horizontal = 4.dp))
        Column(Modifier.fillMaxWidth().clip(Rad.lg).background(P.container).border(1.dp, P.outline, Rad.lg), content = content)
    }
}

@Composable
private fun Row2(
    icon: ImageVector, title: String, sub: String, tileBg: Color = P.containerLow, tileFg: Color = P.onSurface,
    onClick: (() -> Unit)? = null, trailing: @Composable () -> Unit,
) {
    Row(
        Modifier.fillMaxWidth().then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier).padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(40.dp).clip(Rad.md).background(tileBg), Alignment.Center) { Icon(icon, null, tint = tileFg, modifier = Modifier.size(20.dp)) }
            Column {
                AppText(title, Type.titleMd, P.onSurface)
                AppText(sub, Type.bodySm, P.onVariant)
            }
        }
        trailing()
    }
}

/** مفتاح 48×28 مع انزلاق ناعم للمقبض وتغيّر لون المسار */
@Composable
private fun AppSwitch(checked: Boolean, onChange: (Boolean) -> Unit, onColor: Color, desc: String) {
    val track by animateColorAsState(if (checked) onColor else P.containerHigh, tween(Motion.StateMs + 100, easing = Motion.State), label = "track")
    val bias by animateFloatAsState(if (checked) 1f else -1f, spring(dampingRatio = 0.6f, stiffness = Spring.StiffnessMedium), label = "knob")
    Box(
        Modifier.size(48.dp, 28.dp).clip(Rad.full).background(track)
            .toggleable(checked, role = Role.Switch, onValueChange = onChange).padding(4.dp),
    ) {
        Box(Modifier.align(BiasAlignment(bias, 0f)).size(20.dp).clip(Rad.full).background(LightPalette.container))
    }
}
