import { useId, useLayoutEffect, useRef, useState } from "react";

type Props = {
  label: string;
  title: string;
  options: string[];
  selected: string[];
  choose: (value: string) => void;
  search?: boolean;
  placeholder?: string;
  create?: boolean;
  multiple?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  optionLabel?: (value: string) => string;
  results?: {
    search: (term: string) => void;
    move: (page: number) => void;
    page: number;
    count: number;
    status: string;
    retry?: () => void;
  };
};

export function Picker({ label, title, options, selected, choose, search, placeholder, create, multiple, clearable, disabled, results, optionLabel }: Props) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const term = query.trim();
  const values = results ? options : options.filter(code => code.toLowerCase().includes(term.toLowerCase()));
  if (create && term && !values.includes(term)) values.unshift(term);
  if ((multiple || clearable) && !term) values.unshift("");

  function close() {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  }
  function select(value: string) {
    choose(value);
    if (!multiple || !value) close();
  }
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = button.current!;
    const box = menu.current!;
    function position() {
      const r = trigger.getBoundingClientRect();
      box.style.width = Math.max(260, r.width) + "px";
      box.style.left = Math.min(r.left, innerWidth - box.offsetWidth - 10) + "px";
      const above = innerHeight - r.bottom < 295 && r.top > innerHeight - r.bottom;
      box.style.top = above ? "auto" : r.bottom + 6 + "px";
      box.style.bottom = above ? innerHeight - r.top + 6 + "px" : "auto";
      box.style.maxHeight = (above ? r.top : innerHeight - r.bottom) - 16 + "px";
    }
    function outside(e: Event) {
      if (!box.contains(e.target as Node) && !trigger.contains(e.target as Node)) setOpen(false);
    }
    box.showPopover();
    position();
    (box.querySelector("input") ?? box).focus({ preventScroll: true });
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      box.hidePopover();
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open]);
  useLayoutEffect(() => {
    if (open) document.getElementById(id + index)?.scrollIntoView({ block: "nearest" });
  }, [open, index, query]);

  const highlighted = Math.min(index, values.length - 1);
  const active = highlighted >= 0 ? id + highlighted : undefined;
  return <>
    <button type="button" className="trigger" ref={button} disabled={disabled}
      aria-haspopup="listbox" aria-label={title.startsWith(label + " · ") ? title : label + " · " + title} aria-expanded={open}
      aria-controls={open ? id : undefined} onClick={() => {
        setQuery("");
        results?.search("");
        setIndex(multiple ? 0 : Math.max(0, options.indexOf(selected[0])));
        setOpen(!open);
      }}><span>{title}</span>⌄</button>
    {open && <div className="menu" ref={menu} popover="manual" tabIndex={-1}
      role={search ? undefined : "listbox"} aria-label={label}
      aria-activedescendant={search ? undefined : active} id={search ? undefined : id}
      onKeyDown={e => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Tab") {
          if (!results) close();
          return;
        }
        if (!["ArrowDown", "ArrowUp", "Enter", "Escape"].includes(e.key)) return;
        e.preventDefault();
        if (e.key === "Escape") return close();
        if (results && e.target instanceof HTMLButtonElement) {
          if (e.key === "Enter") e.target.click();
          return;
        }
        if (!values.length) return;
        if (e.key === "Enter") return select(values[highlighted]);
        setIndex((highlighted + (e.key === "ArrowDown" ? 1 : -1) + values.length) % values.length);
      }}>
      {search && <input role="combobox" aria-controls={id} aria-expanded="true"
        aria-activedescendant={active} aria-label={label}
        placeholder={placeholder ?? (create ? "Find or enter a code" : "Search by code")} value={query}
        onChange={e => { setQuery(e.target.value); results?.search(e.target.value); setIndex(0); }} />}
      <div className="options" role={search ? "listbox" : undefined} id={search ? id : undefined}
        aria-multiselectable={multiple} aria-label={label}>
        {!values.length && !results && <p>No matches</p>}
        {values.map((value, i) => {
          const checked = value ? selected.includes(value) : !selected.length;
          return <div id={id + i} key={value} role="option" aria-selected={checked}
            className={highlighted === i ? "highlight" : ""} onMouseDown={e => e.preventDefault()}
            onClick={() => select(value)}>
            {value ? create && !options.includes(value) ? "New course · " + value : optionLabel?.(value) ?? value : "All courses"}
            {checked && <span>✓</span>}
          </div>;
        })}
      </div>
      {results && <div className="picker-pages">
        <p role="status">{results.status}</p>
        {results.retry ? <button className="secondary" type="button" onClick={results.retry}>Retry</button> : results.count > 1 && <>
          <button type="button" className="secondary" disabled={results.page <= 1} onClick={() => {
            setIndex(0); results.move(results.page - 1); menu.current?.querySelector("input")?.focus();
          }}>Previous</button>
          <button type="button" className="secondary" disabled={results.page >= results.count} onClick={() => {
            setIndex(0); results.move(results.page + 1); menu.current?.querySelector("input")?.focus();
          }}>Next</button>
        </>}
      </div>}
    </div>}
  </>;
}
