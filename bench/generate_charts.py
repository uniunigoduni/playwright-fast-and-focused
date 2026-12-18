import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets")
os.makedirs(OUT_DIR, exist_ok=True)

BG = "#0d1117"
PANEL = "#161b22"
CARD_ALT = "#1c222b"
BORDER = "#30363d"
TEXT = "#f0f6fc"
MUTED = "#8b949e"
GREEN = "#3fb950"
GREEN_BG = "#12261e"
BLUE = "#58a6ff"
BLUE_BG = "#121d2f"
PURPLE = "#bc8cff"
PURPLE_BG = "#1f182e"
AMBER = "#d29922"
RED = "#f85149"

plt.rcParams["font.family"] = "DejaVu Sans"
plt.rcParams["axes.edgecolor"] = BORDER
plt.rcParams["axes.linewidth"] = 0.8


def make_benchmark():
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(14.2, 5.4), dpi=220)
    fig.patch.set_facecolor(BG)

    tools_all = ["pwf\n(Ours)", "playwright-cli\n(Microsoft)", "agent-browser\n(Vercel Labs)", "pinchtab\n(PinchTab)"]
    vals_all = [22843, 133455, 137631, 252590]
    colors_all = [GREEN, "#484f58", "#388bfd", "#6e7681"]

    tools_a = ["pwf\n(Ours)", "pinchtab\n(PinchTab)", "playwright-cli\n(Microsoft)", "agent-browser\n(Vercel Labs)"]
    vals_a = [5240, 101985, 123486, 128313]
    colors_a = [GREEN, "#6e7681", "#484f58", "#388bfd"]

    def style_panel(ax, title, subtitle, tools, vals, colors, x_max, callouts):
        ax.set_facecolor(PANEL)
        y = np.arange(len(tools))
        bars = ax.barh(y, vals, height=0.56, color=colors, edgecolor="none", zorder=3)
        ax.invert_yaxis()
        ax.set_xlim(0, x_max)
        ax.set_yticks(y)
        ax.set_yticklabels(tools, color=TEXT, fontsize=10.2, fontweight="bold")
        ax.tick_params(axis="y", length=0, pad=10)
        ax.tick_params(axis="x", colors=MUTED, labelsize=9)
        ax.xaxis.grid(True, color=BORDER, linestyle="--", linewidth=0.6, alpha=0.7, zorder=0)
        ax.set_axisbelow(True)
        ax.spines["top"].set_visible(False)
        ax.spines["right"].set_visible(False)
        ax.spines["left"].set_color(BORDER)
        ax.spines["bottom"].set_color(BORDER)
        ax.xaxis.set_major_formatter(plt.FuncFormatter(lambda x, _: f"{int(x/1000)}K" if x >= 1000 else "0"))
        ax.text(0.0, 1.12, title, transform=ax.transAxes, color=TEXT, fontsize=12.2, fontweight="bold", va="bottom")
        ax.text(0.0, 1.04, subtitle, transform=ax.transAxes, color=MUTED, fontsize=9.0, va="bottom")
        for i, (bar, v) in enumerate(zip(bars, vals)):
            w = bar.get_width()
            is_pwf = (i == 0)
            ax.text(
                w + x_max * 0.018,
                bar.get_y() + bar.get_height() / 2,
                f"{v:,} ch  ({callouts[i]})",
                va="center", ha="left",
                color=GREEN if is_pwf else TEXT,
                fontsize=9.5 if is_pwf else 8.9,
                fontweight="bold" if is_pwf else "normal",
                zorder=4,
            )

    style_panel(ax1, "All 9 Tasks Combined (Suite A + Suite B)",
                "Total tool-output chars · 9/9 pass for all tools · Lower is better",
                tools_all, vals_all, colors_all, 435000,
                ["4.33 avg calls · #1", "5.8× larger", "6.0× larger", "11.1× larger"])
    style_panel(ax2, "Suite A: Real-World Web Apps (4 Tasks)",
                "Pages with navbars, sidebars, modals, tables & articles · Lower is better",
                tools_a, vals_a, colors_a, 225000,
                ["#1 · 96.9% cut", "19.5× larger", "23.6× larger", "24.5× larger"])

    fig.suptitle("pwf vs. Competing AI Browser CLIs — Empirical Benchmark",
                 color=TEXT, fontsize=15.5, fontweight="bold", y=0.96)
    fig.text(0.5, 0.025,
             "Measured on identical fresh headless Google Chrome for Testing · codex exec (low reasoning) · Suite B uses official detrin/brow fixtures",
             ha="center", color=MUTED, fontsize=8.8)
    plt.subplots_adjust(left=0.11, right=0.97, top=0.76, bottom=0.14, wspace=0.38)
    plt.savefig(os.path.join(OUT_DIR, "benchmark.png"), dpi=220, facecolor=BG)
    plt.close(fig)


def make_per_task():
    tasks = [
        "A1 Shop\n(Filter)", "A2 Apply\n(Modal)", "A3 Dash\n(Table)", "A4 Article\n(Long)",
        "B1 Large\n(550 rows)", "B2 Wizard\n(10 steps)", "B3 Valid.\n(Recovery)", "B4 Catalog\n(Search)", "B5 Async\n(2s load)"
    ]
    pwf_v = [1959, 1009, 1673, 599, 13730, 2144, 802, 751, 176]
    ab_v  = [31646, 5643, 74245, 16779, 1915, 3203, 2138, 1546, 516]
    pw_v  = [37814, 39827, 45127, 718, 1235, 4707, 2019, 1379, 629]
    pt_v  = [41261, 28015, 7896, 24813, 51660, 29268, 25571, 22823, 21283]

    fig, ax = plt.subplots(figsize=(14.0, 5.6), dpi=220)
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(PANEL)

    x = np.arange(len(tasks))
    w = 0.20
    b1 = ax.bar(x - 1.5*w, pwf_v, width=w, label="pwf (Ours) — 8/9 wins", color=GREEN, zorder=3)
    ax.bar(x - 0.5*w, ab_v,  width=w, label="agent-browser (Vercel Labs)", color="#388bfd", zorder=3)
    ax.bar(x + 0.5*w, pw_v,  width=w, label="playwright-cli (Microsoft)", color="#8b949e", zorder=3)
    ax.bar(x + 1.5*w, pt_v,  width=w, label="pinchtab (PinchTab)", color=AMBER, zorder=3)

    ax.set_yscale("log")
    ax.set_ylim(100, 140000)
    ax.set_xticks(x)
    ax.set_xticklabels(tasks, color=TEXT, fontsize=9.2, fontweight="bold")
    ax.tick_params(axis="x", length=0, pad=8)
    ax.tick_params(axis="y", colors=MUTED, labelsize=9)
    ax.yaxis.grid(True, which="major", color=BORDER, linestyle="--", linewidth=0.7, alpha=0.7, zorder=0)
    ax.set_axisbelow(True)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.set_ylabel("Tool Output Characters (log scale · lower is better)", color=MUTED, fontsize=9.8, labelpad=10)
    ax.yaxis.set_major_formatter(plt.FuncFormatter(lambda y, _: f"{int(y/1000)}K" if y >= 1000 else f"{int(y)}"))

    ax.axvline(3.5, color=BLUE, linestyle=":", linewidth=1.2, alpha=0.65, zorder=2)
    ax.text(1.5, 102000, "Suite A: Real-World Web Apps", ha="center", color="#79c0ff", fontsize=9.5, fontweight="bold")
    ax.text(6.0, 102000, "Suite B: Official detrin/brow Fixtures", ha="center", color="#79c0ff", fontsize=9.5, fontweight="bold")

    for bar, val in zip(b1, pwf_v):
        lbl = f"{val/1000:.1f}K" if val >= 1000 else str(val)
        ax.text(bar.get_x() + bar.get_width()/2, val * 1.16, lbl,
                ha="center", va="bottom", color=GREEN, fontsize=8.3, fontweight="bold", zorder=5)

    ax.legend(loc="upper center", bbox_to_anchor=(0.5, 1.13), ncol=4, frameon=False,
              labelcolor=TEXT, fontsize=9.5, handlelength=1.4)
    fig.suptitle("Per-Task Output Size Across All 9 Benchmarks (Log Scale)",
                 color=TEXT, fontsize=15, fontweight="bold", y=0.97)
    fig.text(0.5, 0.02, "All 4 tools achieved 9/9 (100%) pass rate on identical fresh headless Google Chrome for Testing",
             ha="center", color=MUTED, fontsize=8.8)
    plt.subplots_adjust(left=0.07, right=0.98, top=0.78, bottom=0.16)
    plt.savefig(os.path.join(OUT_DIR, "per_task_comparison.png"), dpi=220, facecolor=BG)
    plt.close(fig)


def make_evolution():
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13.5, 5.2), dpi=220)
    fig.patch.set_facecolor(BG)

    stages = [
        "Baseline\nplaywright-cli\n(v0_raw)",
        "Stage 1 #1\nmain_compact\n(v3)",
        "Stage 2 #3\nultra_terse_dsl\n(r2)",
        "Stage 2 #1\none_shot_macro\n(r2)",
        "Stage 3 Final\npwf\n(Production)",
    ]
    totals = [170796, 17361, 9638, 7945, 5219]
    peaks = [22407, 7700, 3807, 3445, 1205]
    x = list(range(len(stages)))

    ax1.set_facecolor(PANEL)
    ax1.plot(x, totals, color=GREEN, linewidth=3.0, marker="o", markersize=9, zorder=4)
    ax1.fill_between(x, totals, 2500, color=GREEN, alpha=0.14, zorder=2)
    ax1.set_yscale("log")
    ax1.set_ylim(2500, 380000)
    ax1.set_xlim(-0.35, 4.45)
    ax1.set_yticks([10000, 100000])
    ax1.set_yticklabels(["10K", "100K"], color=MUTED, fontsize=10)
    ax1.set_xticks(x)
    ax1.set_xticklabels(stages, color=TEXT, fontsize=9, fontweight="bold")
    ax1.grid(axis="y", color=BORDER, linestyle="--", linewidth=0.7, alpha=0.7)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.tick_params(axis="x", length=0, pad=8)
    ax1.tick_params(axis="y", colors=MUTED)

    for xi, yi, (lbl, offset, col, ha) in zip(x, totals, [
        ("170.8K", (0, 12), TEXT, "center"),
        ("17.4K", (18, 12), TEXT, "left"),
        ("9.6K", (0, 13), TEXT, "center"),
        ("7.9K", (0, 13), TEXT, "center"),
        ("5,219 ch\n(-96.9%)", (0, 14), GREEN, "center"),
    ]):
        ax1.annotate(lbl, (xi, yi), xytext=offset, textcoords="offset points",
                     ha=ha, va="bottom", color=col, fontsize=9.5, fontweight="bold", zorder=5)

    ax1.text(0.0, 1.11, "Total Output Chars (Suite A, 4 Tasks)", transform=ax1.transAxes,
             color=TEXT, fontsize=12.5, fontweight="bold", va="bottom")
    ax1.text(0.0, 1.03, "96.9% reduction (32.7× smaller) from raw @playwright/cli", transform=ax1.transAxes,
             color=MUTED, fontsize=9.5, va="bottom")

    ax2.set_facecolor(PANEL)
    bars = ax2.bar(x, peaks, width=0.52, color=["#484f58", "#6e7681", "#2f81f7", "#2f81f7", GREEN], zorder=3)
    ax2.set_ylim(0, 27500)
    ax2.set_yticks([5000, 10000, 15000, 20000, 25000])
    ax2.set_yticklabels(["5K", "10K", "15K", "20K", "25K"], color=MUTED, fontsize=10)
    ax2.set_xticks(x)
    ax2.set_xticklabels(stages, color=TEXT, fontsize=9, fontweight="bold")
    ax2.grid(axis="y", color=BORDER, linestyle="--", linewidth=0.7, alpha=0.7)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.tick_params(axis="x", length=0, pad=8)
    ax2.tick_params(axis="y", colors=MUTED)
    ax2.axhline(16400, color=RED, linestyle="--", linewidth=1.6, zorder=4)
    ax2.text(4.38, 17100, "16.4K Local LLM Window", color=RED, fontsize=9.5, fontweight="bold", ha="right", va="bottom")

    for bar, lbl, idx in zip(bars, ["22.4K", "7.7K", "3.8K", "3.4K", "1,205"], x):
        ax2.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 650, lbl,
                 ha="center", va="bottom", color=GREEN if idx == 4 else TEXT, fontsize=9.8, fontweight="bold")

    ax2.text(0.0, 1.11, "Peak Single-Turn Output Chars", transform=ax2.transAxes,
             color=TEXT, fontsize=12.5, fontweight="bold", va="bottom")
    ax2.text(0.0, 1.03, "94.6% reduction (18.6× smaller) · Fits 16K local models easily", transform=ax2.transAxes,
             color=MUTED, fontsize=9.5, va="bottom")

    fig.suptitle("Empirical Optimization Trajectory — 21 Variants Across 3 Stages",
                 color=TEXT, fontsize=15.5, fontweight="bold", y=0.97)
    fig.text(0.5, 0.025,
             "All variants achieved 4/4 (100%) pass rate on Suite A · Average tool calls dropped from 8.25 to 2.75 (3.0× fewer)",
             ha="center", color=MUTED, fontsize=9.5)
    plt.subplots_adjust(left=0.065, right=0.975, top=0.76, bottom=0.20, wspace=0.22)
    plt.savefig(os.path.join(OUT_DIR, "evolution.png"), facecolor=BG, dpi=220)
    plt.close(fig)


def make_architecture():
    fig, ax = plt.subplots(figsize=(13.5, 5.4), dpi=220)
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)
    ax.set_xlim(0, 13.5)
    ax.set_ylim(0, 5.4)
    ax.axis("off")

    ax.text(6.75, 5.05, "How pwf Compresses Browser Automation for AI Agents",
            ha="center", va="center", color=TEXT, fontsize=16, fontweight="bold")
    ax.text(6.75, 4.68, "Zero-daemon CLI pipeline: 1-call batched actions in, ultra-terse <main> DSL out",
            ha="center", va="center", color=MUTED, fontsize=10.5)

    def draw_box(x, y, w, h, fc, ec, lw=1.6, radius=0.18):
        ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0.02,rounding_size={radius}",
                                    facecolor=fc, edgecolor=ec, linewidth=lw, zorder=2))

    def draw_arrow(x1, y1, x2, y2, color=MUTED, lw=2.0):
        ax.add_patch(FancyArrowPatch((x1, y1), (x2, y2), arrowstyle="-|>,head_length=7,head_width=4.5",
                                     color=color, linewidth=lw, zorder=4))

    draw_box(0.35, 1.55, 2.55, 2.65, BLUE_BG, BLUE, lw=1.8)
    ax.text(1.625, 3.85, "AI Coding Agent", ha="center", va="center", color=BLUE, fontsize=12, fontweight="bold", zorder=3)
    ax.text(1.625, 3.53, "Codex · Claude · Local LLM", ha="center", va="center", color=MUTED, fontsize=8.8, zorder=3)
    draw_box(0.55, 2.65, 2.15, 0.62, PANEL, BORDER, lw=1.0, radius=0.10)
    ax.text(1.625, 3.07, "1-Call Macro Input", ha="center", va="center", color=MUTED, fontsize=7.8, fontweight="bold", zorder=3)
    ax.text(1.625, 2.82, "pwf do e4=Audio e5=15000 e7", ha="center", va="center", color=TEXT, fontsize=7.6, family="monospace", fontweight="bold", zorder=3)
    draw_box(0.55, 1.78, 2.15, 0.65, GREEN_BG, GREEN, lw=1.1, radius=0.10)
    ax.text(1.625, 2.23, "Ultra-Terse Context", ha="center", va="center", color=GREEN, fontsize=8.2, fontweight="bold", zorder=3)
    ax.text(1.625, 1.97, "1,205 ch peak (-94.6%)", ha="center", va="center", color=TEXT, fontsize=8.5, fontweight="bold", zorder=3)

    draw_box(3.55, 1.35, 6.25, 3.05, PANEL, GREEN, lw=2.0)
    ax.text(6.675, 4.10, "pwf  Compression & Macro Engine  (bin/pwf.mjs)", ha="center", va="center", color=GREEN, fontsize=11.8, fontweight="bold", zorder=3)

    for sx, sy, title, desc, accent in [
        (3.80, 2.85, "1. Landmark Stripper", "Drops banner, nav, sidebar & footer;\nkeeps <main> signal only", GREEN),
        (6.85, 2.85, "2. Dialog-First Focus", "Auto-scopes output to active modal\nso background forms never leak", BLUE),
        (3.80, 1.60, "3. 1-Letter Role DSL", "b[eN] i[eN] s[eN] c[eN] l[eN]\n+ compact Markdown pipe tables", PURPLE),
        (6.85, 1.60, "4. Macro & Local Cache", "Chains fills/selects/clicks in 1 call;\n--find greps cache + table headers", AMBER),
    ]:
        draw_box(sx, sy, 2.75, 1.00, CARD_ALT, BORDER, lw=1.2, radius=0.12)
        ax.add_patch(FancyBboxPatch((sx + 0.04, sy + 0.14), 0.06, 0.72, boxstyle="round,pad=0.0,rounding_size=0.03",
                                    facecolor=accent, edgecolor="none", zorder=3))
        ax.text(sx + 0.22, sy + 0.74, title, ha="left", va="center", color=accent, fontsize=9.3, fontweight="bold", zorder=3)
        ax.text(sx + 0.22, sy + 0.34, desc, ha="left", va="center", color=TEXT, fontsize=8.0, linespacing=1.32, zorder=3)

    draw_box(10.45, 1.55, 2.70, 2.65, PURPLE_BG, PURPLE, lw=1.8)
    ax.text(11.80, 3.85, "@playwright/cli", ha="center", va="center", color=PURPLE, fontsize=12, fontweight="bold", zorder=3)
    ax.text(11.80, 3.53, "Zero-daemon · Raw ARIA Tree", ha="center", va="center", color=MUTED, fontsize=8.5, zorder=3)
    draw_box(10.65, 2.55, 2.30, 0.75, PANEL, BORDER, lw=1.0, radius=0.10)
    ax.text(11.80, 3.10, "Chrome Execution Modes", ha="center", va="center", color=TEXT, fontsize=8.2, fontweight="bold", zorder=3)
    ax.text(11.80, 2.78, "--browser=chrome (default)\n--extension · --cdp", ha="center", va="center", color=MUTED, fontsize=7.6, family="monospace", linespacing=1.35, zorder=3)
    draw_box(10.65, 1.78, 2.30, 0.56, "#2a1618", RED, lw=1.0, radius=0.10)
    ax.text(11.80, 2.06, "Raw Snapshot: ~22.4 KB", ha="center", va="center", color="#ffa198", fontsize=8.5, fontweight="bold", zorder=3)

    draw_arrow(2.93, 3.32, 3.52, 3.32, color=BLUE, lw=2.2)
    ax.text(3.225, 3.52, "cmd", ha="center", va="center", color=BLUE, fontsize=8, fontweight="bold")
    draw_arrow(3.52, 2.15, 2.93, 2.15, color=GREEN, lw=2.2)
    ax.text(3.225, 1.94, "DSL", ha="center", va="center", color=GREEN, fontsize=8, fontweight="bold")
    draw_arrow(9.83, 3.32, 10.42, 3.32, color=PURPLE, lw=2.2)
    ax.text(10.125, 3.52, "exec", ha="center", va="center", color=PURPLE, fontsize=8, fontweight="bold")
    draw_arrow(10.42, 2.15, 9.83, 2.15, color=RED, lw=2.2)
    ax.text(10.125, 1.94, "YAML", ha="center", va="center", color="#ffa198", fontsize=8, fontweight="bold")

    draw_box(0.35, 0.30, 12.80, 0.72, PANEL, BORDER, lw=1.2, radius=0.14)
    for mx, val, desc, col in [
        (1.95, "32.7×", "smaller output vs. raw CLI (Suite A)", GREEN),
        (5.15, "6.0×", "smaller than agent-browser (9 tasks)", BLUE),
        (8.35, "11.1×", "smaller than pinchtab (9 tasks)", AMBER),
        (11.45, "9/9 (100%)", "pass rate on fresh Chrome", PURPLE),
    ]:
        ax.text(mx, 0.78, val, ha="center", va="center", color=col, fontsize=11.5, fontweight="bold", zorder=3)
        ax.text(mx, 0.48, desc, ha="center", va="center", color=MUTED, fontsize=8.0, zorder=3)

    plt.subplots_adjust(left=0, right=1, top=1, bottom=0)
    plt.savefig(os.path.join(OUT_DIR, "architecture.png"), facecolor=BG, dpi=220)
    plt.close(fig)




def make_comparison_table():
    fig, ax = plt.subplots(figsize=(14.4, 5.1), dpi=220)
    fig.patch.set_facecolor(BG)
    ax.set_facecolor(BG)
    ax.set_xlim(0, 14.4)
    ax.set_ylim(0, 5.1)
    ax.axis("off")

    ax.text(0.45, 4.70, "Head-to-Head Benchmark Comparison Table (9 Tasks: Suite A + Suite B)",
            ha="left", va="center", color=TEXT, fontsize=15.5, fontweight="bold")
    ax.text(0.45, 4.35, "Fresh isolated headless Google Chrome for Testing · codex exec (low reasoning) · Lower is better except Pass Rate",
            ha="left", va="center", color=MUTED, fontsize=9.6)

    tx, ty, tw, th = 0.40, 0.72, 13.60, 3.30
    ax.add_patch(FancyBboxPatch((tx, ty), tw, th, boxstyle="round,pad=0.0,rounding_size=0.14",
                                facecolor=PANEL, edgecolor=BORDER, linewidth=1.3, zorder=1))

    cols = [
        ("Tool", 1.70, "left", 0.65),
        ("Pass Rate", 3.85, "center", None),
        ("Avg Calls", 5.15, "center", None),
        ("Total Output\n(9 Tasks)", 6.75, "center", None),
        ("vs. pwf", 8.20, "center", None),
        ("Peak Turn\nOutput", 9.65, "center", None),
        ("Model\nTokens", 10.95, "center", None),
        ("Suite A\n(4 Web Apps)", 12.15, "center", None),
        ("Suite B\n(5 detrin/brow)", 13.38, "center", None),
    ]

    hdr_y = ty + th - 0.68
    ax.add_patch(FancyBboxPatch((tx + 0.02, hdr_y), tw - 0.04, 0.66,
                                boxstyle="round,pad=0.0,rounding_size=0.12",
                                facecolor=CARD_ALT, edgecolor="none", zorder=2))
    ax.plot([tx, tx + tw], [hdr_y, hdr_y], color=BORDER, linewidth=1.1, zorder=3)

    for label, cx, align, lx in cols:
        ax.text(lx if align == "left" else cx, hdr_y + 0.33, label, ha=align, va="center",
                color=MUTED, fontsize=8.8, fontweight="bold", linespacing=1.22, zorder=4)

    rows = [
        ("pwf  v1.0", "Playwright Fast & Focused (Ours)",
         ["9/9 (100%)", "4.33", "22,843 ch", "1.0× (#1)", "13,634 ch", "2,853", "5,240 ch", "17,603 ch"],
         True, {0, 1, 2, 3, 4, 5, 6}),
        ("playwright-cli  v0.1.26", "microsoft/playwright-cli",
         ["9/9 (100%)", "5.33", "133,455 ch", "5.8× larger", "22,707 ch", "3,339", "123,486 ch", "9,969 ch"],
         False, set()),
        ("agent-browser  v0.45.0", "vercel-labs/agent-browser",
         ["9/9 (100%)", "7.33", "137,631 ch", "6.0× larger", "16,277 ch", "3,807", "128,313 ch", "9,318 ch*"],
         False, {7}),
        ("pinchtab  v0.15.2", "pinchtab/pinchtab",
         ["9/9 (100%)", "9.22", "252,590 ch", "11.1× larger", "20,260 ch", "4,987", "101,985 ch", "150,605 ch"],
         False, set()),
    ]
    row_h = (hdr_y - ty) / len(rows)
    for idx, (tool, sub, vals, is_pwf, best_cols) in enumerate(rows):
        ry = hdr_y - (idx + 1) * row_h
        if is_pwf:
            ax.add_patch(FancyBboxPatch((tx + 0.04, ry + 0.03), tw - 0.08, row_h - 0.06,
                                        boxstyle="round,pad=0.0,rounding_size=0.08",
                                        facecolor="#102419", edgecolor=GREEN, linewidth=1.4, zorder=2))
        elif idx % 2 == 1:
            ax.add_patch(FancyBboxPatch((tx + 0.02, ry + 0.01), tw - 0.04, row_h - 0.02,
                                        boxstyle="round,pad=0.0,rounding_size=0.04",
                                        facecolor="#131820", edgecolor="none", zorder=2))
        if idx < len(rows) - 1 and not is_pwf:
            ax.plot([tx + 0.08, tx + tw - 0.08], [ry, ry], color=BORDER, linewidth=0.6, alpha=0.6, zorder=3)
        cy = ry + row_h / 2
        ax.text(0.65, cy + 0.11, tool, ha="left", va="center",
                color=GREEN if is_pwf else TEXT, fontsize=10.5, fontweight="bold", zorder=4)
        ax.text(0.65, cy - 0.14, sub, ha="left", va="center",
                color="#7ee787" if is_pwf else MUTED, fontsize=8.0, zorder=4)
        for c_idx, val in enumerate(vals):
            cx = cols[c_idx + 1][1]
            is_best = c_idx in best_cols
            if is_pwf and c_idx == 3:
                ax.add_patch(FancyBboxPatch((cx - 0.56, cy - 0.16), 1.12, 0.32,
                                            boxstyle="round,pad=0.0,rounding_size=0.08",
                                            facecolor="#1b472b", edgecolor=GREEN, linewidth=1.0, zorder=3))
                ax.text(cx, cy, val, ha="center", va="center", color=GREEN, fontsize=9.2, fontweight="bold", zorder=4)
            else:
                col = GREEN if (is_pwf and is_best) else (BLUE if is_best else (TEXT if is_pwf else "#c9d1d9"))
                if not is_pwf and c_idx == 3:
                    col = AMBER if "11.1" in val else MUTED
                ax.text(cx, cy, val, ha="center", va="center",
                        color=col, fontsize=9.5 if (is_pwf or is_best) else 9.1,
                        fontweight="bold" if (is_pwf or is_best) else "normal", zorder=4)

    ax.text(0.45, 0.36,
            "* pwf won 8/9 tasks outright (9,113 ch vs. 132K–201K for competitors). On B1_large_snapshot (550 items), agent-browser & playwright-cli used eval while pwf's prompt omitted eval.",
            ha="left", va="center", color=MUTED, fontsize=8.4)
    plt.subplots_adjust(left=0, right=1, top=1, bottom=0)
    plt.savefig(os.path.join(OUT_DIR, "comparison_table.png"), facecolor=BG, dpi=220)
    plt.close(fig)


if __name__ == "__main__":
    make_benchmark()
    make_per_task()
    make_evolution()
    make_architecture()
    make_comparison_table()
    print("Generated all 5 charts in", OUT_DIR)
