package com.example.daftar.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

@Composable
fun NotesScreen(vm: LedgerViewModel, onClose: () -> Unit) {
    var body by remember { mutableStateOf("") }
    var person by remember { mutableStateOf("") }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 48.dp)) {
        item("header") {
            Row(Modifier.fillMaxWidth().padding(top = 20.dp, bottom = 16.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(36.dp).clip(Rad.md).background(Tok.PrimaryContainer), Alignment.Center) {
                        Icon(Icons.Outlined.StickyNote2, null, tint = Tok.Primary, modifier = Modifier.size(20.dp))
                    }
                    AppText("الملاحظات", Type.headlineLg, P.onSurface)
                }
                CircleIconButton(Icons.Outlined.Close, "العودة للرئيسية", onClose, tint = P.onSurface)
            }
        }
        item("form") {
            Column(
                Modifier.padding(bottom = 20.dp).fillMaxWidth().clip(Rad.lg).background(P.container).border(1.dp, P.outline, Rad.lg).padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    AppText("ملاحظة جديدة", Type.labelLg, P.onSurface)
                    AppTextField(body, { body = it }, "اكتب ملاحظة أو تذكيراً لموعد سداد...", singleLine = false, minHeight = 68.dp, bg = P.containerLow)
                }
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    AppTextField(person, { person = it }, "الشخص المرتبط (اختياري)", Modifier.weight(1f), minHeight = 44.dp, hPad = 8.dp, textStyle = Type.bodySm)
                    SolidButton("حفظ الملاحظة", {
                        if (body.isNotBlank()) { vm.addNote(body, person); body = ""; person = "" }
                    }, Tok.Primary, Tok.OnPrimary, icon = Icons.Outlined.Add, minHeight = 44.dp, style = Type.labelSm)
                }
            }
        }
        item("listHeader") {
            Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                AppText("جميع الملاحظات", Type.headlineMd, P.onSurface)
                AppText("${vm.notes.size} ملاحظات", Type.bodySm.num(), P.onVariant)
            }
        }
        items(vm.notes, key = { it.id }) { n ->
            Box(Modifier.animateItem().padding(bottom = 8.dp)) {
                Column(Modifier.fillMaxWidth().clip(Rad.md).background(P.container).border(1.dp, P.outline, Rad.md).padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        val (bg, fg) = when (n.tag) {
                            NoteTag.Positive -> Tok.PositiveContainer to Tok.OnPositiveContainer
                            NoteTag.Negative -> Tok.PrimaryContainer to Tok.OnPrimaryContainer
                            NoteTag.General -> P.containerLow to P.onVariant
                        }
                        Box(Modifier.clip(Rad.full).background(bg).padding(horizontal = 8.dp, vertical = 4.dp)) { AppText(n.label, Type.labelSm, fg) }
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                            AppText(n.date, Type.bodySm.num(), P.onVariant)
                            CircleIconButton(Icons.Outlined.Delete, "حذف الملاحظة", { vm.deleteNote(n.id) }, tint = Tok.Primary, size = 32.dp, iconSize = 18.dp, bg = Color.Transparent, borderColor = null)
                        }
                    }
                    AppText(n.text, Type.bodyMd, P.onSurface)
                }
            }
        }
    }
}
