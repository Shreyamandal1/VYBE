import json
import math
import random
import wave
from array import array
from pathlib import Path


FRONTEND_ROOT = Path(__file__).resolve().parents[1]
TRACKS = json.loads((FRONTEND_ROOT / "src/data/musicLibrary.json").read_text())
OUTPUT_DIR = FRONTEND_ROOT / "public/music"
SAMPLE_RATE = 16000
DURATION = 24
SCALES = {
    "Hindi": (0, 2, 4, 7, 9),
    "Bengali": (0, 2, 5, 7, 9),
    "English": (0, 2, 4, 5, 7, 9, 11),
}


def midi_frequency(note):
    return 440 * 2 ** ((note - 69) / 12)


def render_track(track, output_path):
    rng = random.Random(track["id"])
    scale = SCALES[track["category"]]
    root = 48 + (track["id"] % 7)
    tempo = 82 + (track["id"] * 11 % 34)
    beat_length = 60 / tempo
    step_length = beat_length / 2
    step_count = math.ceil(DURATION / step_length)
    melody = []

    for step in range(step_count):
        if rng.random() < 0.18:
            melody.append(None)
            continue
        degree = rng.choice((0, 1, 2, 3, 4, 2, 1))
        octave = 12 if rng.random() < 0.25 else 0
        note = root + 12 + scale[degree % len(scale)] + octave
        melody.append((step * step_length, midi_frequency(note)))

    progression = (0, 3, 4, 2)
    bar_count = math.ceil(DURATION / (beat_length * 4))
    chords = []
    basses = []
    for bar in range(bar_count):
        degree = progression[(bar + track["id"]) % len(progression)] % len(scale)
        chord_notes = (
            root + scale[degree],
            root + 12 + scale[(degree + 2) % len(scale)],
            root + 12 + scale[(degree + 4) % len(scale)],
        )
        chords.append(tuple(midi_frequency(note) for note in chord_notes))
        basses.append(midi_frequency(root - 12 + scale[degree]))

    samples = array("h")
    current_step = -1
    melody_start = -1
    melody_frequency = 0
    sample_count = SAMPLE_RATE * DURATION
    for sample_index in range(sample_count):
        time = sample_index / SAMPLE_RATE
        step = min(int(time / step_length), step_count - 1)
        if step != current_step:
            current_step = step
            event = melody[step]
            if event is None:
                melody_start = -1
            else:
                melody_start, melody_frequency = event

        beat_position = time / beat_length
        beat_index = int(beat_position)
        beat_phase = beat_position - beat_index
        bar_index = min(beat_index // 4, bar_count - 1)
        chord_frequencies = chords[bar_index]
        pad = (
            math.sin(2 * math.pi * chord_frequencies[0] * time) * 0.11
            + math.sin(2 * math.pi * chord_frequencies[1] * time) * 0.075
            + math.sin(2 * math.pi * chord_frequencies[2] * time) * 0.06
        )
        bass = math.sin(2 * math.pi * basses[bar_index] * time) * 0.14

        melody_age = time - melody_start
        if 0 <= melody_age < step_length * 0.88:
            envelope = min(1, melody_age * 20) * math.exp(-melody_age * 2.8)
            lead = (
                math.sin(2 * math.pi * melody_frequency * melody_age)
                + 0.24 * math.sin(4 * math.pi * melody_frequency * melody_age)
            ) * envelope * 0.2
        else:
            lead = 0

        beat_in_bar = beat_index % 4
        kick_age = beat_phase * beat_length
        kick = 0
        if beat_in_bar in (0, 2) and kick_age < 0.22:
            kick = math.sin(2 * math.pi * (78 - 90 * kick_age) * kick_age) * math.exp(-18 * kick_age) * 0.22
        tick = 0
        if beat_in_bar in (1, 3) and beat_phase < 0.09:
            tick = math.sin(2 * math.pi * 1740 * kick_age) * math.exp(-65 * kick_age) * 0.055

        fade = min(1, time / 0.15, (DURATION - time) / 0.8)
        value = max(-1, min(1, (pad + bass + lead + kick + tick) * fade * 0.88))
        samples.append(int(value * 32767))

    with wave.open(str(output_path), "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(SAMPLE_RATE)
        output.writeframes(samples.tobytes())


def main():
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for track in TRACKS:
        output_path = FRONTEND_ROOT / "public" / track["url"].lstrip("/")
        output_path.parent.mkdir(parents=True, exist_ok=True)
        render_track(track, output_path)
        print(f"Generated {output_path.relative_to(FRONTEND_ROOT)}")


if __name__ == "__main__":
    main()
