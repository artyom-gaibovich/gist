"""Test offline language detection and transcription on macOS."""

import json
import re
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory


ROOT = Path.home() / "Developer/reeltext-tools/whisper.cpp"
RUSSIAN = (
    "Сегодня мы проверяем распознавание русской речи. "
    "Сначала откроем запись и прочитаем текст. "
    "Затем сохраним результат и вернёмся в библиотеку."
)
ENGLISH = (
    "Today we are testing speech recognition. First we will open a recording "
    "and read the text. Then we will save the result and return to the library."
)


def verify(path, language):
    data = json.loads(path.read_text(encoding="utf-8"))
    if data["result"]["language"] != language:
        raise ValueError(f"{path.name}: expected {language}, got {data['result']}")
    segments = data["transcription"]
    if not segments:
        raise ValueError(f"{path.name}: no segments")
    previous_end = 0
    for segment in segments:
        start, end = segment["offsets"]["from"], segment["offsets"]["to"]
        text = segment["text"].strip()
        alphabet = "[а-яё]" if language == "ru" else "[a-z]"
        if not (previous_end <= start < end and re.search(alphabet, text, re.I)):
            raise ValueError(f"{path.name}: invalid segment {segment}")
        print(f"{path.name} [{start}, {end}) ms {text}")
        previous_end = end


def check_sample(language, voice, speech):
    with TemporaryDirectory(prefix="reeltext-") as directory:
        def run(*args):
            subprocess.run(args, cwd=directory, check=True)

        run("say", "-v", voice, "-r", "150", "-o", "sample.aiff", speech)
        run("ffmpeg", "-loglevel", "error", "-i", "sample.aiff", "-vn",
            "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", "sample.wav")
        command = [
            ROOT / "build/bin/whisper-cli", "-m", ROOT / "models/ggml-small.bin",
            "-f", "sample.wav", "-l", "auto", "-oj", "-of",
        ]
        run(*command, f"{language}-normal")
        verify(Path(directory) / f"{language}-normal.json", language)
        run("sandbox-exec", "-p", "(version 1)(allow default)(deny network*)",
            *command, f"{language}-offline")
        verify(Path(directory) / f"{language}-offline.json", language)


if __name__ == "__main__":
    check_sample("ru", "Milena", RUSSIAN)
    check_sample("en", "Samantha", ENGLISH)
