"use client";

import { useRef, useState } from "react";
import { Download, FileUp, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api/client";
import { useInvalidateData } from "@/lib/hooks";
import type { ImportKind, ImportResult } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { fieldClass } from "@/components/form/fields";

export const IMPORT_KINDS: { key: ImportKind; label: string; columns: string; example: string }[] = [
  { key: "tasks", label: "Tasks", columns: "title*, type, course, project, start, due, hours, priority, status, tags, subtasks, description", example: "tags and subtasks are separated with ;  ·  course is a code or name" },
  { key: "events", label: "Events", columns: "title*, start*, end, type, location, course, repeat, days, until, notes", example: "repeat is none, daily or weekly  ·  days like Sun;Tue" },
  { key: "courses", label: "Courses", columns: "name*, code, lecturer, slots", example: "slots like  Sun 10:00-11:30 class B204; Tue 14:00-16:00 lab Lab 2" },
  { key: "assessments", label: "Assessments", columns: "course*, title*, due*, kind, weight, score, done", example: "course must already exist  ·  weights per module can't pass 100%" },
  { key: "worklogs", label: "Work logs", columns: "date*, summary*, blockers, hours", example: "one row per day  ·  an existing date is updated" },
];

const STAT = "rounded-field bg-muted/70 px-4 py-3";

function Stat({ label, value, tone }: { label: string; value: number; tone?: "bad" | "good" }) {
  return (
    <div className={STAT}>
      <p className="t-caption">{label}</p>
      <p className={cn("mt-1 text-[26px] font-semibold leading-none tnum", tone === "bad" && value > 0 && "text-bad-fg")}>{value.toLocaleString()}</p>
    </div>
  );
}

export function ImportView() {
  const [kind, setKind] = useState<ImportKind>("tasks");
  const [text, setText] = useState("");
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [fileName, setFileName] = useState("");
  const [strict, setStrict] = useState(false);
  const [busy, setBusy] = useState<"preview" | "import" | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const invalidate = useInvalidateData();
  const meta = IMPORT_KINDS.find((k) => k.key === kind)!;

  function setContent(value: string, name = "") {
    setText(value);
    setFileName(name);
    setResult(null);
    const t = value.trimStart();
    if (name.toLowerCase().endsWith(".json") || t.startsWith("[") || t.startsWith("{")) setFormat("json");
    else setFormat("csv");
  }

  async function readFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return void toast.error("That file is over 10 MB. Split it into smaller files.");
    setContent(await file.text(), file.name);
  }

  async function run(dryRun: boolean) {
    setBusy(dryRun ? "preview" : "import");
    try {
      const res = await api<ImportResult>(`/api/import/${kind}`, { body: { format, content: text, dryRun, onlyIfAllValid: strict } });
      setResult(res);
      if (!dryRun) {
        void invalidate();
        if (res.imported) toast.success(`Imported ${res.created + res.updated} ${meta.label.toLowerCase()}`);
        else if (res.blocked) toast.error("Nothing imported. Fix the rows below or untick the strict option.");
        else toast.message("Nothing new to import.");
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "The import failed.");
    } finally {
      setBusy(null);
    }
  }

  const ready = !!result && result.dryRun && result.valid > 0 && !(strict && result.failed > 0);

  return (
    <div className="space-y-3">
      <div>
        <p className="t-caption">Import</p>
        <h1 className="t-large mt-2">Bring your data in.</h1>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-7">
          <CardHeader title="1. Choose and upload" subtitle="CSV or JSON. Rows are checked first, nothing is saved until you confirm." />

          <div role="tablist" aria-label="What to import" className="mt-5 flex flex-wrap gap-1 rounded-field bg-muted/70 p-1">
            {IMPORT_KINDS.map((k) => (
              <button key={k.key} role="tab" aria-selected={kind === k.key} onClick={() => { setKind(k.key); setResult(null); }} className={cn("h-8 rounded-pill px-3.5 text-[13px] font-medium", kind === k.key ? "bg-accent text-accent-ink" : "text-fg-muted hover:text-fg")}>
                {k.label}
              </button>
            ))}
          </div>

          <div className="mt-4 rounded-field bg-soft p-4">
            <p className="text-[13px] font-medium">Columns <span className="font-normal text-fg-muted">(* required)</span></p>
            <p className="mt-1 break-words font-mono text-[12px] leading-5 text-fg-muted">{meta.columns}</p>
            <p className="t-callout mt-2">{meta.example}</p>
            <a href={`/api/import/template/${kind}`} download className={buttonClass("soft", "sm", "mt-3")}>
              <Download className="size-3.5" strokeWidth={1.75} />Download {meta.label.toLowerCase()} template
            </a>
          </div>

          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); void readFile(e.dataTransfer.files[0]); }}
            className={cn("mt-4 flex flex-col items-center gap-2 rounded-card border-2 border-dashed border-line px-4 py-8 text-center transition-colors", drag && "border-accent bg-accent/10")}
          >
            <FileUp className="size-6 text-fg-muted" strokeWidth={1.5} />
            <p className="text-[15px] font-medium">{fileName || "Drop a .csv or .json file here"}</p>
            <input ref={input} type="file" accept=".csv,.tsv,.txt,.json,text/csv,application/json" className="sr-only" aria-label="Choose a file" onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = ""; }} />
            <Button variant="soft" size="sm" onClick={() => input.current?.click()}>Choose file</Button>
          </div>

          <label className="mt-4 block">
            <span className="mb-1.5 flex items-center justify-between text-[13px] font-medium">
              Or paste rows
              <span role="radiogroup" aria-label="Format" className="flex gap-1 rounded-pill bg-muted/70 p-0.5">
                {(["csv", "json"] as const).map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={format === f} onClick={() => { setFormat(f); setResult(null); }} className={cn("h-6 rounded-pill px-2.5 text-[11px] font-medium uppercase", format === f ? "bg-accent text-accent-ink" : "text-fg-muted")}>{f}</button>
                ))}
              </span>
            </span>
            <textarea value={text} onChange={(e) => setContent(e.target.value)} rows={6} spellCheck={false} placeholder={format === "csv" ? "title,due,hours\nWrite report,2026-12-20,4" : '[{"title": "Write report", "due": "2026-12-20", "hours": 4}]'} className={cn(fieldClass, "h-auto resize-y py-3 font-mono text-[13px]")} />
          </label>

          <label className="mt-4 flex cursor-pointer items-start gap-3 text-[14px]">
            <input type="checkbox" checked={strict} onChange={(e) => { setStrict(e.target.checked); setResult(null); }} className="mt-1 size-4 accent-[var(--accent-ink)]" />
            <span>Only import if every row is valid<span className="t-callout block">Otherwise valid rows are imported and the rest are skipped with a reason.</span></span>
          </label>

          <div className="mt-5 flex justify-end">
            <Button onClick={() => void run(true)} disabled={!text.trim() || busy !== null}>
              {busy === "preview" && <Loader2 className="size-4 animate-spin" />}Preview
            </Button>
          </div>
        </Card>

        <Card tone="muted" className="min-w-0 lg:col-span-5">
          <CardHeader title="2. Review and import" subtitle={result ? undefined : "Preview your file to see what will happen."} />
          {result && (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Rows" value={result.total} />
                <Stat label={result.dryRun ? "Will be added" : "Added"} value={result.created} />
                {result.updated > 0 && <Stat label={result.dryRun ? "Will update" : "Updated"} value={result.updated} />}
                <Stat label="Duplicates skipped" value={result.skipped} />
                <Stat label="Rows with errors" value={result.failed} tone="bad" />
              </div>

              {result.blocked && <p className="rounded-field bg-bad-bg px-4 py-3 text-[14px] text-bad-fg">Nothing was imported because some rows have errors and strict mode is on.</p>}
              {result.imported && <p className="rounded-field bg-accent px-4 py-3 text-[14px] font-medium text-accent-ink">Done. {result.created + result.updated} saved to the database.</p>}

              {result.preview.length > 0 && (
                <div>
                  <p className="t-caption mb-2">First rows</p>
                  <ul className="space-y-1 text-[14px]">
                    {result.preview.map((p, i) => <li key={i} className="truncate rounded-field bg-card px-3 py-2">{p}</li>)}
                  </ul>
                </div>
              )}

              {result.errors.length > 0 && (
                <div>
                  <p className="t-caption mb-2 flex items-center gap-2">Problems <Badge tone="low">{result.errorCount}</Badge></p>
                  <div className="max-h-64 overflow-auto rounded-field bg-card">
                    <table className="w-full text-left text-[13px]">
                      <thead className="sticky top-0 bg-card text-fg-muted"><tr><th className="px-3 py-2 font-medium">Row</th><th className="px-3 py-2 font-medium">Field</th><th className="px-3 py-2 font-medium">Problem</th></tr></thead>
                      <tbody>
                        {result.errors.map((e, i) => (
                          <tr key={i} className="border-t border-line align-top"><td className="px-3 py-2 tnum">{e.row}</td><td className="px-3 py-2 font-mono text-[12px]">{e.field || "-"}</td><td className="px-3 py-2">{e.message}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {result.errorCount > result.errors.length && <p className="t-callout mt-2">Showing the first {result.errors.length} problems.</p>}
                </div>
              )}

              {result.dryRun && (
                <Button variant="accent" className="w-full" disabled={!ready || busy !== null} onClick={() => void run(false)}>
                  {busy === "import" && <Loader2 className="size-4 animate-spin" />}
                  {ready ? `Import ${(result.created + result.updated).toLocaleString()} ${meta.label.toLowerCase()}` : "Nothing to import"}
                </Button>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
