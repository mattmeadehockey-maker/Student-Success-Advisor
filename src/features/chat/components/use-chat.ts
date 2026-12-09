"use client";

import { useRef, useState } from "react";
import { openConversation } from "../actions";
import type { ChatMessage } from "../data/messages";
import type { ComposerHandle } from "./composer";

export interface ShownMessage extends ChatMessage {
  error?: boolean;
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random());

/**
 * The open chat's state and its actions, shared by the Advisor page and the pop-up: send a question and stream the
 * answer in, stop it, open a saved chat, or start a fresh one. The first question of a fresh chat creates it on the
 * server; `onStarted` gets its id. `onSent` runs once the new question is on screen (to scroll to it); `onDone` once an
 * answer has finished.
 */
export function useChat({
  semesterId,
  courseId,
  keySet,
  onSent,
  onStarted,
  onDone,
}: {
  semesterId?: string;
  courseId?: string;
  keySet: boolean;
  onSent?: () => void;
  onStarted?: (conversationId: string, question: string) => void;
  onDone?: () => void;
}) {
  const [messages, setMessages] = useState<ShownMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [streamingId, setStreamingId] = useState<string | null>(null);
  const stopRef = useRef<AbortController | null>(null);
  const composerRef = useRef<ComposerHandle>(null);
  // Bumped whenever the screen moves to another chat, so an answer still arriving for the old one is ignored here
  // (the server still saves it in full).
  const generation = useRef(0);
  const chatRef = useRef<string | null>(null);
  const streaming = streamingId !== null;

  const switchTo = (id: string | null, shown: ShownMessage[]) => {
    generation.current++;
    stopRef.current = null;
    chatRef.current = id;
    setConversationId(id);
    setMessages(shown);
    setStreamingId(null);
    setDraft("");
  };

  async function ask(text: string) {
    const question = text.trim();
    if (!question || streaming || !keySet) return;
    const gen = generation.current;
    const live = () => generation.current === gen;
    const userMsg: ShownMessage = { id: newId(), role: "user", content: question };
    const answerId = newId();
    setMessages((m) => [...m.filter((x) => !x.error), userMsg, { id: answerId, role: "assistant", content: "" }]);
    setDraft("");
    setStreamingId(answerId);
    requestAnimationFrame(() => onSent?.());

    let failed = false;
    const controller = new AbortController();
    stopRef.current = controller;
    const update = (content: string, error = false) => {
      if (live()) setMessages((m) => m.map((x) => (x.id === answerId ? { ...x, content, error } : x)));
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, semesterId, courseId, conversationId: chatRef.current ?? undefined }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        failed = true;
        if (!live()) return;
        // The question wasn't saved; put it back in the box to send again.
        setMessages((m) => m.filter((x) => x.id !== userMsg.id));
        setDraft(question);
        update(data?.error ?? "Something went wrong. Try again.", true);
        return;
      }
      const started = res.headers.get("X-Conversation-Id");
      if (started && live() && chatRef.current !== started) {
        chatRef.current = started;
        setConversationId(started);
        onStarted?.(started, question);
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let answer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        answer += value;
        update(answer);
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        failed = true;
        update("Couldn't reach the server. Check your connection and try again.", true);
      }
    } finally {
      if (live()) {
        // A stopped answer with no text at all leaves nothing behind.
        setMessages((m) => m.filter((x) => !(x.id === answerId && !x.content)));
        setStreamingId(null);
        stopRef.current = null;
        composerRef.current?.focus();
        // The answer is saved on the server under its own id; fetch it so the thumbs rate the saved answer.
        const saved = chatRef.current;
        if (saved && !failed) {
          void openConversation(saved).then((r) => {
            const last = r?.messages.at(-1);
            if (!r || !live() || last?.role !== "assistant") return;
            setMessages((m) =>
              m.map((x) => (x.id === answerId ? { ...x, id: last.id, rating: last.rating ?? null } : x)),
            );
          });
        }
      }
      onDone?.();
    }
  }

  const stop = () => stopRef.current?.abort();

  /** "New chat": a fresh, empty chat on screen. Nothing is deleted; the old chat stays in the lists. */
  const newChat = () => {
    switchTo(null, []);
    composerRef.current?.focus();
  };

  /** Shows a saved chat. */
  const open = (id: string, shown: ChatMessage[]) => switchTo(id, shown);

  return {
    messages,
    conversationId,
    draft,
    setDraft,
    streamingId,
    streaming,
    composerRef,
    ask,
    stop,
    newChat,
    open,
  };
}
