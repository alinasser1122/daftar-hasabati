package com.example.daftar.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.time.LocalDate
import java.util.Locale

data class Tx(val id: Long, val amount: Double, val positive: Boolean, val date: LocalDate, val note: String)

data class Person(val id: Long, val name: String, val subtitle: String, val txs: List<Tx>) {
    val totalPositive get() = txs.filter { it.positive }.sumOf { it.amount }
    val totalNegative get() = txs.filter { !it.positive }.sumOf { it.amount }
    val balance get() = totalPositive - totalNegative
}

enum class NoteTag { Positive, Negative, General }
data class Note(val id: Long, val tag: NoteTag, val label: String, val date: String, val text: String)
data class Toast(val id: Long, val text: String)

sealed interface Overlay {
    data object AddAccount : Overlay
    data class AddTx(val personId: Long) : Overlay
    data class EditTx(val personId: Long, val txId: Long) : Overlay
    data class DeleteTx(val personId: Long, val txId: Long) : Overlay
    data class DeletePerson(val personId: Long) : Overlay
    data class Export(val personId: Long) : Overlay
}

private val fmtSymbols = DecimalFormatSymbols(Locale.US)
fun fmt(d: Double): String = DecimalFormat("#,##0.##", fmtSymbols).format(d)
fun money(d: Double) = "${fmt(d)} ر.ي"

private val months = listOf("يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر")
fun arabicDate(d: LocalDate) = "%02d %s %d".format(Locale.US, d.dayOfMonth, months[d.monthValue - 1], d.year)

class LedgerViewModel : ViewModel() {
    var people by mutableStateOf(
        listOf(
            Person(1, "أحمد العتيبي", "صديق العمل — حساب شخصي", listOf(
                Tx(3, 1000.0, true, LocalDate.of(2026, 12, 15), "سلفة لتجديد عقد الإيجار"),
                Tx(2, 500.0, false, LocalDate.of(2026, 12, 10), "دفع قيمة فواتير مشتركة"),
                Tx(1, 750.0, true, LocalDate.of(2026, 12, 2), "حجز تذاكر السفر"),
            )),
            Person(2, "سارة المنصور", "حساب شخصي", listOf(Tx(4, 2100.0, true, LocalDate.of(2026, 12, 12), ""))),
            Person(3, "خالد الدوسري", "حساب شخصي", listOf(Tx(5, 900.0, false, LocalDate.of(2026, 12, 8), ""))),
            Person(4, "نورة القحطاني", "حساب شخصي", listOf(Tx(6, 1000.0, true, LocalDate.of(2026, 12, 5), ""))),
        )
    ); private set

    var notes by mutableStateOf(
        listOf(
            Note(1, NoteTag.Positive, "أحمد العتيبي", "18 ديسمبر 2026", "موعد استلام الدفعة المتبقية من الإيجار نهاية الشهر."),
            Note(2, NoteTag.Negative, "خالد الدوسري", "14 ديسمبر 2026", "مراجعة فواتير الصيانة المشتركة قبل التسوية النهائية."),
            Note(3, NoteTag.General, "ملاحظة عامة", "10 ديسمبر 2026", "تصدير نسخة احتياطية للحسابات كل يوم جمعة."),
        )
    ); private set

    var dark by mutableStateOf(false)
    var pinLock by mutableStateOf(true)
    var overlay by mutableStateOf<Overlay?>(null)
    var toast by mutableStateOf<Toast?>(null)
    var banner by mutableStateOf<String?>(null)

    private var seq = 100L
    private fun nextId() = ++seq

    fun person(id: Long) = people.firstOrNull { it.id == id }
    fun showToast(text: String) { toast = Toast(nextId(), text) }

    fun addPerson(name: String, note: String) {
        val n = name.trim(); if (n.isEmpty()) return
        people = people + Person(nextId(), n, note.trim().ifEmpty { "حساب جديد" }, emptyList())
    }

    fun deletePerson(id: Long) {
        val name = person(id)?.name ?: return
        people = people.filterNot { it.id == id }
        showToast("تم حذف صفحة حساب $name")
    }

    private fun update(id: Long, f: (Person) -> Person) { people = people.map { if (it.id == id) f(it) else it } }

    fun addTx(personId: Long, amount: Double, positive: Boolean, note: String, date: LocalDate = LocalDate.now(), quickToast: Boolean = false) {
        if (amount <= 0) return
        update(personId) { it.copy(txs = listOf(Tx(nextId(), amount, positive, date, note.trim())) + it.txs) }
        if (quickToast) showToast("تمت إضافة ${fmt(amount)} ر.ي لحساب ${person(personId)?.name.orEmpty()}")
    }

    fun updateTx(personId: Long, txId: Long, amount: Double, positive: Boolean, date: LocalDate, note: String) {
        if (amount <= 0) return
        update(personId) { p -> p.copy(txs = p.txs.map { if (it.id == txId) Tx(txId, amount, positive, date, note.trim()) else it }) }
    }

    fun deleteTx(personId: Long, txId: Long) = update(personId) { p -> p.copy(txs = p.txs.filterNot { it.id == txId }) }

    fun addNote(text: String, personName: String) {
        val t = text.trim(); if (t.isEmpty()) return
        notes = listOf(Note(nextId(), NoteTag.General, personName.trim().ifEmpty { "ملاحظة عامة" }, "اليوم", t)) + notes
    }
    fun deleteNote(id: Long) { notes = notes.filterNot { it.id == id } }
}
