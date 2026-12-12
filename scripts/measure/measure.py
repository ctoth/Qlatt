"""Independent acoustic measurement instrument for Qlatt.

WAV path in, versioned JSON (contract "qlatt-measure/1") on stdout.

This instrument deliberately shares no code with the synthesizer (the ruler
must not be made by the thing being measured). All algorithms are Praat's,
accessed via parselmouth's direct bindings to Praat's C/C++ internals, so
results are bit-identical to Praat itself.

Citations:
- Pitch & harmonicity (HNR): Boersma 1993, "Accurate short-term analysis of
  the fundamental frequency and the harmonics-to-noise ratio of a sampled
  sound", Proc. Institute of Phonetic Sciences 17, 97-110.
- Formants: Burg's method as implemented in Praat ("Sound: To Formant
  (burg)..."), after Childers 1978 / Press et al., Numerical Recipes.
- Bindings: Jadoul, Thompson & de Boer 2018, "Introducing Parselmouth: A
  Python interface to Praat", Journal of Phonetics 71, 1-15.
- Praat: Boersma & Weenink, "Praat: doing phonetics by computer".

Notes:
- jitter/shimmer are defined for sustained phonation; on running speech they
  are comparative signals only, not absolute voice-quality claims.
- Unvoiced/undefined values are emitted as JSON null (never NaN).
"""

import argparse
import json
import math
import statistics
import sys

import parselmouth
from parselmouth.praat import call

CONTRACT = "qlatt-measure/1"

CITATIONS = [
    "Boersma 1993 (pitch, HNR)",
    "Childers 1978 / Burg (formants, per Praat manual)",
    "Jadoul, Thompson & de Boer 2018 (parselmouth)",
]


def clean(value):
    """NaN/Inf -> None so the JSON stays standard-compliant."""
    if value is None or isinstance(value, str):
        return value
    if math.isnan(value) or math.isinf(value):
        return None
    return round(float(value), 3)


def main() -> int:
    parser = argparse.ArgumentParser(description="Measure a WAV with Praat algorithms; emit qlatt-measure/1 JSON")
    parser.add_argument("wav", help="path to WAV file")
    parser.add_argument("--time-step", type=float, default=0.01, help="analysis grid step in seconds (default 0.01)")
    parser.add_argument("--pitch-floor", type=float, default=75.0, help="pitch floor Hz (Praat default 75)")
    parser.add_argument("--pitch-ceiling", type=float, default=600.0, help="pitch ceiling Hz (Praat default 600)")
    parser.add_argument("--max-formant", type=float, default=5500.0, help="formant ceiling Hz (Praat default 5500; use 5000 for male-range voices)")
    parser.add_argument("--formant-count", type=int, default=4, help="number of formants to report per frame (default 4)")
    parser.add_argument("--summary-only", action="store_true", help="omit per-frame data")
    parser.add_argument("--out", help="write JSON to file instead of stdout")
    args = parser.parse_args()

    warnings: list[str] = []

    sound = parselmouth.Sound(args.wav)
    channels = sound.n_channels
    if channels > 1:
        sound = sound.convert_to_mono()
        warnings.append(f"input had {channels} channels; converted to mono")

    duration = sound.duration
    step = args.time_step

    pitch = sound.to_pitch(time_step=step, pitch_floor=args.pitch_floor, pitch_ceiling=args.pitch_ceiling)
    formant = sound.to_formant_burg(
        time_step=step,
        max_number_of_formants=5.0,
        maximum_formant=args.max_formant,
    )
    intensity = None
    try:
        intensity = sound.to_intensity(minimum_pitch=args.pitch_floor, time_step=step)
    except Exception as exc:  # Praat refuses on very short sounds
        warnings.append(f"intensity unavailable: {exc}")

    # Unified analysis grid: one row per time step, every measure queried at
    # the same instants so downstream consumers never need to align grids.
    frames = []
    n_steps = max(1, int(duration / step))
    for i in range(n_steps):
        t = (i + 0.5) * step
        if t >= duration:
            break
        f0 = clean(call(pitch, "Get value at time", t, "Hertz", "linear"))
        fmts = []
        bws = []
        for n in range(1, args.formant_count + 1):
            fmts.append(clean(call(formant, "Get value at time", n, t, "hertz", "linear")))
            bws.append(clean(call(formant, "Get bandwidth at time", n, t, "hertz", "linear")))
        row = {"t": round(t, 4), "f0Hz": f0, "formantsHz": fmts, "bandwidthsHz": bws}
        if intensity is not None:
            row["intensityDb"] = clean(call(intensity, "Get value at time", t, "cubic"))
        frames.append(row)

    voiced = [f for f in frames if f["f0Hz"] is not None]
    f0_values = [f["f0Hz"] for f in voiced]

    formant_medians = []
    for n in range(args.formant_count):
        vals = [f["formantsHz"][n] for f in voiced if f["formantsHz"][n] is not None]
        formant_medians.append(round(statistics.median(vals), 3) if vals else None)

    mean_hnr = None
    try:
        harmonicity = sound.to_harmonicity_cc(
            time_step=step,
            minimum_pitch=args.pitch_floor,
            silence_threshold=0.1,
            periods_per_window=1.0,
        )
        mean_hnr = clean(call(harmonicity, "Get mean", 0, 0))
    except Exception as exc:
        warnings.append(f"harmonicity unavailable: {exc}")

    jitter_local = None
    shimmer_local = None
    try:
        point_process = call(sound, "To PointProcess (periodic, cc)", args.pitch_floor, args.pitch_ceiling)
        jitter_local = clean(call(point_process, "Get jitter (local)", 0, 0, 0.0001, 0.02, 1.3))
        shimmer_local = clean(call([sound, point_process], "Get shimmer (local)", 0, 0, 0.0001, 0.02, 1.3, 1.6))
    except Exception as exc:
        warnings.append(f"jitter/shimmer unavailable: {exc}")

    intensity_values = [f.get("intensityDb") for f in frames if f.get("intensityDb") is not None]

    report = {
        "contract": CONTRACT,
        "instrument": {
            "library": "praat-parselmouth",
            "parselmouthVersion": parselmouth.VERSION,
            "praatVersion": parselmouth.PRAAT_VERSION,
            "pythonVersion": sys.version.split()[0],
        },
        "input": {
            "path": args.wav,
            "sampleRateHz": sound.sampling_frequency,
            "durationSec": round(duration, 6),
            "channels": channels,
        },
        "settings": {
            "timeStepSec": step,
            "pitchFloorHz": args.pitch_floor,
            "pitchCeilingHz": args.pitch_ceiling,
            "maxFormantHz": args.max_formant,
            "formantCount": args.formant_count,
        },
        "summary": {
            "f0": {
                "meanHz": round(statistics.fmean(f0_values), 3) if f0_values else None,
                "medianHz": round(statistics.median(f0_values), 3) if f0_values else None,
                "minHz": min(f0_values) if f0_values else None,
                "maxHz": max(f0_values) if f0_values else None,
                "voicedFraction": round(len(voiced) / len(frames), 4) if frames else 0.0,
            },
            "formantsVoicedMedianHz": formant_medians,
            "intensity": {
                "meanDb": round(statistics.fmean(intensity_values), 3) if intensity_values else None,
                "maxDb": max(intensity_values) if intensity_values else None,
            },
            "voiceQuality": {
                "meanHnrDb": mean_hnr,
                "jitterLocal": jitter_local,
                "shimmerLocal": shimmer_local,
            },
        },
        "warnings": warnings,
        "citations": CITATIONS,
    }
    if not args.summary_only:
        report["frames"] = frames

    text = json.dumps(report, indent=2)
    if args.out:
        with open(args.out, "w", encoding="utf-8") as handle:
            handle.write(text + "\n")
    else:
        print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
