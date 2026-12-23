BEGIN TRANSACTION;
CREATE TABLE default_prompt (
                id INTEGER PRIMARY KEY CHECK(id=1), prompt TEXT NOT NULL REFERENCES prompts(id)
            ) STRICT;
CREATE TABLE jobs (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, course TEXT NOT NULL, tags TEXT NOT NULL,
                stage TEXT NOT NULL, status TEXT NOT NULL, error TEXT,
                created INTEGER NOT NULL DEFAULT (unixepoch())
            , source TEXT, model TEXT NOT NULL DEFAULT 'small', attempt INTEGER NOT NULL DEFAULT 1) STRICT;
CREATE TABLE notes (
        job TEXT PRIMARY KEY REFERENCES jobs(id),
        record TEXT REFERENCES records(id) ON DELETE SET NULL,
        standalone INTEGER NOT NULL,
        snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
        body TEXT CHECK(length(trim(body))>0),
        created INTEGER
    ) STRICT;
CREATE TABLE preferences (
                id INTEGER PRIMARY KEY CHECK(id=1), provider TEXT NOT NULL REFERENCES providers(name)
            ) STRICT;
CREATE TABLE prompts (
                id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL CHECK(length(trim(name))>0),
                body TEXT NOT NULL CHECK(length(trim(body))>0)
            ) STRICT;
CREATE TABLE providers (
                name TEXT PRIMARY KEY, model TEXT NOT NULL CHECK(length(trim(model)) > 0)
            ) STRICT;
CREATE TABLE records (
                id TEXT PRIMARY KEY REFERENCES jobs(id), language TEXT NOT NULL,
                created INTEGER NOT NULL DEFAULT (unixepoch())
            ) STRICT;
CREATE TABLE segments (
                record_id TEXT NOT NULL REFERENCES records(id) ON DELETE CASCADE,
                position INTEGER NOT NULL, start_ms INTEGER NOT NULL CHECK(start_ms >= 0),
                end_ms INTEGER NOT NULL CHECK(end_ms > start_ms), text TEXT NOT NULL,
                PRIMARY KEY(record_id, position)
            ) STRICT;
CREATE INDEX jobs_status ON jobs(status);
CREATE INDEX notes_record ON notes(record);
PRAGMA user_version=4;
INSERT INTO "jobs" VALUES('combined','Lecture','CS-201','["seminar"]','generate','complete',NULL,100,NULL,'small',2);
INSERT INTO "jobs" VALUES('standalone','Lecture','CS-201','[]','generate','interrupted',NULL,110,NULL,'small',3);
INSERT INTO "jobs" VALUES('waiting','Field recording','CS-202','[]','prepare','queued',NULL,120,NULL,'small',1);
INSERT INTO "records" VALUES('combined','ru',101);
INSERT INTO "segments" VALUES('combined',0,0,500,'Привет');
INSERT INTO "segments" VALUES('combined',1,500,700,'archive');
INSERT INTO "prompts" VALUES('summary','Summary','Summarize the recording, including key takeaways and examples. Use only information from the transcript.');
INSERT INTO "prompts" VALUES('lecture','Lecture notes','Organize the material by topic. Explain key concepts and include examples from the recording.');
INSERT INTO "prompts" VALUES('actions','Action plan','List practical steps and explain how to verify the result of each one.');
INSERT INTO "prompts" VALUES('custom','Seminar','Use the original language.');
INSERT INTO "default_prompt" VALUES(1,'custom');
INSERT INTO "providers" VALUES('AITUNNEL','deepseek-v4-pro');
INSERT INTO "providers" VALUES('OpenAI','gpt-4.1-mini');
INSERT INTO "providers" VALUES('Anthropic','claude-sonnet-4-5');
INSERT INTO "preferences" VALUES(1,'OpenAI');
INSERT INTO "notes" VALUES('combined','combined',0,'{"provider":"OpenAI","model":"m","name":"Original","body":"Frozen prompt","instruction":"Include examples"}','Saved note',105);
INSERT INTO "notes" VALUES('standalone','combined',1,'{"provider":"OpenAI","model":"m","name":"Seminar","body":"Use the original language.","instruction":""}',NULL,NULL);
COMMIT;
