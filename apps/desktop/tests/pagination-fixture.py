"""Generate a disposable Gist v5 library for browser-independent native review."""

import argparse
import re
import sqlite3
from pathlib import Path

LIBRARIES = {"small": (50, 100), "medium": (500, 1000), "large": (5000, 10000), "walkthrough": (1248, 480)}
DESKTOP = Path(__file__).resolve().parents[1]
SPEECH = (
    "The lab repeated the measurements and discussed how a change in assumptions affects the result. ",
    "На занятии сравнили результаты и проверили, как изменение предположений влияет на выводы. ",
)
SNAPSHOT = '{"provider":"OpenAI","model":"fixture","name":"Summary","body":"Summarize the recording.","instruction":""}'
TITLES = [
    "Notes on linear transformations", "Design critique and peer feedback", "A short guide to spectral analysis",
    "Методы оптимизации и градиентный спуск", "Field recording workshop",
    "Reading group · The history of typography", "Seminar on memory and attention",
    "Finite-state machines and practical examples", "Distributed systems office hours",
    "Анализ данных · практическое занятие", "Introduction to modal harmony",
    "Research methods and observation", "Numerical stability and gradient descent",
    "Conversation after the lab", "Studio walkthrough · Final review",
    "Architecture of resilient applications", "Causal inference and experimental design", "Вероятность и статистика",
]
PREFIXES = ["ML", "DS", "CS", "MATH", "HIST", "ART", "ENG", "MUS"]


def create_fixture(path, name):
    if path.exists():
        raise FileExistsError("Use a new fixture path: " + str(path))
    count, notes = LIBRARIES[name]
    migration = (DESKTOP / "src-tauri/src/store.rs").read_text().split("pub fn open", 1)[1].split("#[derive(Serialize)]", 1)[0]
    sql = re.findall(r'execute_batch[(]\s*"((?:CREATE TABLE |ALTER TABLE )[^"]+)"', migration)
    if len(sql) != 6:
        raise RuntimeError("Update the fixture generator for the current migration")
    with sqlite3.connect(path) as db:
        db.execute("PRAGMA foreign_keys=ON")
        for script in sql:
            db.executescript(script)
        stamp = 1797076800
        db.execute("INSERT INTO prompts VALUES('review','Study guide','Explain the main ideas.')")
        for index in range(count, 0, -1):
            identifier = f"R{index:04}"
            course = (index - 1) % 120
            title = "Optimization lecture · Gradient descent" if index == 151 else TITLES[(index - 1) % len(TITLES)]
            if index in (39, 40):
                title = "Лекция 1"
            created = stamp - ((index - 1) // 3) * 86400
            interrupted = index % 89 == 47
            db.execute(
                "INSERT INTO jobs(id,name,course,tags,stage,status,created,source,error) VALUES(?,?,?,'[]','recognize',?,?,NULL,?)",
                (identifier, title, f"{PREFIXES[course % len(PREFIXES)]}-{201 + course}",
                 "interrupted" if interrupted else "complete", created, "Source file unavailable" if interrupted else None),
            )
            db.execute("INSERT INTO records VALUES(?,?,?)", (identifier, ("en", "ru")[index % 2], created))
            segments = 240 if index % 17 == 0 else 20 if index % 5 == 0 else 5
            for position in range(segments):
                db.execute("INSERT INTO segments VALUES(?,?,?,?,?)",
                           (identifier, position, position * 45000, (position + 1) * 45000, SPEECH[index % 2] * 4))
        for index in range(notes, 0, -1):
            parent = "R0001" if index <= 12 else f"R{(index * 17) % (count - 1) + 2:04}"
            identifier = parent if index == 19 else f"N{index:05}"
            date = stamp - ((index - 1) // 3) * 86400
            if identifier != parent:
                db.execute(
                    "INSERT INTO jobs(id,name,course,tags,stage,status,created) "
                    "SELECT ?,name,course,'[]','generate','complete',? FROM jobs WHERE id=?", (identifier, date, parent),
                )
            else:
                db.execute("UPDATE jobs SET stage='generate',status='complete',error=NULL WHERE id=?", (identifier,))
            snapshot = SNAPSHOT if index != 2 else SNAPSHOT.replace('Summary', 'Study guide')
            if index == 1:
                db.execute("UPDATE jobs SET name='Midterm review' WHERE id=?", (identifier,))
            if index in (22, 23):
                db.execute("UPDATE jobs SET course=?,name='HIST110 archive visit' WHERE id=?",
                           ("HIST110" if index == 22 else "", identifier))
            db.execute("INSERT INTO notes VALUES(?,?,?,?,?,?)",
                       (identifier, None if index in (22, 23) else parent, int(identifier != parent),
                        snapshot, ("## Key ideas\n\n" + SPEECH[index % 2] * (26 if index % 9 else 100)).strip(), date))
        if name != "walkthrough":
            db.execute("INSERT INTO jobs(id,name,course,tags,stage,status,created) VALUES('pending','Unfinished','Other','[]','generate','interrupted',?)", (stamp,))
            db.execute("INSERT INTO notes VALUES('pending','R0001',1,?,NULL,NULL)", (SNAPSHOT,))
        bytes_on_disk = db.execute("PRAGMA page_count").fetchone()[0] * db.execute("PRAGMA page_size").fetchone()[0]
        text_bytes, max_transcript = db.execute(
            "SELECT sum(size),max(size) FROM (SELECT sum(length(CAST(text AS BLOB))) size FROM segments GROUP BY record_id)"
        ).fetchone()
        note_bytes, max_note = db.execute(
            "SELECT sum(length(CAST(body AS BLOB))),max(length(CAST(body AS BLOB))) FROM notes"
        ).fetchone()
    return {"size": name, "transcripts": count, "notes": notes, "disk_bytes": bytes_on_disk, "segment_text_bytes": text_bytes,
            "max_transcript_bytes": max_transcript, "note_text_bytes": note_bytes, "max_note_bytes": max_note}


if __name__ == "__main__":
    import json

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("size", choices=LIBRARIES)
    parser.add_argument("path", type=Path)
    args = parser.parse_args()
    print(json.dumps(create_fixture(args.path, args.size)))
