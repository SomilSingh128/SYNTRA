import csv
from datetime import datetime, timezone
from typing import Dict, List
from sqlalchemy.orm import Session
from app.config import settings
from app.database.models import BenchmarkRecord


class BenchmarkEvaluator:
    """
    Empirical Performance Evaluation Suite (Synopsis Module 11).
    Logs recognition accuracy, response latency (ms), and false activation rates
    across GAZE_ONLY, GESTURE_ONLY, VOICE_ONLY, and MULTIMODAL modes.
    """

    def record_trial(
        self,
        db: Session,
        mode: str,
        expected_intent: str,
        actual_intent: str,
        latency_ms: float,
        false_activation: bool = False,
    ) -> BenchmarkRecord:
        is_correct = expected_intent.upper() == actual_intent.upper() and not false_activation
        now = datetime.now(timezone.utc)

        record = BenchmarkRecord(
            timestamp=now,
            mode=mode.upper(),
            expected_intent=expected_intent.upper(),
            actual_intent=actual_intent.upper(),
            is_correct=is_correct,
            false_activation=false_activation,
            latency_ms=round(latency_ms, 2),
        )
        db.add(record)
        db.commit()
        db.refresh(record)

        # Also append to CSV for direct inclusion in the MCA Project Report
        try:
            file_exists = settings.BENCHMARK_FILE.exists()
            with open(settings.BENCHMARK_FILE, mode="a", newline="", encoding="utf-8") as f:
                writer = csv.writer(f)
                if not file_exists:
                    writer.writerow(
                        [
                            "timestamp",
                            "mode",
                            "expected_intent",
                            "actual_intent",
                            "is_correct",
                            "false_activation",
                            "latency_ms",
                        ]
                    )
                writer.writerow(
                    [
                        now.isoformat(),
                        record.mode,
                        record.expected_intent,
                        record.actual_intent,
                        record.is_correct,
                        record.false_activation,
                        record.latency_ms,
                    ]
                )
        except Exception:
            pass

        return record

    @staticmethod
    def get_comparative_metrics(db: Session) -> List[Dict]:
        """
        Returns comparative metrics across individual vs. multimodal modes for the React Analytics Charts.
        Returns an empty list when no benchmark trials have been recorded.
        """
        records = db.query(BenchmarkRecord).all()
        if not records:
            return []

        modes = ["GAZE_ONLY", "GESTURE_ONLY", "VOICE_ONLY", "MULTIMODAL"]
        summary = []
        for m in modes:
            subset = [r for r in records if r.mode == m]
            if not subset:
                continue
            total = len(subset)
            correct = sum(1 for r in subset if r.is_correct)
            false_acts = sum(1 for r in subset if r.false_activation)
            detected_trials = [r for r in subset if r.actual_intent != "NONE"]
            avg_lat = (
                sum(r.latency_ms for r in detected_trials) / len(detected_trials)
                if detected_trials else 0.0
            )
            summary.append(
                {
                    "mode": m.replace("_", " ").title(),
                    "accuracy": round((correct / total) * 100, 1),
                    "latency_ms": round(avg_lat, 1),
                    "false_activation_rate": round((false_acts / total) * 100, 1),
                }
            )
        return summary


benchmark_evaluator = BenchmarkEvaluator()