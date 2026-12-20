package com.example.daftar.ui

import androidx.compose.animation.*
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

@Composable
fun PersonDetailScreen(vm: LedgerViewModel, id: Long, onBack: () -> Unit) {
    val p = vm.person(id) ?: return
    var amount by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    DisposableEffect(Unit) { onDispose { vm.banner = null } }

    fun submit(positive: Boolean) {
        val a = amount.toDoubleOrNull()
        if (a == null || a <= 0) return
        vm.addTx(id, a, positive, note)
        amount = ""; note = ""
        vm.banner = "تم تسجيل الحركة بنجاح"
    }

    Column(Modifier.fillMaxSize().background(P.background).statusBarsPadding()) {
        Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 16.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                CircleIconButton(Icons.Outlined.ArrowForward, "العودة للرئيسية", onBack, tint = P.onSurface)
                Column(Modifier.weight(1f)) {
                    AppText(p.name, Type.headlineMd, P.onSurface, maxLines = 1)
                    AppText(p.subtitle, Type.bodySm, P.onVariant, maxLines = 1)
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                CircleIconButton(Icons.Outlined.IosShare, "تصدير كشف حساب الشخص", { vm.overlay = Overlay.Export(id) }, tint = Tok.Primary)
                CircleIconButton(Icons.Outlined.Edit, "تعديل اسم الحساب", {}, tint = P.onSurface)
            }
        }

        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp).let { it }) {
            item("summary") {
                Column(Modifier.padding(bottom = 20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SummaryCard("إجمالي حساب الشخص", p.balance, null, null)
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TotalBox("إجمالي عندي له", Icons.Outlined.ArrowUpward, Tok.Positive, p.totalPositive, Modifier.weight(1f))
                        TotalBox("إجمالي عنده لي", Icons.Outlined.ArrowDownward, Tok.Primary, p.totalNegative, Modifier.weight(1f))
                    }
                }
            }
            item("entry") {
                Column(
                    Modifier.padding(bottom = 20.dp).fillMaxWidth().clip(Rad.lg).background(P.container).border(1.dp, P.outline, Rad.lg).padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        AppText("المبلغ", Type.labelLg, P.onSurface)
                        AppTextField(
                            amount, { amount = filterAmount(it) }, "0.00", minHeight = 60.dp, center = true, bg = P.containerLow,
                            textStyle = Type.displayLgMobile.num(), keyboardType = KeyboardType.Decimal,
                            trailing = { AppText("ر.ي", Type.labelLg, P.onVariant, Modifier.align(Alignment.CenterEnd)) },
                        )
                    }
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        AppText("ملاحظات الحركة (اختياري)", Type.labelSm, P.onVariant)
                        AppTextField(note, { note = it }, "مثال: سلفة نقدية، تسديد جزء...")
                    }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        SolidButton("عندي له", { submit(true) }, Tok.Positive, Tok.OnPositive, Modifier.weight(1f), icon = Icons.Outlined.ArrowUpward, iconSize = 20.dp, minHeight = 56.dp)
                        SolidButton("عنده لي", { submit(false) }, Tok.Primary, Tok.OnPrimary, Modifier.weight(1f), icon = Icons.Outlined.ArrowDownward, iconSize = 20.dp, minHeight = 56.dp)
                    }
                }
            }
            item("banner") {
                var shown by remember { mutableStateOf("") }
                vm.banner?.let { shown = it }
                AnimatedVisibility(
                    visible = vm.banner != null,
                    enter = expandVertically(tween(Motion.EnterMs, easing = Motion.Enter)) + fadeIn(tween(Motion.EnterMs)),
                    exit = shrinkVertically(tween(Motion.ExitMs, easing = Motion.Exit)) + fadeOut(tween(Motion.ExitMs)),
                ) {
                    Row(
                        Modifier.padding(bottom = 20.dp).fillMaxWidth().clip(Rad.md).background(Tok.Positive).padding(horizontal = 16.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Outlined.CheckCircle, null, tint = Tok.OnPositive, modifier = Modifier.size(20.dp))
                            AppText(shown, Type.bodyMd, Tok.OnPositive)
                        }
                        CircleIconButton(Icons.Outlined.Close, "إغلاق الإشعار", { vm.banner = null }, tint = Tok.OnPositive, size = 32.dp, iconSize = 18.dp, bg = Color.Transparent, borderColor = null)
                    }
                }
            }
            if (p.txs.isEmpty()) {
                item("empty") {
                    Column(
                        Modifier.fillMaxWidth().clip(Rad.lg).background(P.container).border(1.dp, P.outline, Rad.lg).padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Box(Modifier.size(56.dp).clip(Rad.full).background(P.containerLow), Alignment.Center) {
                            Icon(Icons.Outlined.ReceiptLong, null, tint = P.onVariant, modifier = Modifier.size(28.dp))
                        }
                        AppText("لا توجد حركات مالية", Type.headlineMd, P.onSurface, align = TextAlign.Center)
                        AppText("أدخل المبلغ في الأعلى واختر «عندي له» أو «عنده لي» لتسجيل أول حركة.", Type.bodyMd, P.onVariant, align = TextAlign.Center)
                    }
                }
            } else {
                item("historyHeader") {
                    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        AppText("سجل الحركات", Type.headlineMd, P.onSurface)
                        AppText("${p.txs.size} حركات", Type.bodySm.num(), P.onVariant)
                    }
                }
                items(p.txs, key = { it.id }) { tx ->
                    Box(Modifier.animateItem().padding(bottom = 8.dp)) {
                        TxCard(tx, onEdit = { vm.overlay = Overlay.EditTx(id, tx.id) }, onDelete = { vm.overlay = Overlay.DeleteTx(id, tx.id) })
                    }
                }
            }
        }
    }
}

@Composable
private fun TotalBox(label: String, icon: androidx.compose.ui.graphics.vector.ImageVector, tint: Color, amount: Double, modifier: Modifier) {
    Column(modifier.clip(Rad.md).background(P.container).border(1.dp, P.outline, Rad.md).padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = tint, modifier = Modifier.size(18.dp))
            AppText(label, Type.labelSm, tint)
        }
        AppText(money(amount), Type.headlineMd.num(), P.onSurface)
    }
}

@Composable
private fun TxCard(tx: Tx, onEdit: () -> Unit, onDelete: () -> Unit) {
    val c = if (tx.positive) Tok.Positive else Tok.Primary
    Column(Modifier.fillMaxWidth().clip(Rad.md).background(P.container).border(1.dp, P.outline, Rad.md).padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(36.dp).clip(Rad.full).background(if (tx.positive) Tok.PositiveContainer else Tok.PrimaryContainer), Alignment.Center) {
                    Icon(if (tx.positive) Icons.Outlined.ArrowUpward else Icons.Outlined.ArrowDownward, null, tint = c, modifier = Modifier.size(18.dp))
                }
                Column {
                    AppText((if (tx.positive) "+ " else "- ") + money(tx.amount), Type.titleMd.num(), c)
                    AppText((if (tx.positive) "عندي له" else "عنده لي") + " • " + arabicDate(tx.date), Type.bodySm, P.onVariant)
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                CircleIconButton(Icons.Outlined.Edit, "تعديل الحركة", onEdit, tint = P.onVariant, size = 36.dp, iconSize = 18.dp, bg = Color.Transparent, borderColor = null)
                CircleIconButton(Icons.Outlined.Delete, "حذف الحركة", onDelete, tint = Tok.Primary, size = 36.dp, iconSize = 18.dp, bg = Color.Transparent, borderColor = null)
            }
        }
        if (tx.note.isNotEmpty()) AppText(tx.note, Type.bodyMd, P.onSurface, Modifier.padding(start = 44.dp))
    }
}
