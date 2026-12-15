// Fixed data, generated from the row index so both variants use identical fixtures.
const lessonTitles = [
  "Notes on linear transformations", "Design critique and peer feedback", "A short guide to spectral analysis",
  "Методы оптимизации и градиентный спуск", "Field recording workshop", "Reading group · The history of typography",
  "Seminar on memory and attention", "Finite-state machines and practical examples", "Distributed systems office hours",
  "Анализ данных · практическое занятие", "Introduction to modal harmony", "Research methods and observation",
  "Numerical stability and gradient descent", "Conversation after the lab", "Studio walkthrough · Final review",
  "Architecture of resilient applications", "Causal inference and experimental design", "Вероятность и статистика",
];
const coursePrefixes = ["ML", "DS", "CS", "MATH", "HIST", "ART", "ENG", "MUS"];
const courseCodes = Array.from({ length: 120 }, (_, index) =>
  coursePrefixes[index % coursePrefixes.length] + "-" + (201 + index));
const bodyParagraphs = [
  "We opened the session by comparing two approaches to the same exercise. Each group explained what it measured, how it summarized the observations and what could make a second run look different.",
  "The class then worked through the first example. We wrote the assumptions down before changing a parameter. A useful way to check the result is to repeat the experiment with the same inputs and explain any difference in the output.",
  "After the break, the speaker returned to the example from the previous class. One question concerned the interpretation of the results when the observations are sparse. Several students proposed collecting additional evidence before drawing a conclusion.",
  "The next exercise used a smaller dataset. We compared the intermediate results rather than only the final answer. The discussion ended with a list of checks to perform before the next workshop.",
  "На практическом занятии группа обсуждала, как сравнивать результаты экспериментов. Сначала мы записали все предположения, а затем проверили, какие из них влияют на выводы.",
  "For the follow-up, write a brief account of the method, include a concrete example and preserve the original labels. Bring questions and unexpected results to the next seminar so the group can reproduce them.",
];
const notePreviews = [
  "Key ideas from the session, with the working assumptions and examples discussed in class.",
  "A short outline of the method, the checks to repeat and the open questions for the next meeting.",
  "Краткий обзор занятия, обсуждённые примеры и вопросы для самостоятельной проверки.",
  "Notes on the practical exercise, including results, exceptions and points for discussion.",
];
const baseTime = Date.UTC(2026, 11, 12, 12);

function fixture(scenario) {
  const boundary = scenario === "boundary";
  const transcripts = Array.from({ length: boundary ? 51 : 1248 }, (_, index) => {
    const number = index + 1;
    return {
      id: "R" + String(number).padStart(4, "0"),
      kind: "transcript",
      title: number === 151 ? "Optimization lecture · Gradient descent" : lessonTitles[index % lessonTitles.length],
      course: courseCodes[index % courseCodes.length],
      created: baseTime - Math.floor(index / 3) * 86_400_000,
      index: number,
    };
  });
  const notes = Array.from({ length: boundary ? 51 : 480 }, (_, index) => {
    const source = index < 12 ? transcripts[0] : transcripts[(index * 17) % (transcripts.length - 1) + 1];
    return {
      id: index === 18 ? source.id : "N" + String(index + 1).padStart(4, "0"),
      kind: "note",
      title: ["Summary", "Lecture notes", "Action plan"][index % 3] + " · " + source.title,
      course: source.course,
      sourceId: index === 21 ? "R-MISSING" : source.id,
      created: baseTime - Math.floor(index / 3) * 86_400_000,
      index: index + 1,
      preview: notePreviews[index % notePreviews.length],
    };
  });
  const jobs = transcripts.map((record, index) => ({
    id: "J" + record.id.slice(1), kind: "job", title: record.title, course: record.course, created: record.created,
    index: record.index, sourceId: record.id, noteId: notes.find(note => note.sourceId === record.id)?.id,
    status: [3, 73, 147, 222].includes(index) ? "Running" : [5, 92, 176].includes(index) ? "Queued"
      : index % 89 === 46 ? "Interrupted" : "Done",
  }));
  const trash = [...transcripts.slice(0, 35), ...notes.slice(0, 29)];
  return { transcripts, notes, jobs, trash };
}
