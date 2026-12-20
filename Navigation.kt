package com.example.daftar.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.*
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Home as HomeFilled
import androidx.compose.material.icons.filled.Settings as SettingsFilled
import androidx.compose.material.icons.filled.StickyNote2 as NotesFilled
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.StickyNote2
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import kotlinx.coroutines.delay

@Composable
fun DaftarApp(vm: LedgerViewModel = viewModel()) {
    DaftarTheme(vm.dark) {
        val nav = rememberNavController()
        Box(Modifier.fillMaxSize().background(P.background), contentAlignment = Alignment.TopCenter) {
            Box(Modifier.widthIn(max = 448.dp).fillMaxSize()) {
                NavHost(nav, startDestination = "main") {
                    // الشاشة الرئيسية بتبويباتها: تتراجع قليلاً عند فتح صفحة شخص وتعود عند الرجوع
                    composable(
                        "main",
                        exitTransition = {
                            slideOutOfContainer(AnimatedContentTransitionScope.SlideDirection.Start, tween(Motion.PageMs, easing = Motion.Enter), targetOffset = { it / 4 }) +
                                fadeOut(tween(Motion.PageMs))
                        },
                        popEnterTransition = {
                            slideIntoContainer(AnimatedContentTransitionScope.SlideDirection.End, tween(Motion.PageMs, easing = Motion.Enter), initialOffset = { it / 4 }) +
                                fadeIn(tween(Motion.PageMs))
                        },
                    ) {
                        MainScreen(vm, onOpenPerson = { nav.navigate("person/$it") })
                    }
                    composable(
                        "person/{id}", arguments = listOf(navArgument("id") { type = NavType.LongType }),
                        enterTransition = {
                            slideIntoContainer(AnimatedContentTransitionScope.SlideDirection.Start, tween(Motion.PageMs, easing = Motion.Enter)) +
                                fadeIn(tween(Motion.EnterMs))
                        },
                        popExitTransition = {
                            slideOutOfContainer(AnimatedContentTransitionScope.SlideDirection.End, tween(250, easing = Motion.Exit)) +
                                fadeOut(tween(250))
                        },
                    ) { entry ->
                        PersonDetailScreen(vm, entry.arguments?.getLong("id") ?: 0L, onBack = { nav.popBackStack() })
                    }
                }
                OverlayHost(vm)
                GlobalToast(vm)
            }
        }
    }
}

@Composable
private fun BoxScope.GlobalToast(vm: LedgerViewModel) {
    val t = vm.toast
    var lastText by remember { mutableStateOf("") }
    if (t != null) lastText = t.text
    LaunchedEffect(t?.id) { if (t != null) { delay(2600); if (vm.toast?.id == t.id) vm.toast = null } }
    AnimatedVisibility(
        visible = t != null,
        modifier = Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 80.dp),
        enter = slideInVertically(tween(Motion.EnterMs, easing = Motion.Enter)) { it } + fadeIn(tween(Motion.EnterMs)),
        exit = slideOutVertically(tween(Motion.ExitMs, easing = Motion.Exit)) { it } + fadeOut(tween(Motion.ExitMs)),
    ) { ToastPill(lastText) }
}

@Composable
fun MainScreen(vm: LedgerViewModel, onOpenPerson: (Long) -> Unit) {
    var tab by rememberSaveable { mutableIntStateOf(0) }   // 0 الرئيسية · 1 الملاحظات · 2 الإعدادات
    BackHandler(enabled = tab != 0) { tab = 0 }
    Scaffold(
        containerColor = P.background,
        contentWindowInsets = WindowInsets.statusBars,
        bottomBar = { BottomBar(tab) { tab = it } },
    ) { inner ->
        AnimatedContent(
            targetState = tab, modifier = Modifier.padding(inner).fillMaxSize(), label = "tabs",
            transitionSpec = {
                val dir = if (targetState > initialState) AnimatedContentTransitionScope.SlideDirection.Start else AnimatedContentTransitionScope.SlideDirection.End
                (slideIntoContainer(dir, tween(Motion.PageMs, easing = Motion.Enter), initialOffset = { it / 4 }) + fadeIn(tween(Motion.PageMs, delayMillis = 50))) togetherWith
                    (slideOutOfContainer(dir, tween(Motion.PageMs, easing = Motion.Enter), targetOffset = { it / 4 }) + fadeOut(tween(Motion.ExitMs)))
            },
        ) { t ->
            when (t) {
                0 -> HomeScreen(vm, onOpenNotes = { tab = 1 }, onOpenSettings = { tab = 2 }, onOpenPerson = onOpenPerson)
                1 -> NotesScreen(vm, onClose = { tab = 0 })
                else -> SettingsScreen(vm)
            }
        }
    }
}

private data class BarItemData(val label: String, val outlined: ImageVector, val filled: ImageVector)

@Composable
fun BottomBar(selected: Int, onSelect: (Int) -> Unit) {
    val items = listOf(
        BarItemData("الرئيسية", Icons.Outlined.Home, Icons.Filled.HomeFilled),
        BarItemData("الملاحظات", Icons.Outlined.StickyNote2, Icons.Filled.NotesFilled),
        BarItemData("الإعدادات", Icons.Outlined.Settings, Icons.Filled.SettingsFilled),
    )
    Box(Modifier.fillMaxWidth().background(P.container)) {
        Column(Modifier.navigationBarsPadding()) {
            HorizontalDivider(color = P.outline, thickness = 1.dp)
            Row(Modifier.fillMaxWidth().height(64.dp)) {
                items.forEachIndexed { i, it ->
                    BarItem(it, i == selected, Modifier.weight(1f)) { onSelect(i) }
                }
            }
        }
    }
}

@Composable
private fun BarItem(item: BarItemData, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val src = remember { MutableInteractionSource() }
    val pressed by src.collectIsPressedAsState()
    // ضغطة: انكماش سريع ثم ارتداد نابضي
    val pressScale by animateFloatAsState(if (pressed) 0.86f else 1f, spring(dampingRatio = 0.5f, stiffness = Spring.StiffnessMedium), label = "press")
    // اختيار: الأيقونة تكبر قليلاً ثم تستقر
    val selScale by animateFloatAsState(if (selected) 1.12f else 1f, spring(dampingRatio = 0.45f, stiffness = Spring.StiffnessMediumLow), label = "sel")
    val color by androidx.compose.animation.animateColorAsState(
        if (selected) Tok.Primary else P.onVariant, tween(150, easing = Motion.State), label = "barColor",
    )
    Column(
        modifier.fillMaxHeight().scale(pressScale)
            .clickable(interactionSource = src, indication = null, role = Role.Tab, onClick = onClick),
        verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Crossfade(selected, animationSpec = tween(150), label = "iconFill") { sel ->
            Icon(if (sel) item.filled else item.outlined, null, tint = color, modifier = Modifier.size(22.dp).scale(selScale))
        }
        AppText(item.label, Type.labelSm, color)
    }
}
