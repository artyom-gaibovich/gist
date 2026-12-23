from pathlib import Path
import json,sqlite3
# Run from the repository root. Each run creates new, disposable profiles.
import tempfile,subprocess
root=Path(tempfile.mkdtemp(prefix="reader07-"))
print(root)

bodies=json.loads(subprocess.check_output(["bun","-e","import {notes} from './docs/prototypes/07-render-markdown-notes/fixtures.js';console.log(JSON.stringify(notes.map(n=>n.body)))"]))
for name,n in [('small',50),('medium',500),('large',5000)]:
 p=root/name/'library.sqlite'
 p.parent.mkdir()
 db=sqlite3.connect(p)
 db.executescript((Path('apps/desktop/src-tauri/src/fixtures/v4.sql')).read_text())
 db.executescript("DELETE FROM notes;DELETE FROM segments;DELETE FROM records;DELETE FROM jobs;")
 for i in range(2*n):
  db.execute('INSERT INTO jobs(id,name,course,tags,status,stage,created) VALUES(?,?,?,?,?,?,?)',(str(i),'Seminar '+str(i%23),'CS'+str(i%120),'[]','complete','generate',200000-i//2))
  if i<n:
   db.execute('INSERT INTO records VALUES (?,?,?)',(str(i),'en',500+i))
   db.executemany('INSERT INTO segments VALUES (?,?,?,?,?)',[(str(i),j,90000*j,90000*(j+1),'Сегмент '+str(j)+' · Synthetic example of validation accuracy across repeated trials. '*2) for j in range(100)])
  snapshot=json.dumps({'provider':'OpenAI','model':'Fixture','name':'Lecture notes','body':'Use only the transcript.','instruction':'Keep worked examples.'})
  db.execute('INSERT INTO notes VALUES(?,?,?,?,?,?)',(str(i),None if i%10==7 else str(i%n),int(i>=n),snapshot,bodies[i%10],100000-i))
 db.commit()
 print(name,p.stat().st_size,db.execute('SELECT count(*),sum(length(body)) FROM notes').fetchone(),db.execute('SELECT count(*),sum(length(text)) FROM segments').fetchone())
 db.close()
