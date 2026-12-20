package com.example.daftar.ui

import androidx.compose.animation.*
import androidx.compose.animation.core.tween
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.time.LocalDate

/** طبقة النوافذ المنبثقة: تعتيم يتلاشى + بطاقة تكبر وتظهر بنعومة */
@Composable
fun OverlayHost(vm: LedgerViewModel) {
    val current = vm.overlay
    var last by remember { mutableStateOf<Overlay?>(null) }
    if (current != null) last = current
    AnimatedVisibility(
        visible = current != null,
        enter = fadeIn(tween(Motion.EnterMs, easing = Motion.Enter)),
        exit = fadeOut(tween(Motion.ExitMs, easing = Motion.Exit)),
    ) {
        Box(
            Modifier.fillMaxSize().background(Tok.Scrim)
                .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { vm.overlay = null }
                .imePadding().padding(16.dp),
            contentAlignment = Alignment.Center,
        ) {
            Box(
                Modifier.animateEnterExit(
                    enter = scaleIn(tween(Motion.EnterMs, easing = Motion.Enter), initialScale = 0.92f) + fadeIn(tween(Motion.EnterMs, easing = Motion.Enter)),
                    exit = scaleOut(tween(Motion.ExitMs, easing = Motion.Exit), targetScale = 0.96f) + fadeOut(tween(Motion.ExitMs, easing = Motion.Exit)),
                )
            ) {
                Crossfade(targetState = last, animationSpec = tween(Motion.ExitMs), label = "overlayContent") { o ->
                    when (o) {
                        Overlay.AddAccount -> AddAccountCard(vm)
                        is Overlay.AddTx -> TxFormCard(vm, o.personId, null)
                        is Overlay.EditTx -> TxFormCard(vm, o.personId, o.txId)
                        is Overlay.DeleteTx -> DeleteTxCard(vm, o)
                        is Overlay.DeletePerson -> DeletePersonCard(vm, o)
                        is Overlay.Export -> ExportCard(vm, o.personId)
                        null -> Spacer(Modifier.size(1.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun SecondaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, minHeight: androidx.compose.ui.unit.Dp = 48.dp) =
    SolidButton(text, onClick, P.containerLow, P.onSurface, modifier, minHeight = minHeight, borderColor = P.outline)

// ───────── إضافة حساب جديد ─────────
@Composable
private fun AddAccountCard(vm: LedgerViewModel) {
    var name by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    ModalCard {
        ModalHeader("إضافة حساب جديد", "أنشئ صفحة مستقلة لتسجيل الحركات مع هذا الشخص.") { vm.overlay = null }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AppText("اسم الشخص", Type.labelLg, P.onSurface)
            AppTextField(name, { name = it }, "مثال: محمد العبدالله")
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AppText("ملاحظات (اختياري)", Type.labelLg, P.onSurface)
            AppTextField(note, { note = it }, "رقم الهاتف أو وصف مختصر للحساب...", singleLine = false, minHeight = 84.dp)
        }
        Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton("إلغاء", { vm.overlay = null }, Modifier.weight(1f))
            SolidButton("إنشاء الصفحة", {
                if (name.isNotBlank()) { vm.addPerson(name, note); vm.overlay = null }
            }, Tok.Primary, Tok.OnPrimary, Modifier.weight(1f))
        }
    }
}

// ───────── إضافة / تعديل حركة ─────────
@Composable
private fun TxFormCard(vm: LedgerViewModel, personId: Long, txId: Long?) {
    val person = vm.person(personId) ?: return
    val tx = person.txs.firstOrNull { it.id == txId }
    val editing = tx != null
    var amount by remember { mutableStateOf(tx?.amount?.let { fmt(it).replace(",", "") } ?: "") }
    var positive by remember { mutableStateOf(tx?.positive ?: true) }
    var date by remember { mutableStateOf((tx?.date ?: LocalDate.now()).toString()) }
    var note by remember { mutableStateOf(tx?.note ?: "") }

    fun save() {
        val a = amount.toDoubleOrNull() ?: return
        val d = runCatching { LocalDate.parse(date) }.getOrDefault(LocalDate.now())
        if (editing) vm.updateTx(personId, txId!!, a, positive, d, note)
        else { vm.addTx(personId, a, positive, note, d); vm.banner = "تم تسجيل الحركة بنجاح" }
        vm.overlay = null
    }

    ModalCard {
        ModalHeader(
            if (editing) "تفاصيل وتعديل الحركة" else "إضافة حركة جديدة",
            if (editing) "عدّل البيانات المطلوبة أو احذف الحركة." else "حساب: ${person.name}",
        ) { vm.overlay = null }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AppText("المبلغ", Type.labelLg, P.onSurface)
            AppTextField(
                amount, { amount = filterAmount(it) }, "0.00", minHeight = 56.dp, center = true,
                textStyle = Type.headlineLg.num(), bg = P.containerLow, keyboardType = KeyboardType.Decimal,
                trailing = { AppText("ر.ي", Type.labelLg, P.onVariant, Modifier.align(Alignment.CenterEnd)) },
            )
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AppText("نوع الحركة", Type.labelLg, P.onSurface)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                TypeToggle("عندي له", Icons.Outlined.ArrowUpward, positive, true, Modifier.weight(1f)) { positive = true }
                TypeToggle("عنده لي", Icons.Outlined.ArrowDownward, !positive, false, Modifier.weight(1f)) { positive = false }
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AppText("التاريخ", Type.labelLg, P.onSurface)
            AppTextField(date, { date = it }, "yyyy-MM-dd", textStyle = Type.bodyMd.num())
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AppText(if (editing) "الملاحظات" else "ملاحظات (اختياري)", Type.labelLg, P.onSurface)
            AppTextField(note, { note = it }, "أضف وصفاً مختصراً للحركة...")
        }
        if (editing) {
            Column(Modifier.padding(top = 4.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SolidButton("حفظ التغييرات", ::save, Tok.Primary, Tok.OnPrimary, Modifier.fillMaxWidth(), icon = Icons.Outlined.Check)
                SolidButton("حذف الحركة", { vm.overlay = Overlay.DeleteTx(personId, txId!!) }, Tok.PrimaryContainer, Tok.OnPrimaryContainer, Modifier.fillMaxWidth(), icon = Icons.Outlined.Delete)
            }
        } else {
            Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SecondaryButton("إلغاء", { vm.overlay = null }, Modifier.weight(1f))
                SolidButton("تسجيل الحركة", ::save, Tok.Positive, Tok.OnPositive, Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun TypeToggle(label: String, icon: ImageVector, selected: Boolean, isPositive: Boolean, modifier: Modifier, onClick: () -> Unit) {
    if (selected) {
        SolidButton(label, onClick, if (isPositive) Tok.Positive else Tok.Primary, Color.White, modifier, icon = icon, hPad = 8.dp)
    } else {
        Row(
            modifier.heightIn(min = 48.dp).clip(Rad.md).background(P.containerLow).border(1.dp, P.outline, Rad.md)
                .clickable(onClick = onClick).padding(horizontal = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(icon, null, tint = if (isPositive) Tok.Positive else Tok.Primary, modifier = Modifier.size(18.dp))
            AppText(label, Type.labelLg, P.onSurface)
        }
    }
}

// ───────── تأكيد حذف حركة ─────────
@Composable
private fun DeleteTxCard(vm: LedgerViewModel, o: Overlay.DeleteTx) {
    val tx = vm.person(o.personId)?.txs?.firstOrNull { it.id == o.txId } ?: return
    ModalCard {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(44.dp).clip(Rad.full).background(Tok.PrimaryContainer), Alignment.Center) {
                Icon(Icons.Outlined.Warning, null, tint = Tok.Primary, modifier = Modifier.size(24.dp))
            }
            Column {
                AppText("تأكيد الحذف", Type.headlineMd, P.onSurface)
                AppText("إجراء لا يمكن التراجع عنه", Type.bodySm, P.onVariant)
            }
        }
        Column(Modifier.fillMaxWidth().clip(Rad.md).background(P.containerLow).padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            AppText("هل أنت متأكد من حذف هذه الحركة المالية؟", Type.bodyMd, P.onSurface)
            val sign = if (tx.positive) "+" else "-"
            val kind = if (tx.positive) "عندي له" else "عنده لي"
            AppText("$sign ${money(tx.amount)} ($kind)" + if (tx.note.isNotEmpty()) " • ${tx.note}" else "", Type.bodySm.num(), P.onVariant)
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton("إلغاء", { vm.overlay = null }, Modifier.weight(1f))
            SolidButton("حذف نهائياً", { vm.deleteTx(o.personId, o.txId); vm.overlay = null }, Tok.Primary, Tok.OnPrimary, Modifier.weight(1f))
        }
    }
}

// ───────── حذف صفحة شخص ─────────
@Composable
private fun DeletePersonCard(vm: LedgerViewModel, o: Overlay.DeletePerson) {
    val name = vm.person(o.personId)?.name ?: return
    ModalCard {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Top) {
            Box(Modifier.size(40.dp).clip(Rad.full).background(Tok.PrimaryContainer), Alignment.Center) {
                Icon(Icons.Outlined.DeleteForever, null, tint = Tok.Primary, modifier = Modifier.size(22.dp))
            }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                AppText("حذف صفحة الشخص", Type.headlineMd, P.onSurface)
                AppText("هل أنت متأكد من حذف صفحة «$name» وجميع حركاتها نهائياً؟", Type.bodySm, P.onVariant)
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SecondaryButton("إلغاء", { vm.overlay = null }, Modifier.weight(1f), minHeight = 44.dp)
            SolidButton("حذف الصفحة", { vm.overlay = null; vm.deletePerson(o.personId) }, Tok.Primary, Tok.OnPrimary, Modifier.weight(1f), minHeight = 44.dp)
        }
    }
}

// ───────── تصدير كشف الحساب ─────────
@Composable
private fun ExportCard(vm: LedgerViewModel, personId: Long) {
    val p = vm.person(personId) ?: return
    val clipboard = LocalClipboardManager.current
    val net = p.balance
    val status = when { net > 0 -> "عندي له"; net < 0 -> "عنده لي"; else -> "متوازن" }

    fun done(fmtName: String) {
        if (fmtName == "نص") {
            val sb = StringBuilder("كشف حساب: ${p.name}\nالصافي: ${money(kotlin.math.abs(net))} ($status)")
            if (p.txs.isNotEmpty()) sb.append("\nإجمالي عندي له: ${money(p.totalPositive)}\nإجمالي عنده لي: ${money(p.totalNegative)}")
            clipboard.setText(AnnotatedString(sb.toString()))
        }
        vm.overlay = null
        vm.banner = if (fmtName == "نص") "تم نسخ ملخص حساب ${p.name} للمشاركة" else "تم تجهيز كشف حساب ${p.name} بصيغة $fmtName"
    }

    ModalCard {
        ModalHeader("تصدير كشف الحساب", "حساب: ${p.name} • ${p.txs.size} حركات") { vm.overlay = null }
        Row(Modifier.fillMaxWidth().clip(Rad.md).background(Tok.SummarySurface).padding(8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            AppText("الصافي الحالي", Type.labelSm, Tok.OnSummary.copy(alpha = 0.9f))
            AppText("${money(kotlin.math.abs(net))} ($status)", Type.titleMd.num(), Tok.OnSummary)
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            ExportRow(Icons.Outlined.PictureAsPdf, Tok.PrimaryContainer, Tok.Primary, null, "تصدير كشف PDF", "تقرير منسق لحساب ${p.name} فقط") { done("PDF") }
            ExportRow(Icons.Outlined.TableView, Tok.PositiveContainer, Tok.Positive, null, "تصدير جدول Excel",
                if (p.txs.isEmpty()) "ملف جدول بيانات لحساب الشخص" else "جميع الحركات والتواريخ والملاحظات") { done("Excel") }
            ExportRow(Icons.Outlined.ContentCopy, P.container, P.onSurface, P.outline, "نسخ ملخص للمشاركة", "نسخ تفاصيل الحساب لإرسالها مباشرة") { done("نص") }
        }
    }
}

@Composable
private fun ExportRow(icon: ImageVector, tileBg: Color, tileFg: Color, tileBorder: Color?, title: String, sub: String, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clip(Rad.md).background(P.containerLow).border(1.dp, P.outline, Rad.md)
            .clickable(onClick = onClick).padding(16.dp),
        horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(40.dp).clip(Rad.md).background(tileBg).then(if (tileBorder != null) Modifier.border(1.dp, tileBorder, Rad.md) else Modifier),
                Alignment.Center,
            ) { Icon(icon, null, tint = tileFg, modifier = Modifier.size(20.dp)) }
            Column {
                AppText(title, Type.labelLg, P.onSurface)
                AppText(sub, Type.bodySm, P.onVariant)
            }
        }
        Icon(Icons.Outlined.ChevronLeft, null, tint = P.onVariant, modifier = Modifier.size(18.dp))
    }
}
