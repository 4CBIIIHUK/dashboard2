import { useEffect, useRef, useState } from "react";

export default function DraftNumberInput({
  value,
  min,
  max,
  step,
  onCommit,
  className = "",
  ...props
}) {
  const [draft, setDraft] = useState(value == null ? "" : String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setDraft(value == null ? "" : String(value));
  }, [value]);

  function commit(raw = draft) {
    if (String(raw).trim() === "") {
      const fallback = min != null ? Number(min) : 0;
      onCommit(fallback);
      setDraft(String(fallback));
      return;
    }
    let next = Number(raw);
    if (!Number.isFinite(next)) next = min != null ? Number(min) : 0;
    if (min != null) next = Math.max(Number(min), next);
    if (max != null) next = Math.min(Number(max), next);
    onCommit(next);
    setDraft(String(next));
  }

  return (
    <input
      type="number"
      className={className}
      min={min}
      max={max}
      step={step}
      value={draft}
      onFocus={() => {
        focused.current = true;
        setDraft(value == null ? "" : String(value));
      }}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => {
        focused.current = false;
        commit();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      {...props}
    />
  );
}
