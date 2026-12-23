//! Derived, read-only view. All offsets are half-open UTF-8 byte ranges in notes.body.
use pulldown_cmark::{CodeBlockKind, Event, Options, Parser, Tag};
use serde::Serialize;
use std::{
    ops::Range,
    time::{Duration, Instant},
};

const MAX_BYTES: usize = 2 * 1024 * 1024;
const MAX_NODES: usize = 20_000;
const MAX_DEPTH: usize = 32;
const MAX_TIME: Duration = Duration::from_millis(250);
const OPTIONS: Options = Options::ENABLE_TABLES
    .union(Options::ENABLE_STRIKETHROUGH)
    .union(Options::ENABLE_TASKLISTS);

#[derive(Serialize, Debug)]
pub struct Node {
    tag: &'static str,
    start: usize,
    end: usize,
    #[serde(skip_serializing_if = "String::is_empty")]
    value: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    children: Vec<Node>,
}

impl Node {
    fn new(tag: &'static str, r: Range<usize>, value: impl Into<String>) -> Self {
        Self {
            tag,
            start: r.start,
            end: r.end,
            value: value.into(),
            children: vec![],
        }
    }
    fn text(r: Range<usize>, value: impl Into<String>) -> Self {
        Self::new("text", r, value)
    }
}

#[derive(Debug, Serialize)]
pub struct Document {
    blocks: Vec<Node>,
    readable: String,
    runs: Vec<Run>,
}

#[derive(Debug, Serialize)]
struct Run {
    block: usize,
    node: usize,
    from: usize,
    to: usize,
    start: usize,
    end: usize,
}

fn escaped(s: &[u8], i: usize) -> bool {
    s[..i].iter().rev().take_while(|&&b| b == b'\\').count() % 2 == 1
}

struct Math {
    range: Range<usize>,
    display: bool,
    inner: Range<usize>,
}

// Mask matched expressions at equal byte length. Literal code has priority.
// No strings from the masked input are used as HTML.
fn expressions(body: &str, protected: &[Range<usize>], began: Instant) -> Option<Vec<Math>> {
    let b = body.as_bytes();
    let (mut i, mut p) = (0, 0);
    let mut result = Vec::new();
    let mut scanned = 0;
    while i < b.len() {
        if began.elapsed() > MAX_TIME {
            return None;
        }
        while p < protected.len() && protected[p].end <= i {
            p += 1;
        }
        if let Some(span) = protected.get(p).filter(|r| r.contains(&i)) {
            i = span.end;
            continue;
        }
        if b[i..].starts_with(b"\\\\") {
            i += 2;
            continue;
        }
        if !matches!(b[i], b'$' | b'\\') || escaped(b, i) {
            i += 1;
            continue;
        }
        let (width, close, display) = if b[i..].starts_with(b"\\[") {
            (2, &b"\\]"[..], true)
        } else if b[i..].starts_with(b"\\(") {
            (2, &b"\\)"[..], false)
        } else if b[i..].starts_with(b"$$") {
            if (i > 0 && b[i - 1] != b'\n') || !matches!(b.get(i + 2), Some(b'\r' | b'\n')) {
                i += 2;
                continue;
            }
            (2, &b"$$"[..], true)
        } else if b[i] == b'$'
            && (i == 0 || !b[i - 1].is_ascii_digit())
            && b.get(i + 1)
                .is_some_and(|c| !c.is_ascii_digit() && !c.is_ascii_whitespace())
        {
            (1, &b"$"[..], false)
        } else {
            i += 1;
            continue;
        };
        let limit = protected.get(p).map_or(b.len(), |r| r.start);
        let mut j = i + width;
        let mut matched = false;
        while j + width <= limit {
            scanned += 1;
            if scanned > 4 * MAX_BYTES || scanned % 1024 == 0 && began.elapsed() > MAX_TIME {
                return None;
            }
            if !display && b[j] == b'\n' {
                break;
            }
            if b[j..].starts_with(close) && !escaped(b, j) {
                if close == b"$$"
                    && (b[j - 1] != b'\n' || !matches!(b.get(j + 2), None | Some(b'\n' | b'\r')))
                {
                    j += 2;
                    continue;
                }
                if j == i + width
                    || width == 1
                        && (b[j - 1].is_ascii_whitespace()
                            || b.get(j + 1)
                                .is_some_and(|c| c.is_ascii_digit() || *c == b'$'))
                {
                    break;
                }
                let mut inner = i + width..j;
                if close == b"$$" {
                    while inner.start < inner.end && matches!(b[inner.start], b'\r' | b'\n') {
                        inner.start += 1;
                    }
                    while inner.start < inner.end && matches!(b[inner.end - 1], b'\r' | b'\n') {
                        inner.end -= 1;
                    }
                }
                result.push(Math {
                    range: i..j + width,
                    inner,
                    display,
                });
                if result.len() > MAX_NODES {
                    return None;
                }
                i = j + width;
                matched = true;
                break;
            }
            j += 1;
        }
        if !matched {
            i += width;
        }
    }
    Some(result)
}

fn container(tag: Tag<'_>, r: Range<usize>) -> Node {
    let kind = match tag {
        Tag::Paragraph => "p",
        Tag::Heading { level, .. } => ["h1", "h2", "h3", "h4", "h5", "h6"][level as usize - 1],
        Tag::BlockQuote(_) => "blockquote",
        Tag::List(None) => "ul",
        Tag::List(Some(n)) => return Node::new("ol", r, n.to_string()),
        Tag::Item => "li",
        Tag::Table(_) => "table",
        Tag::TableHead => "head",
        Tag::TableRow => "tr",
        Tag::TableCell => "td",
        Tag::Emphasis => "em",
        Tag::Strong => "strong",
        Tag::Strikethrough => "s",
        Tag::Link { dest_url, .. } => return Node::new("link", r, dest_url.to_string()),
        Tag::Image { .. } => "alt",
        _ => "span",
    };
    Node::new(kind, r, "")
}

fn fence(body: &str, r: Range<usize>, info: &str) -> Node {
    let block = &body[r.clone()];
    let Some((line, _)) = block.split_once('\n') else {
        return Node::new("literal", r, block);
    };
    let marker = line.trim_start().chars().next().unwrap_or('`');
    let width = line
        .trim_start()
        .chars()
        .take_while(|c| *c == marker)
        .count();
    let last = block.trim_end_matches(['\n', '\r']).rsplit_once('\n');
    if let Some((prefix, tail)) = last {
        let end = tail.trim();
        if end.len() >= width && end.chars().all(|c| c == marker) {
            let code = r.start + line.len() + 1..r.start + prefix.len() + 1;
            let mut node = Node::new("pre", r, info.split_whitespace().next().unwrap_or(""));
            node.children.push(Node::text(code.clone(), &body[code]));
            return node;
        }
    }
    Node::new("literal", r, block)
}

fn parse(body: &str, began: Instant) -> Option<Vec<Node>> {
    if body.len() > MAX_BYTES || began.elapsed() > MAX_TIME {
        return None;
    }
    // Bound the initial block pass as well as the event walk. Extremely dense or
    // deeply nested lines fall back to source before allocating a parser tree.
    let mut structural = 0;
    for line in body.lines() {
        structural += 1 + line
            .bytes()
            .filter(|b| matches!(b, b'|' | b'[' | b'>' | b'*' | b'_' | b'`'))
            .count();
        if structural > MAX_NODES * 4 || began.elapsed() > MAX_TIME {
            return None;
        }
    }
    let mut protected = vec![];
    if body.contains(['$', '\\']) {
        for (i, (event, r)) in Parser::new_ext(body, OPTIONS)
            .into_offset_iter()
            .enumerate()
        {
            if i > MAX_NODES * 2 || began.elapsed() > MAX_TIME {
                return None;
            }
            if matches!(
                event,
                Event::Code(_)
                    | Event::Start(Tag::CodeBlock(_))
                    | Event::Html(_)
                    | Event::InlineHtml(_)
            ) {
                protected.push(r);
            }
        }
    }
    let math = expressions(body, &protected, began)?;
    let mut masked = body.as_bytes().to_vec();
    for m in &math {
        masked[m.range.clone()].fill(b'x');
    }
    let input = std::str::from_utf8(&masked).ok()?;
    let mut stack = vec![Node::new("root", 0..body.len(), "")];
    let mut skip = 0;
    let mut count = 0;
    for (event, r) in Parser::new_ext(input, OPTIONS).into_offset_iter() {
        if began.elapsed() > MAX_TIME {
            return None;
        }
        if skip > 0 {
            match event {
                Event::Start(_) => skip += 1,
                Event::End(_) => skip -= 1,
                _ => {}
            }
            continue;
        }
        if matches!(event, Event::End(_)) {
            let node = stack.pop()?;
            stack.last_mut()?.children.push(node);
            continue;
        }
        count += 1;
        if count > MAX_NODES {
            return None;
        }
        let depth = stack.len();
        let host = stack.last_mut()?;
        let source = &body[r.clone()];
        let node = match event {
            Event::Start(_) if depth > MAX_DEPTH => {
                skip = 1;
                Node::new("literal", r, source)
            }
            Event::Start(Tag::CodeBlock(CodeBlockKind::Fenced(info))) => {
                skip = 1;
                fence(body, r, &info)
            }
            Event::Start(Tag::CodeBlock(CodeBlockKind::Indented)) => {
                skip = 1;
                Node::new("literal", r, source)
            }
            Event::Start(tag) => {
                stack.push(container(tag, r));
                continue;
            }
            Event::Code(code) => {
                let trim = source.bytes().take_while(|&b| b == b'`').count();
                Node::new("code", r.start + trim..r.end - trim, code.to_string())
            }
            Event::Text(text) => {
                let mut pos = r.start;
                for m in math[math.partition_point(|m| m.range.end <= r.start)..]
                    .iter()
                    .take_while(|m| m.range.start < r.end)
                {
                    if m.range.start < pos || m.range.end > r.end {
                        return None;
                    }
                    if pos < m.range.start {
                        host.children
                            .push(Node::text(pos..m.range.start, &body[pos..m.range.start]));
                    }
                    host.children.push(Node::new(
                        if m.display { "display" } else { "math" },
                        m.range.clone(),
                        &body[m.inner.clone()],
                    ));
                    pos = m.range.end;
                    count += 2;
                    if count > MAX_NODES {
                        return None;
                    }
                }
                if pos == r.start {
                    Node::text(r, text.to_string())
                } else if pos < r.end {
                    Node::text(pos..r.end, &body[pos..r.end])
                } else {
                    continue;
                }
            }
            Event::SoftBreak | Event::HardBreak => Node::new("br", r, "\n"),
            Event::Rule => Node::new("hr", r, ""),
            Event::TaskListMarker(done) => Node::new("task", r, if done { "☑" } else { "☐" }),
            _ => Node::text(r, source),
        };
        host.children.push(node);
    }
    if stack.len() != 1 {
        return None;
    }
    Some(stack.pop()?.children)
}

impl Document {
    fn visit(&mut self, n: &Node, block: usize, body: &str) {
        if matches!(
            n.tag,
            "text" | "literal" | "code" | "br" | "math" | "display"
        ) {
            let from = self.readable.len();
            self.readable.push_str(&n.value);
            let start = body[n.start..n.end]
                .find(&n.value)
                .map_or(n.start, |p| n.start + p);
            let end = if body[start..n.end].starts_with(&n.value) {
                start + n.value.len()
            } else {
                n.end
            };
            self.runs.push(Run {
                block,
                node: n.start,
                from,
                to: self.readable.len(),
                start,
                end,
            });
        }
        for (i, child) in n.children.iter().enumerate() {
            if i > 0 {
                match child.tag {
                    "td" => self.readable.push('\t'),
                    "p" | "li" | "tr" | "ul" | "ol" | "pre" | "blockquote" => {
                        self.readable.push('\n')
                    }
                    _ => {}
                }
            }
            self.visit(child, block, body);
        }
    }
}

pub fn project(body: &str) -> Option<Document> {
    let began = Instant::now();
    let blocks = parse(body, began)?;
    let mut doc = Document {
        blocks: vec![],
        readable: String::new(),
        runs: vec![],
    };
    for (i, node) in blocks.iter().enumerate() {
        if i > 0 {
            doc.readable.push('\n');
        }
        doc.visit(node, node.start, body);
        if began.elapsed() > MAX_TIME {
            return None;
        }
    }
    doc.blocks = blocks;
    Some(doc)
}

pub fn excerpt(prefix: &str) -> String {
    let truncated = prefix.chars().nth(8192).is_some();
    let input = if truncated {
        let cut = prefix.char_indices().nth(8192).unwrap().0;
        let chunk = &prefix[..cut];
        let end = chunk.rfind("\n\n").unwrap_or_else(|| {
            chunk
                .find(['*', '_', '`', '[', '$', '~', '<', '\\'])
                .unwrap_or(chunk.len())
        });
        &chunk[..end]
    } else {
        prefix
    };
    let Some(doc) = project(input) else {
        return String::new();
    };
    let mut chars = doc.readable.trim().chars();
    let mut result: String = chars.by_ref().take(110).collect();
    if !result.is_empty() && (truncated || chars.next().is_some()) {
        result.push('…');
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn structure_math_and_literals() {
        let s = "# A\n\n> ~~gone~~ **bold** *em*\n\n- [x] ok\n  1. more\n\n| a | b |\n| --- | --- |\n| в | г |\n\n---\n\n[site](https://example.org) ![alt](https://example.org/p)\n\n$x$ \\(2x\\) \\[z\\] $5 and $10 \\$x\\$ 1$x$2 `$x$`\n\n$$\nE=mc^2\n$$\n\n```python\r\n\t** $x$\r\n\r\n```\r\n";
        let d = project(s).unwrap();
        let data = serde_json::to_string(&d.blocks).unwrap();
        for tag in [
            "h1",
            "blockquote",
            "strong",
            "em",
            "s",
            "ul",
            "ol",
            "li",
            "task",
            "table",
            "head",
            "tr",
            "td",
            "hr",
            "link",
            "alt",
            "math",
            "display",
            "pre",
            "code",
        ] {
            assert!(data.contains(&format!("\"tag\":\"{tag}\"")), "{tag} {data}");
        }
        assert_eq!(data.matches("\"tag\":\"math\"").count(), 2, "{data}");
        assert_eq!(data.matches("\"tag\":\"display\"").count(), 2);
        assert!(d.readable.contains("$5 and $10 $x$ 1$x$2 $x$"));
        assert!(d.readable.ends_with("\t** $x$\r\n\r\n"), "{:?}", d.readable);
        assert!(!d.readable.contains("example.org"));
        assert_eq!(project("```py\n$x$").unwrap().blocks[0].tag, "literal");
    }
    #[test]
    fn budgets() {
        for size in [MAX_BYTES - 1, MAX_BYTES, MAX_BYTES + 1] {
            assert_eq!(project(&"a".repeat(size)).is_some(), size <= MAX_BYTES);
        }
        for nodes in [MAX_NODES - 1, MAX_NODES, MAX_NODES + 1] {
            let input = "x\n\n".repeat(nodes / 2) + if nodes % 2 == 1 { "---" } else { "" };
            assert_eq!(project(&input).is_some(), nodes <= MAX_NODES);
        }
        for depth in [MAX_DEPTH - 1, MAX_DEPTH, MAX_DEPTH + 1] {
            let parsed = project(&("> ".repeat(depth - 1) + "deep")).unwrap();
            assert_eq!(
                format!("{:?}", parsed.blocks).contains("literal"),
                depth > MAX_DEPTH
            );
        }
        assert!(project(&"x\n\n".repeat(10001)).is_none());
        assert!(parse("test", Instant::now() - MAX_TIME).is_none());
        let deep = project(&("> ".repeat(45) + "deep\n\nnext")).unwrap();
        assert!(deep.readable.contains("deep") && deep.readable.ends_with("next"));
    }
    #[test]
    fn mapped_text() {
        let body = "## Тема\r\n\r\nИзучаем **машинное обучение** на примерах. 🧠 e\u{301} &amp; $E=mc^2$\r\n\r\n## Тема\n\n| Термин | Text |\n|---|---|\n| Слово | word |\n\n```python\nloss.backward()\n```";
        let d = project(body).unwrap();
        assert!(
            d.readable
                .contains("Изучаем машинное обучение на примерах. 🧠 e\u{301} & E=mc^2")
        );
        assert!(d.readable.contains("Слово\tword"));
        let mut headings = vec![];
        for r in &d.runs {
            let text = &d.readable[r.from..r.to];
            let raw = &body[r.start..r.end];
            if raw != "&amp;" {
                assert_eq!(text, raw);
            }
            if text == "Тема" {
                headings.push(r.block);
            }
        }
        assert_eq!(headings.len(), 2);
        assert_ne!(headings[0], headings[1]);
    }
    #[test]
    fn excerpts() {
        assert_eq!(
            excerpt(&("Label **".to_owned() + &"x".repeat(8193))),
            "Label…"
        );
        assert_eq!(excerpt(&("```py\n".to_owned() + &"x".repeat(8193))), "");
        assert_eq!(
            excerpt("# Hi\n\n**bold** and [text](https://example.com)"),
            "Hi\nbold and text"
        );
        assert_eq!(excerpt(&"ё".repeat(110)), "ё".repeat(110));
        assert_eq!(excerpt(&"ё".repeat(111)), "ё".repeat(110) + "…");
        assert_eq!(
            excerpt(&("## Hello\n\n[link](".to_string() + &"a".repeat(8200))),
            "Hello…"
        );
    }
}

// Browser fixtures exercise the exact same projection as the native command.
#[test]
fn project_reader_corpus() {
    let Some(path) = std::env::var_os("GIST_READER_CORPUS") else {
        return;
    };
    let bodies: Vec<String> = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
    let docs: Vec<_> = bodies.iter().map(|body| project(body).unwrap()).collect();
    std::fs::write(
        std::path::Path::new(&path).with_extension("projected.json"),
        serde_json::to_vec(&docs).unwrap(),
    )
    .unwrap();
}
