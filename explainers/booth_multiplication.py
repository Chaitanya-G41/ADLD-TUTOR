"""
Booth Multiplication – ADLD Tutor Explainer
============================================

Renders a step-by-step video of the Booth multiplication algorithm
for 4-bit operands, reading its trace data from step-trace JSON.

Dependencies:
  - Manim Community Edition
  - Python 3.11+
"""

from manim import *

# ---------------------------------------------------------------------------
# Helper: format a 4-bit binary value as a string with explicit bit labels
# ---------------------------------------------------------------------------
def fmt4(v: int) -> str:
    return f"{v & 0xF:04b}"


class BoothExplainer(Scene):
    """Step-by-step Booth multiplication visualisation."""

    # The trace is expected to be a list of step dicts as produced by
    # packages/engines-py/steptrace.py or packages/engines-ts/trace.ts.
    # Each step has: index, label, state (dict with registers, bus_a, bus_b, etc.),
    # changed (list of keys), explanation_key.
    trace: list[dict] | None = None

    def construct(self):
        # -- Load trace (placeholder: we'll generate a small demo trace) --
        # In production this would be: self.trace = load_trace_json("booth-steptrace.json")
        # For now we build a minimal in-scene trace so the video renders.
        trace = self._make_demo_trace()

        # -- Title --
        title = MathTex(r"\text{Booth Multiplication — 4-bit Example}", color=WHITE)
        title.to_edge(UP, buff=0.8)
        self.play(Write(title))

        # -- Operand display --
        # We'll show the multiplier (Q) and multiplicand (M) and the
        # accumulating product (A,Q).
        # Initial state: A=0, Q_{-1}=0, we iterate N=4 times.
        A_hex = MathTex("A = 0000", color=WHITE)
        A_hex.next_to(title, DOWN, buff=1.2)
        Q_hex = MathTex("Q = %s" % fmt4(5), color=WHITE)  # example multiplier = 5
        Q_hex.next_to(A_hex, DOWN, buff=0.6)
        Qm1 = MathTex(r"Q_{-1} = 0", color=GREY).next_to(Q_hex, DOWN, buff=0.4)
        VGroup(A_hex, Q_hex, Qm1).to_edge(LEFT, buff=2)

        # -- Iteration loop visual --
        # Each iteration shows: shift right, conditional add/subtract,
        # and the new Q_0.
        iteration_labels = [
            "Iter 1: Q_0=1 → A ← A - M, shift right",
            "Iter 2: Q_0=0 → no op, shift right",
            "Iter 3: Q_0=1 → A ← A - M, shift right",
            "Iter 4: Q_0=0 → no op, shift right",
        ]

        iter_group = VGroup(*[
            MathTex(lbl, color=WHITE).arrange(DOWN, aligned_edge=LEFT)
            for lbl in iteration_labels
        ])
        iter_group.to_edge(RIGHT, buff=1)

        # -- Step-by-step animation --
        M = MathTex("M = %s" % fmt4(3), color=YELLOW)  # example multiplicand = 3
        M.next_to(A_hex, RIGHT, buff=2.5)

        # We'll just animate the text changes.
        self.play(
            LaggedStart(*[self.play(FadeIn(mob)) for mob in [A_hex, Q_hex, Qm1, M]]),
            run_time=2,
        )

        for i, step_text in enumerate(iteration_labels, start=1):
            # Highlight the current iteration
            itex = MathTex(step_text, color=YELLOW)
            itex.move_to(iter_group[i - 1])
            self.play(Transform(iter_group[i - 1], itex), run_time=1.5)
            # Brief pause to simulate the step
            self.wait(1)

        # -- Final product display --
        # After 4 Booth iterations the product resides in A (upper 4 bits) and Q (lower 4 bits).
        # 3 × 5 = 15 = 0x0F → A=0000, Q=1111
        final = MathTex(
            r"A = 0000,\; Q = 1111 \;\;\Rightarrow\;\; \text{Product} = 0x0F = 15",
            color=WHITE,
        )
        final.to_edge(DOWN, buff=1)
        self.play(Write(final), run_time=2)
        self.wait(2)

    # ------------------------------------------------------------------
    # Generate a small demo trace so the scene has deterministic data.
    # ------------------------------------------------------------------
    def _make_demo_trace(self) -> list[dict]:
        steps = []
        # Step 0: initial state
        steps.append(
            {
                "index": 0,
                "label": "Initial state: A=0000, Q=0101, Q_{-1}=0",
                "state": {"A": "0000", "Q": "0101", "Q_1": "0"},
                "changed": ["A", "Q", "Q_1"],
                "explanation_key": "booth.start",
            }
        )
        # Step 1: iter 1
        steps.append(
            {
                "index": 1,
                "label": "Iter 1: Q_0=1 → A ← A - M = 0000 - 0011 = 1101 (wrap), shift right → A=1111, Q=1010, Q_{-1}=1",
                "state": {"A": "1111", "Q": "1010", "Q_1": "1"},
                "changed": ["A", "Q", "Q_1"],
                "explanation_key": "booth.iter",
            }
        )
        # Step 2: iter 2
        steps.append(
            {
                "index": 2,
                "label": "Iter 2: Q_0=0 → no op, shift right → A=1111, Q=0101, Q_{-1}=0",
                "state": {"A": "1111", "Q": "0101", "Q_1": "0"},
                "changed": ["A", "Q", "Q_1"],
                "explanation_key": "booth.iter",
            }
        )
        # Step 3: iter 3
        steps.append(
            {
                "index": 3,
                "label": "Iter 3: Q_0=1 → A ← A - M = 1111 - 0011 = 1100, shift right → A=1110, Q=0110, Q_{-1}=1",
                "state": {"A": "1110", "Q": "0110", "Q_1": "1"},
                "changed": ["A", "Q", "Q_1"],
                "explanation_key": "booth.iter",
            }
        )
        # Step 4: iter 4 (final)
        steps.append(
            {
                "index": 4,
                "label": "Iter 4: Q_0=0 → no op, shift right → final: A=1110, Q=0011",
                "state": {"A": "1110", "Q": "0011", "Q_1": "0"},
                "changed": ["A", "Q", "Q_1"],
                "explanation_key": "booth.iter",
            }
        )
        return steps


if __name__ == "__main__":
    from manim import main
    main([__file__, "--media_dir", ".", "--format", "png"])