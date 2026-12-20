package com.example.daftar.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

@Composable
fun AppText(text: String, style: TextStyle, color: Color, modifier: Modifier = Modifier, align: TextAlign? = null, maxLines: Int = Int.MAX_VALUE) =
    Text(text = text, modifier = modifier, color = color, style = style, textAlign = align, maxLines = maxLines, overflow = TextOverflow.Ellipsis)

fun filterAmount(s: String) = s.filter { it.isDigit() || it == '.' }

@Composable
fun CircleIconButton(
    icon: ImageVector, desc: String, onClick: () -> Unit, tint: Color,
    modifier: Modifier = Modifier, size: Dp = 44.dp, iconSize: Dp = 20.dp,
    bg: Color = P.container, borderColor: Color? = P.outline,
) {
    Box(
        modifier.size(size).clip(Rad.full).background(bg)
            .then(if (borderColor != null) Modifier.border(1.dp, borderColor, Rad.full) else Modifier)
            .clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = desc },
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = tint, modifier = Modifier.size(iconSize)) }
}

@Composable
fun SolidButton(
    text: String, onClick: () -> Unit, bg: Color, fg: Color, modifier: Modifier = Modifier,
    icon: ImageVector? = null, iconSize: Dp = 18.dp, minHeight: Dp = 48.dp,
    style: TextStyle = Type.labelLg, borderColor: Color? = null, hPad: Dp = 16.dp, gap: Dp = 4.dp,
) {
    Row(
        modifier.heightIn(min = minHeight).clip(Rad.md).background(bg)
            .then(if (borderColor != null) Modifier.border(1.dp, borderColor, Rad.md) else Modifier)
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = hPad, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(gap, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) Icon(icon, null, tint = fg, modifier = Modifier.size(iconSize))
        AppText(text, style, fg)
    }
}

@Composable
fun AppTextField(
    value: String, onValueChange: (String) -> Unit, placeholder: String, modifier: Modifier = Modifier,
    minHeight: Dp = 48.dp, textStyle: TextStyle = Type.bodyMd, bg: Color = P.container,
    center: Boolean = false, keyboardType: KeyboardType = KeyboardType.Text, singleLine: Boolean = true,
    hPad: Dp = 16.dp, vPad: Dp = 8.dp, trailing: (@Composable BoxScope.() -> Unit)? = null,
) {
    val src = remember { MutableInteractionSource() }
    val focused by src.collectIsFocusedAsState()
    val borderColor by animateColorAsState(if (focused) Tok.Primary else P.outline, tween(Motion.StateMs, easing = Motion.State), label = "fieldBorder")
    val align = if (center) TextAlign.Center else TextAlign.Start
    val pos = when { center -> Alignment.Center; singleLine -> Alignment.CenterStart; else -> Alignment.TopStart }
    BasicTextField(
        value = value, onValueChange = onValueChange, modifier = modifier.fillMaxWidth(),
        textStyle = textStyle.copy(color = P.onSurface, textAlign = align), singleLine = singleLine,
        keyboardOptions = KeyboardOptions(keyboardType = keyboardType), cursorBrush = SolidColor(Tok.Primary),
        interactionSource = src,
        decorationBox = { inner ->
            Box(
                Modifier.fillMaxWidth().heightIn(min = minHeight).clip(Rad.md).background(bg)
                    .border(if (focused) 2.dp else 1.dp, borderColor, Rad.md)
                    .padding(horizontal = hPad, vertical = vPad),
                contentAlignment = pos,
            ) {
                Box(Modifier.fillMaxWidth(), contentAlignment = pos) {
                    if (value.isEmpty()) AppText(placeholder, textStyle, P.onVariant, Modifier.fillMaxWidth(), align)
                    inner()
                }
                trailing?.invoke(this)
            }
        },
    )
}

@Composable
fun ToastPill(text: String, modifier: Modifier = Modifier) {
    Row(
        modifier.clip(Rad.full).background(Tok.SummarySurface).border(1.dp, Tok.DarkOutline, Rad.full)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.CheckCircle, null, tint = Tok.Positive, modifier = Modifier.size(18.dp))
        AppText(text, Type.labelSm, Tok.OnSummary)
    }
}

@Composable
fun ModalCard(content: @Composable ColumnScope.() -> Unit) {
    Column(
        Modifier.widthIn(max = 384.dp).fillMaxWidth().clip(Rad.xl).background(P.container).border(1.dp, P.outline, Rad.xl)
            // يمنع وصول النقرات إلى طبقة التعتيم
            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {}
            .verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp), content = content,
    )
}

@Composable
fun ModalHeader(title: String, subtitle: String, onClose: () -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AppText(title, Type.headlineMd, P.onSurface)
            AppText(subtitle, Type.bodySm, P.onVariant)
        }
        CircleIconButton(Icons.Outlined.Close, "إغلاق", onClose, tint = P.onSurface, size = 40.dp, bg = P.containerLow, borderColor = null)
    }
}
