export const seed = 71223;
const fence = (language, text) => "```" + language + "\n" + text + "\n```";
const flow = fence("mermaid", "flowchart LR\nInput --> Model\nModel --> Loss\nLoss --> Update");
const code = fence("python", 'def train_step(model, x, y):\n\tprediction = model(x)\n\tloss = mse(prediction, y)\n\n\tloss.backward()\n\treturn loss.item()  # **literal** $x$');
const topics = [
  ["Sampling", "the sample size", "A tiny sample may miss a rare class completely. Draw several independent batches and compare the fraction of rare examples."],
  ["Encoding", "the vocabulary size", "Two distinct observations may share an unknown token. Count collisions before attributing an error to the optimizer."],
  ["Scaling", "the scaling factor", "One sensor reports centimeters and another reports meters. Estimate scales on the training rows and apply them to both sets."],
  ["Optimization", "the learning rate", "A steep descent can overshoot the minimum. Plot each update and look for oscillations across the valley."],
  ["Regularization", "the penalty", "A flexible model can memorize individual labels. Compare its accuracy on new observations with a much smaller baseline."],
  ["Validation", "the split date", "A random split may reveal tomorrow’s measurements. Hold out the most recent observations and compare the errors."],
  ["Calibration", "the confidence threshold", "Sort predictions into confidence bands. Within a band near eighty percent, approximately four of five predictions should be correct."],
  ["Monitoring", "the observation window", "A new device changes the input distribution. Compare the summary statistics of new arrivals with the original training set."]
];

function lecture() {
  let state = seed;
  const draw = () => (state = state * 16807 % 2147483647) % 97 + 2;
  const chapters = topics.map(([name, parameter, explanation], i) => {
    const cases = Array.from({length: 6}, (_, j) => {
      const n = draw() * 100, a = draw(), b = draw();
      return `#### Experiment ${j + 1}

${["A weather station", "A bicycle counter", "A radio telescope", "A traffic camera", "A laboratory sensor", "A field recorder"][j]} produced **${n} observations**. In the first trial, ${a} out of every hundred predictions were correct. After changing ${parameter}, the result was ${b} per hundred.

${["Compute the absolute difference. Then divide it by the initial accuracy to estimate the relative change.", "Check whether neighboring rows record the same event. What would happen if the training and test rows overlap?", "Stratify the results by time of day. Does the average hide a reversal in any of the smaller groups?", "Repeat the trial with the original settings. Which result would make the comparison inconclusive?", "Calculate how many errors would reach a reviewer in a week. Explain how the cost depends on the type of error.", "Write a recommendation for the next trial. Include a control and a criterion for stopping early."][j]}`;
    });
    return `## ${i+1}. ${name}

${explanation} In this lab, vary **${parameter}** and keep the remaining conditions fixed.

${i % 2 ? code : flow}

### Worked examples

${cases.join("\n\n")}

##### Lab notebook

Record the initial setting, measured change and assumptions.

###### Review question

How would you isolate the contribution of ${parameter} in a second study?`;
  });
  return "# Learning from data\n\nFollow a prediction from the first sample to deployment. Each chapter changes one decision and measures its effect on the same task.\n\n" + chapters.join("\n\n") + "\n\n## Conclusion\n\nKeep the held-out results with your final model.";
}

const row = fn => "| " + Array.from({ length: 18 }, (_, i) => fn(i)).join(" | ") + " |";
export const notes = [
  ["Programming lecture", `# Training a neural network

Each training step turns an error into a small adjustment to the model. The **forward pass** makes a prediction and the **backward pass** finds which weights to change.

## 1. Measure the error

For a target $y$ and prediction $\\hat y$, the mean squared error gives larger mistakes more weight.

$$
L = \\frac{1}{n}\\sum_{i=1}^{n}(y_i - \\hat y_i)^2
$$

## 2. Compute gradients

Use \`loss.backward()\` to accumulate gradients. Clear them before the next step.

${code}

> Keep the loss as a tensor until the backward pass finishes.

## 3. Apply the update

${fence("go", "func step(w, grad, rate float64) float64 {\n    return w - rate * grad\n}")}

${fence("rust", "fn step(w: f64, grad: f64, rate: f64) -> f64 {\n    w - rate * grad\n}")}

## 4. Track the run

${fence("sql", "SELECT epoch, AVG(loss) FROM runs GROUP BY epoch;")}

${fence("json", '{"epoch": 3, "loss": 0.045}')}

${fence("shell", 'echo "$HOME"\npython train.py --epochs 3')}

## 5. Check convergence

${fence("pseudocode", "repeat until loss stops decreasing")}

Compare validation loss after each epoch.  \n\n`],
  ["Mathematics lecture", String.raw`# Linear systems

The variable \(x\) and the vector $v$ describe different objects. A budget of $5 and $10 stays literal, as does \$x\$.

## A matrix and a fraction

$$
A = \begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix} \qquad r = \frac{1}{2}
$$

## An integral

\[\int_0^1 x^2 \, dx = \frac{1}{3}\]

## A system of equations

$$
\begin{cases} x+y=4 \\ x-y=2 \end{cases}
$$

The solution is $x=3$ and $y=1$.`],
  ["Architecture notes", `# The training pipeline

Each batch follows a short path through the model. Only the final stage changes the weights.

${flow}

## A checkpoint

The next block contains an incomplete edge.

${fence("mermaid","flowchart LR\nLoss -->")}

The previous checkpoint remains available.

## Request sequence

${fence("mermaid","sequenceDiagram\nReader->>Store: Load checkpoint\nStore-->>Reader: Weights\nReader->>Model: Restore")}

Resume training from the last successful step.`],
  ["Meeting summary", `# Field trial review

> The release needs **two more samples** and a *repeatable* validation run.

## Decisions

1. Retain the ~~weekly~~ daily baseline.
   - Track drift by sensor.
   - Exclude duplicate readings.
2. Share a report with the group.

---

## Follow-up

- [x] Freeze the sample
- [ ] Compare the results

| Group | Lead | Window |
| --- | --- | --- |
| North | Alex | Monday |
| South | Jo | Friday |

See the [protocol](https://example.org/study) and [lab log](http://example.org/log).`],
  ["Long academic lecture", lecture()],
  ["Mixed language", "# Языки и модели 🧠\r\n\r\nИзучаем **машинное обучение** на примерах.\r\n\r\n## Café and cafe\u0301\r\n\r\nHello, мир 🌍 · 日本語 · Δx · $E=mc^2$\r\n\r\n| Термин | Meaning |\r\n| --- | --- |\r\n| Градиент | Gradient |\r\n\r\n" + "сверхдлинноеслово".repeat(32)],
  ["Broken Markdown", `# Recovering a lecture

A readable paragraph precedes $\\frac{1}{$ and a valid expression $x^2$.

${fence("mermaid","gantt\nBad input")}

## Literal remainder

\`\`\`python
print("$x$ is **literal**")
No closing fence`],
  ["Plain text", "Office hours\nMonday at nine\nRoom 214\n\nBring last week’s exercise.\n\nThe original recording is unavailable.\n"],
  ["Unsafe content", `# Imported material

<img src="https://invalid.example/photo" onerror="window.unsafe=true">

<script>window.unsafe=true</script>

![Remote photograph](https://invalid.example/tracker.png)

[Run code](javascript:alert(1)) · [Local file](file:///tmp/test) · [Credentials](https://user@example.com)

${fence("mermaid",'flowchart LR\nA --> B\nclick B "https://invalid.example"')}

End of imported text.`],
  ["Very long lines", `# Benchmark results

## Trial measurements

${row(i => "Experiment " + (i+1))}
${row(() => "---")}
${row(i => i === 17 ? "Final cell" : "Sample " + i)}

## Output

${fence("shell","echo " + "X".repeat(500) + " END")}

## Wide equation

$$
${"x+".repeat(60)}y
$$

## Beyond the limit

$$
${"x+".repeat(4200)}z
$$

End of results.`]
].map(([title,body]) => Object.freeze({title,body}));
