package com.example.daftar.ui

import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlin.math.abs

@Composable
fun HomeScreen(vm: LedgerViewModel, onOpenNotes: () -> Unit, onOpenSettings: () -> Unit, onOpenPerson: (Long) -> Unit) {
    var sortDesc by rememberSaveable { mutableStateOf(true) }
    val people = vm.people
    val sorted = remember(people, sortDesc) { if (sortDesc) people.sortedByDescending { it.balance } else people.sortedBy { it.balance } }
    val owedToMe = people.filter { it.balance > 0 }.sumOf { it.balance }
    val iOwe = people.filter { it.balance < 0 }.sumOf { -it.balance }

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 48.dp)) {
        item("header") {
            Row(Modifier.fillMaxWidth().padding(top = 20.dp, bottom = 16.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(36.dp).clip(Rad.md).background(Tok.PrimaryContainer), Alignment.Center) {
                        Icon(Icons.Outlined.AccountBalanceWallet, null, tint = Tok.Primary, modifier = Modifier.size(20.dp))
                    }
                    AppText("دفتر حساباتي", Type.headlineLg, P.onSurface)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    CircleIconButton(Icons.Outlined.StickyNote2, "الملاحظات", onOpenNotes, tint = P.onSurface)
                    CircleIconButton(Icons.Outlined.Settings, "الإعدادات", onOpenSettings, tint = P.onSurface)
                }
            }
        }
        item("summary") {
            Box(Modifier.padding(bottom = 20.dp)) { SummaryCard("إجمالي الحسابات", owedToMe - iOwe, owedToMe, iOwe) }
        }
        if (people.isEmpty()) {
            item("empty") {
                Column(
                    Modifier.fillMaxWidth().padding(vertical = 24.dp).clip(Rad.lg).background(P.container).border(1.dp, P.outline, Rad.lg).padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Box(Modifier.size(64.dp).clip(Rad.full).background(P.containerLow), Alignment.Center) {
                        Icon(Icons.Outlined.GroupAdd, null, tint = P.onVariant, modifier = Modifier.size(32.dp))
                    }
                    Column(Modifier.widthIn(max = 320.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        AppText("لا توجد حسابات بعد", Type.headlineMd, P.onSurface, align = TextAlign.Center)
                        AppText("ابدأ بإضافة صفحة حساب جديدة لتسجيل المبالغ ومتابعة الديون بسهولة.", Type.bodyMd, P.onVariant, align = TextAlign.Center)
                    }
                    AddAccountButton { vm.overlay = Overlay.AddAccount }
                }
            }
        } else {
            item("cta") { Box(Modifier.padding(bottom = 20.dp)) { AddAccountButton { vm.overlay = Overlay.AddAccount } } }
            item("listHeader") {
                Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        AppText("صفحات الأشخاص", Type.headlineMd, P.onSurface)
                        AppText("${people.size} " + if (people.size == 1) "حساب" else "حسابات", Type.bodySm.num(), P.onVariant)
                    }
                    Row(
                        Modifier.heightIn(min = 40.dp).clip(Rad.md).background(P.container).border(1.dp, P.outline, Rad.md)
                            .clickable { sortDesc = !sortDesc }.padding(horizontal = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Outlined.Sort, null, tint = P.onSurface, modifier = Modifier.size(18.dp))
                        Crossfade(sortDesc, animationSpec = tween(150), label = "sort") { AppText(if (it) "الأعلى" else "الأقل", Type.labelSm, P.onSurface) }
                    }
                }
            }
            items(sorted, key = { it.id }) { p ->
                Box(Modifier.animateItem().padding(bottom = 8.dp)) {
                    AccountCard(p, onOpen = { onOpenPerson(p.id) }, onDelete = { vm.overlay = Overlay.DeletePerson(p.id) },
                        onAdd = { amt, pos, note -> vm.addTx(p.id, amt, pos, note, quickToast = true) })
                }
            }
        }
    }
}

@Composable
private fun AddAccountButton(onClick: () -> Unit) =
    SolidButton("إضافة صفحة حساب جديدة", onClick, Tok.Primary, Tok.OnPrimary, Modifier.fillMaxWidth(), icon = Icons.Outlined.PersonAdd,
        iconSize = 22.dp, minHeight = 52.dp, hPad = 20.dp, gap = 8.dp)

@Composable
fun SummaryCard(title: String, net: Double, pos: Double?, neg: Double?) {
    Column(
        Modifier.fillMaxWidth().clip(Rad.lg).background(Tok.SummarySurface).border(1.dp, Color.White.copy(alpha = 0.32f), Rad.lg).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(if (pos != null) 16.dp else 8.dp),
    ) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            AppText(title, Type.titleMd, Tok.OnSummary.copy(alpha = 0.9f))
            val (label, bg) = when {
                net > 0 -> "صافي لك" to Tok.Positive
                net < 0 -> "صافي عليك" to Tok.Primary
                else -> "متوازن" to Color.White.copy(alpha = 0.15f)
            }
            Box(Modifier.clip(Rad.full).background(bg).padding(horizontal = 8.dp, vertical = 4.dp)) { AppText(label, Type.labelSm, Color.White) }
        }
        AppText(money(abs(net)), Type.displayLgMobile.num(), Tok.OnSummary)
        if (pos != null && neg != null) {
            Column {
                HorizontalDivider(color = Color.White.copy(alpha = 0.2f))
                Spacer(Modifier.height(8.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    StatBox("عندي له", Icons.Outlined.ArrowUpward, Tok.Positive, pos, Modifier.weight(1f))
                    StatBox("عنده لي", Icons.Outlined.ArrowDownward, Tok.Primary, neg, Modifier.weight(1f))
                }
            }
        }
    }
}

@Composable
private fun StatBox(label: String, icon: ImageVector, bg: Color, amount: Double, modifier: Modifier) {
    Column(modifier.clip(Rad.md).background(bg).padding(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = Color.White, modifier = Modifier.size(16.dp))
            AppText(label, Type.labelSm, Color.White)
        }
        AppText(money(amount), Type.titleMd.num(), Color.White)
    }
}

@Composable
private fun AccountCard(p: Person, onOpen: () -> Unit, onDelete: () -> Unit, onAdd: (Double, Boolean, String) -> Unit) {
    var amount by remember(p.id) { mutableStateOf("") }
    var note by remember(p.id) { mutableStateOf("") }
    val bal = p.balance
    val neg = bal < 0
    val amountColor = if (neg) Tok.Primary else Tok.Positive
    fun submit(positive: Boolean) {
        val a = amount.toDoubleOrNull()
        if (a == null || a <= 0) return
        onAdd(a, positive, note); amount = ""; note = ""
    }
    Column(Modifier.fillMaxWidth().clip(Rad.md).background(P.container).border(1.dp, P.outline, Rad.md).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1f).clickable(onClick = onOpen), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(44.dp).clip(Rad.full).background(if (neg) Tok.PrimaryContainer else Tok.PositiveContainer), Alignment.Center) {
                        AppText(p.name.take(1), Type.titleMd, if (neg) Tok.OnPrimaryContainer else Tok.OnPositiveContainer)
                    }
                    Column {
                        AppText(p.name, Type.titleMd, P.onSurface, maxLines = 1)
                        AppText("صافي الحساب: " + when { bal > 0 -> "عندي له"; bal < 0 -> "عنده لي"; else -> "متوازن" }, Type.bodySm, P.onVariant, maxLines = 1)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                    AppText(money(abs(bal)), Type.titleMd.num(), if (bal == 0.0) P.onVariant else amountColor)
                    Icon(Icons.Outlined.ChevronLeft, null, tint = P.onVariant, modifier = Modifier.size(20.dp))
                }
            }
            CircleIconButton(Icons.Outlined.Delete, "حذف صفحة ${p.name}", onDelete, tint = Tok.Primary, size = 36.dp, iconSize = 18.dp, bg = Color.Transparent, borderColor = null)
        }
        HorizontalDivider(color = P.outlineVariant)
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AppTextField(amount, { amount = filterAmount(it) }, "المبلغ (ر.ي)", minHeight = 40.dp, center = true, hPad = 8.dp, bg = P.containerLow,
                keyboardType = KeyboardType.Decimal, textStyle = Type.bodyMd.num())
            AppTextField(note, { note = it }, "الملاحظة (في إيش المبلغ؟)", minHeight = 36.dp, center = true, hPad = 8.dp, vPad = 4.dp, textStyle = Type.bodySm)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                SolidButton("عندي له", { submit(true) }, Tok.Positive, Tok.OnPositive, Modifier.weight(1f), icon = Icons.Outlined.ArrowUpward, iconSize = 16.dp, minHeight = 36.dp, style = Type.labelSm, hPad = 8.dp, gap = 4.dp)
                SolidButton("عنده لي", { submit(false) }, Tok.Primary, Tok.OnPrimary, Modifier.weight(1f), icon = Icons.Outlined.ArrowDownward, iconSize = 16.dp, minHeight = 36.dp, style = Type.labelSm, hPad = 8.dp, gap = 4.dp)
            }
        }
    }
}
