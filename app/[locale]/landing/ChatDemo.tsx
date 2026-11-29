"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useClerk, useUser } from "@clerk/nextjs";
import { ArrowUp, Check, LoaderCircle } from "lucide-react";
import NoteGauge from "@/components/NoteGauge";
import { AssistantLogo, LeadPhoto } from "./lead-photos";

export type ChatPrompt = {
  label: string;
  user: string;
  tool: string;
  reply: string;
  items: [string, number][];
};

export type ChatCopy = {
  assistants: string[];
  placeholder: string;
  prompts: ChatPrompt[];
};

const CHAR_MS = 16; // fast typing
const TOOL_MS = 260; // pause after typing before the tool runs
const REPLY_MS = 700; // tool running
const HOLD_MS = 4000; // reply on screen before the next prompt

type Phase = "typing" | "tool" | "reply";

/**
 * A chat assistant driving a Huntly account. Prompts cycle on their own once the
 * window is in view; the suggestion chips switch prompt (and stop the auto-cycle).
 * Synthetic example data.
 */
export default function ChatDemo({ copy }: { copy: ChatCopy }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false); // in view
  const [auto, setAuto] = useState(true);
  const [reduced, setReduced] = useState(false);
  const [idx, setIdx] = useState(0);
  const [assistant, setAssistant] = useState(0);
  const [typed, setTyped] = useState(0);
  const [phase, setPhase] = useState<Phase>("typing");
  const [run, setRun] = useState(0); // bumps to replay the current prompt

  const prompt = copy.prompts[idx];
  const typeMs = prompt.user.length * CHAR_MS;
  const cycleMs = typeMs + TOOL_MS + REPLY_MS + HOLD_MS;

  useEffect(() => {
    const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setReduced(rm);
    if (rm) {
      setAuto(false);
      setActive(true);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Play one prompt: type, run the tool, reply, then (auto) move on.
  useEffect(() => {
    if (!active) return;
    if (reduced) {
      setTyped(prompt.user.length);
      setPhase("reply");
      return;
    }
    setTyped(0);
    setPhase("typing");
    const timers: number[] = [];
    const tick = window.setInterval(() => {
      setTyped((n) => {
        if (n >= prompt.user.length) {
          window.clearInterval(tick);
          return n;
        }
        return n + 1;
      });
    }, CHAR_MS);
    timers.push(window.setTimeout(() => setPhase("tool"), typeMs + TOOL_MS));
    timers.push(window.setTimeout(() => setPhase("reply"), typeMs + TOOL_MS + REPLY_MS));
    if (auto) timers.push(window.setTimeout(() => setIdx((i) => (i + 1) % copy.prompts.length), cycleMs));
    return () => {
      window.clearInterval(tick);
      timers.forEach(window.clearTimeout);
    };
  }, [active, auto, reduced, idx, run, prompt.user.length, typeMs, cycleMs, copy.prompts.length]);

  const pick = (i: number) => {
    setAuto(false);
    setIdx(i);
    setRun((r) => r + 1);
  };

  const showTool = phase !== "typing";
  const showReply = phase === "reply";
  const name = copy.assistants[assistant];

  const clerk = useClerk();
  const { isSignedIn } = useUser();
  const router = useRouter();
  const enter = () => (isSignedIn ? router.push("/dashboard") : clerk.openSignIn());

  return (
    <div ref={ref} className="flex h-full flex-col rounded-[inherit] bg-surface text-ink">
      {/* Header: assistant toggle */}
      <div className="flex items-center justify-between gap-2 px-3 pt-3 sm:gap-3 sm:px-5 sm:pt-4">
        <div role="radiogroup" aria-label={copy.assistants.join(" / ")} className="flex rounded-full bg-surface-raised p-1">
          {copy.assistants.map((a, i) => (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={assistant === i}
              onClick={() => setAssistant(i)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm sm:gap-2 sm:px-3.5 transition-[background-color,color,box-shadow] duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                assistant === i ? "bg-surface font-medium text-ink shadow-soft" : "text-ink-muted hover:text-ink"
              }`}
            >
              <AssistantLogo name={a} size={15} />
              {a}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation */}
      <div className="grid flex-1 px-4 pb-4 pt-6 sm:px-6" aria-hidden>
          {/* Invisible copies of every prompt share the cell, so the window is always as tall as the longest one and the page never shifts. */}
          {copy.prompts.map((p) => (
            <div key={p.label} className="invisible flex flex-col gap-4 [grid-area:1/1]">
              <p className="ml-auto max-w-[86%] rounded-3xl rounded-br-lg px-4 py-3 text-[15px] leading-snug">{p.user}</p>
              <p className="flex items-center gap-2 text-sm"><span className="h-4 w-4" />{p.tool}</p>
              <div>
                <p className="flex items-center gap-2 text-sm"><span className="h-4 w-4" />{name}</p>
                <p className="mt-1 text-[15px] leading-snug">{p.reply}</p>
                <ul className="mt-3 space-y-1">
                  {p.items.map(([lead]) => (
                    <li key={lead} className="flex items-center gap-3 py-1.5 text-[15px]">
                      <span className="h-[36px] w-[36px] shrink-0" />
                      <span className="min-w-0 flex-1 truncate">{lead}</span>
                      <span className="h-[27px] w-[44px]" />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        <div className="flex flex-col gap-4 [grid-area:1/1]">
        <p className="ml-auto max-w-[86%] rounded-3xl rounded-br-lg bg-surface-raised px-4 py-3 text-[15px] leading-snug">
          {prompt.user.slice(0, typed)}
          {phase === "typing" && !reduced && (
            <span className="ml-px inline-block h-[1em] w-[2px] bg-accent align-text-bottom motion-safe:animate-pulse" />
          )}
          {/* Reserve the final height so the bubble never jumps. */}
          <span className="invisible">{prompt.user.slice(typed)}</span>
        </p>

        <p
          className={`flex items-center gap-2 text-sm text-ink-muted transition-[opacity,transform] duration-200 ease-out ${
            showTool ? "opacity-100" : "translate-y-1 opacity-0"
          }`}
        >
          {showReply ? (
            <Check className="h-4 w-4 text-success" strokeWidth={2} aria-hidden />
          ) : (
            <LoaderCircle className="h-4 w-4 text-accent-ink motion-safe:animate-spin" aria-hidden />
          )}
          {prompt.tool}
        </p>

        <div className={`transition-opacity duration-200 ${showReply ? "opacity-100" : "opacity-0"}`}>
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            <AssistantLogo name={name} size={16} />
            {name}
          </p>
          <p className="mt-1 text-[15px] leading-snug">{prompt.reply}</p>
          <ul className="mt-3 space-y-1">
            {prompt.items.map(([lead, note], i) => (
              <li
                key={`${idx}-${lead}`}
                className={`flex items-center gap-3 rounded-2xl py-1.5 text-[15px] transition-[opacity,transform] duration-300 ease-out ${
                  showReply ? "translate-x-0 opacity-100" : "-translate-x-2 opacity-0"
                }`}
                style={{ transitionDelay: showReply ? `${80 + i * 90}ms` : "0ms" }}
              >
                <LeadPhoto name={lead} size={36} />
                <span className="min-w-0 flex-1 truncate">{lead}</span>
                <NoteGauge note={note} size={44} />
              </li>
            ))}
          </ul>
        </div>
        </div>
      </div>

      {/* Screen readers get the whole exchange at once. */}
      <p className="sr-only" aria-live="polite">
        {`${prompt.user} — ${prompt.tool}. ${prompt.reply} ${prompt.items.map(([l, n]) => `${l} (${n}/10)`).join(", ")}`}
      </p>

      {/* Suggestions + composer */}
      <div className="px-3 pb-3 sm:px-4 sm:pb-4">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-3 [scrollbar-width:none]">
          {copy.prompts.map((p, i) => (
            <button
              key={p.label}
              type="button"
              onClick={() => pick(i)}
              aria-pressed={i === idx}
              className={`relative shrink-0 overflow-hidden rounded-full px-4 py-2 text-sm transition-[background-color,color,transform] duration-200 ease-out hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                i === idx ? "bg-accent-soft text-accent-ink" : "bg-surface-raised text-ink-muted hover:text-ink"
              }`}
            >
              {p.label}
              {i === idx && auto && active && (
                <span
                  key={idx}
                  aria-hidden
                  className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-accent animate-[chat-progress_linear_forwards]"
                  style={{ animationDuration: `${cycleMs}ms` }}
                />
              )}
            </button>
          ))}
        </div>
        {/* A real input that is the door: signed out it opens sign-in, signed in it goes to the app. */}
        <div className="group/composer flex items-center gap-3 rounded-full bg-surface-raised py-2 pl-5 pr-2 transition-[box-shadow,transform] duration-200 ease-out focus-within:shadow-soft hover:-translate-y-0.5 hover:shadow-soft">
          <input
            type="text"
            readOnly
            placeholder={copy.placeholder}
            aria-label={copy.placeholder}
            onClick={enter}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                enter();
              }
            }}
            className="min-w-0 flex-1 cursor-text bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-faint group-hover/composer:placeholder:text-ink-muted"
          />
          <button
            type="button"
            onClick={enter}
            aria-label={copy.placeholder}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition-[transform,background-color] duration-200 ease-out hover:bg-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent group-hover/composer:-translate-y-0.5"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
